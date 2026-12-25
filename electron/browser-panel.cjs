const {WebContentsView,session}=require('electron')
const {randomUUID}=require('node:crypto')
function webAddress(raw){
  if(typeof raw!=='string'||!raw.trim()||raw.length>4096||/[\s\\]/.test(raw))return null
  try{
    const url=new URL(/^(?:localhost|127\.0\.0\.1)(?::|\/|$)/i.test(raw)?'http://'+raw:
      /^[a-z][a-z\d+.-]*:/i.test(raw)?raw:'https://'+raw)
    const loopback=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    if(url.username||url.password||!(url.protocol==='https:'&&(url.hostname.includes('.')||loopback)||url.protocol==='http:'&&loopback))return null
    return url.href
  }catch{return null}
}
const {safePage}=require('./recent-pages.cjs')
const {dashboardIndex}=require('./dashboard.cjs')
const {setTimeout:delay}=require('node:timers/promises')
const {loadPage}=require('./page-load.cjs')
// Asking a search page again changes nothing. Any other address with parameters is never opened twice.
const searchPage=url=>/^www\.(?:google|youtube)\.com$/.test(url.host)&&/^\/(?:search|results)$/.test(url.pathname)
function mayRetry(url,error){
  const target=new URL(url)
  return (!target.search||searchPage(target))&&!target.hash&&!/(?:login|auth|confirm|pay|token|reset|checkout|logout|delete|remove|transfer|unsubscribe)/i.test(target.pathname)
    && ['ERR_CONNECTION_REFUSED','ERR_NAME_NOT_RESOLVED','ERR_INTERNET_DISCONNECTED','ERR_NETWORK_CHANGED','ERR_ADDRESS_UNREACHABLE'].includes(error?.code)
}
function createPanels(projectKey,history){
  const panels=new Map()
  let front=null
  function detach(){
    if(!front)return
    for(const tab of front.tabs){
      tab.view.setVisible(false)
      tab.painting=false
      if(!tab.view.webContents.isDestroyed())tab.view.webContents.setBackgroundThrottling(true)
      if(!front.win.isDestroyed()&&front.win.contentView.children.includes(tab.view))front.win.contentView.removeChildView(tab.view)
    }
    front=null
  }
  function dispose(){
    detach()
    for(const panel of panels.values())for(const tab of panel.tabs)if(!tab.view.webContents.isDestroyed())tab.view.webContents.close({waitForBeforeUnload:false})
    panels.clear()
  }
  function remember(p,url){
    if(!history||!p.ready||!safePage(url)||p.recent[0]===url)return
    p.recent=[url,...p.recent.filter(h=>h!==url)].slice(0,8)
    void history.save(p.key,p.recent).catch(()=>{p.historyError='Riwayat hanya tersedia selama sesi ini.';update(p)})
  }
  function state(p){
    const wc=p.active?.view.webContents
    return {recent:p.recent,historyError:p.historyError,tabs:p.tabs.map(t=>({id:t.id,title:t.view.webContents.getTitle().slice(0,95)||new URL(t.url).hostname})),
      active:p.active?.id||'',address:wc && webAddress(wc.getURL()) || p.active?.url ||'',error:p.active?.error||'',
      loading:!!wc?.isLoading(),back:!!wc?.navigationHistory.canGoBack(),forward:!!wc?.navigationHistory.canGoForward()}
  }
  function display(p){
    if(front!==p||p.win.isDestroyed())return
    const [width,height]=p.win.getContentSize()
    const b=p.bounds
    for(const t of p.tabs){
      const show=!!(b && t===p.active && !t.error && b.x>=0 && b.y>=0 && b.x+b.width<=width+2 && b.y+b.height<=height+2 && b.width>60 && b.height>60)
      if(show){
        if(!p.win.contentView.children.includes(t.view))p.win.contentView.addChildView(t.view)
        t.view.setBounds(b)
      }
      t.view.setVisible(show)
      if(t.painting!==show){
        t.painting=show
        t.view.webContents.setBackgroundThrottling(!show)
        if(show)t.view.webContents.invalidate()
      }
    }
  }
  function update(p){
    if(front!==p || p.win.isDestroyed())return
    display(p)
    p.win.webContents.send('workspace:browser-state',state(p))
  }
  function fresh(p,url){
    if(p.tabs.length>=8)throw Error('Tutup satu tab sebelum membuka tab baru.')
    const profile=session.fromPartition('persist:work-'+p.key)
    profile.setPermissionRequestHandler((_wc,_p,answer)=>answer(false))
    profile.setPermissionCheckHandler(()=>false)
    const view=new WebContentsView({webPreferences:{session:profile,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true}})
    view.setVisible(false)
    // A page without a size draws nothing, so it would read as empty until the panel is on the screen.
    view.setBounds({x:0,y:0,width:1000,height:760})
    const t={id:randomUUID(),view,url,error:''}
    const wc=view.webContents
    const restrict=(event,target)=>{if(!webAddress(event.url||target))event.preventDefault()}
    wc.on('will-navigate',restrict)
    wc.on('will-redirect',restrict)
    wc.on('will-attach-webview',e=>e.preventDefault())
    wc.setWindowOpenHandler(({url:next})=>{
      if(webAddress(next) && front===p && p.active===t && p.tabs.length<8)void navigate(p,next,true).catch(()=>{})
      return {action:'deny'}
    })
    wc.on('render-process-gone',()=>{t.error='Halaman berhenti merespons. Muat ulang untuk mencoba lagi.';update(p)})
    wc.on('did-navigate',(_event,url,code)=>{if(!t.error && code>=200 && code<400){t.url=url;remember(p,url)}})
    wc.on('did-start-loading',()=>{t.error='';update(p)})
    wc.on('did-fail-load',(_event,code,_description,_url,isMain)=>{
      if(isMain && code!==-3){t.error='Halaman tidak terjangkau. Periksa alamat atau server proyek.';update(p)}
    })
    for(const name of ['did-navigate','did-navigate-in-page','did-stop-loading','page-title-updated'])wc.on(name,()=>update(p))
    p.tabs.push(t)
    return t
  }
  async function navigate(p,address,additional,signal,recover){
    const url=webAddress(address)
    if(!url)throw Error('Masukkan alamat HTTPS atau localhost yang valid.')
    signal?.throwIfAborted()
    const target=additional ? p.tabs.find(t=>t.view.webContents.getURL()===url && !t.error) || p.tabs.find(t=>t.url===url && t.error) : p.active
    p.active=target || fresh(p,url)
    const tab=p.active
    if(additional && target && !target.error){update(p);return}
    tab.url=url;tab.error='';tab.halted=false
    const wc=tab.view.webContents
    const ticket=tab.ticket=randomUUID()
    const stillCurrent=()=>front===p&&p.active===tab&&!wc.isDestroyed()&&tab.ticket===ticket
    const stop=()=>{if(!wc.isDestroyed())wc.stop()}
    signal?.addEventListener('abort',stop,{once:true})
    const load=()=>loadPage(wc,url,{signal,halted:()=>tab.halted||tab.ticket!==ticket||!p.tabs.includes(tab)})
    try{
      update(p)
      try{await load()}catch(error){
        signal?.throwIfAborted()
        if(!recover||!stillCurrent()||!mayRetry(url,error))throw error
        recover()
        await delay(900,undefined,{signal})
        if(!stillCurrent()||!tab.error)throw Object.assign(Error('Navigasi berubah.'),{code:'ERR_ABORTED'})
        tab.error=''
        await load()
      }
      if(tab.error)throw Error(tab.error)
      if(recover&&!stillCurrent())throw Object.assign(Error('Tab telah berubah.'),{code:'ERR_ABORTED'})
      if(!p.tabs.includes(tab))throw Error('Tab ditutup sebelum halaman siap.')
    }catch(e){
      signal?.throwIfAborted()
      if(!p.tabs.includes(tab))throw Error('Tab ditutup sebelum halaman siap.')
      if(e.code==='ERR_ABORTED'||tab.ticket!==ticket)throw Error('Navigasi dihentikan atau diganti.')
      tab.error=e.code==='ERR_TIMED_OUT'?e.message:'Halaman tidak terjangkau. Periksa alamat atau server proyek.'
      throw Error(tab.error)
    }finally{signal?.removeEventListener('abort',stop);update(p)}
  }
  async function control(win,folder,op,value){
    const key=projectKey(folder)
    if(op==='detach'){detach();return null}
    if(!panels.has(key))panels.set(key,{key,win,tabs:[],active:null,bounds:null,recent:[],ready:false,historyError:''})
    const p=panels.get(key)
    if(op==='attach'){
      if(front!==p){detach();front=p;p.bounds=null}
      if(!p.ready){
        p.ready=true
        p.loaded=history?.load(key).then(rows=>{p.recent=[...new Set([...p.recent,...rows])].slice(0,8)}).catch(()=>{p.historyError='Riwayat sebelumnya tidak dapat dibaca.'})
      }
      await p.loaded
      if(p!==front)return null
    }else if(front!==p)throw Error('Buka panel Browser kerja terlebih dahulu.')
    if(op==='bounds'){
      const rect={}
      for(const k of ['x','y','width','height']){
        if(!Number.isFinite(value?.[k]))throw Error('Posisi panel tidak valid.')
        rect[k]=Math.round(value[k])
      }
      p.bounds=rect
    }
    if(op==='hide')p.bounds=null
    if(op==='forget'){
      if(typeof value!=='string'||!p.recent.includes(value))throw Error('Halaman sudah dihapus dari riwayat.')
      p.recent=p.recent.filter(u=>u!==value)
      await history?.save(key,p.recent)
    }
    if(op==='go'||op==='open')await navigate(p,value,op==='open')
    if(op==='new'){p.active=null;update(p)}
    if(op==='select')p.active=p.tabs.find(t=>t.id===value)||p.active
    if(op==='close'){
      const t=p.tabs.find(t=>t.id===value)
      if(t){
        p.tabs=p.tabs.filter(x=>x!==t)
        if(p.active===t)p.active=p.tabs.at(-1)||null
        t.view.setVisible(false)
        if(win.contentView.children.includes(t.view))win.contentView.removeChildView(t.view)
        t.view.webContents.close({waitForBeforeUnload:false})
      }
    }
    const wc=p.active?.view.webContents
    if(wc){
      if(op==='back'&&wc.navigationHistory.canGoBack())wc.navigationHistory.goBack()
      if(op==='forward'&&wc.navigationHistory.canGoForward())wc.navigationHistory.goForward()
      if(op==='reload'){if(p.active.error)await navigate(p,p.active.url,false);else wc.reload()}
      if(op==='stop'){p.active.halted=true;wc.stop()}
    }
    display(p)
    return state(p)
  }
  function list(folder){
    if(!front||front.key!==projectKey(folder))return []
    return front.tabs.map((t,i)=>{
      const url=webAddress(t.view.webContents.getURL())
      return {number:i+1,host:url?new URL(url).host:'',active:front.active===t,error:!!t.error}
    })
  }
  function select(folder,query,pathname){
    if(!front||front.key!==projectKey(folder))throw Error('Buka panel Browser kerja di proyek ini.')
    const host=t=>{const url=webAddress(t.view.webContents.getURL());return url?new URL(url).hostname:''}
    const candidates=front.tabs.filter((t,i)=>{
      const address=webAddress(t.view.webContents.getURL())
      if(pathname)return address&&new URL(address).host===query.toLowerCase()&&new URL(address).pathname===pathname
      return address && (String(i+1)===query||host(t)===query.toLowerCase()||new URL(address).host===query.toLowerCase())
    })
    if(candidates.length!==1||!host(candidates[0]))throw Error('Pilih nomor satu tab atau nama domain yang unik.')
    front.active=candidates[0]
    update(front)
    return host(front.active)
  }
  function focusDashboard(folder){
    if(!front||front.key!==projectKey(folder))return false
    const index=dashboardIndex(front.tabs.map(t=>t.error?'':t.view.webContents.getURL()),front.tabs.indexOf(front.active))
    if(index<0||front.tabs[index]===front.active)return false
    front.active=front.tabs[index]
    update(front)
    return true
  }
  return {control,dispose,detach,select,list,focusDashboard,hasTabs:folder=>!!panels.get(projectKey(folder))?.tabs.length,current:folder=>front?.key===projectKey(folder)?front.active?.view.webContents:null,
    attached:folder=>front?.key===projectKey(folder),
    open:async(url,signal,recover)=>{const p=front;await navigate(p,url,true,signal,recover);if(front!==p)throw Error('Panel ditutup.');return p.active}}
}

// Only structural metrics leave the isolated page. Never return input content.
function designStats(){
  if(document.querySelector('input[type=password],input[autocomplete=one-time-code]'))return null
  const count=s=>document.querySelectorAll(s).length
  const colors=new Map()
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT)
  for(let i=0;i<600 && walker.nextNode();i++){
    const style=getComputedStyle(walker.currentNode)
    for(const color of [style.color,style.backgroundColor]){
      if(!/^rgb\(/.test(color))continue
      const hex='#'+color.match(/\d+/g).slice(0,3).map(x=>Number(x).toString(16).padStart(2,'0')).join('')
      colors.set(hex,(colors.get(hex)||0)+1)
    }
  }
  return {width:innerWidth,height:innerHeight,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),h1:count('h1'),
    images:count('img'),alt:count('img:not([alt])'),links:count('a[href]'),headings:count('h1,h2,h3,h4,h5,h6'),buttons:count('button,[role=button]'),
    unlabelled:Array.from(document.querySelectorAll('input:not([type=hidden]),select,textarea,button')).slice(0,500).filter(el=>!el.labels?.length&&!el.hasAttribute('aria-label')&&!el.hasAttribute('aria-labelledby')&&!el.innerText?.trim()&&!el.title).length,
    palette:[...colors.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(row=>row[0])}
}
module.exports={webAddress,createPanels,designStats,mayRetry}
