const {setTimeout:delay}=require('node:timers/promises')
const {randomUUID}=require('node:crypto')
const {webAddress}=require('./browser-panel.cjs')
const vision=require('./vision.cjs')
const {tidy}=require('./phrasing.cjs')
function visionIntent(prompt){
  const query=vision.visualQuery(prompt)
  if(query)return query
  const q=tidy(prompt).replace(/[.?!]$/,'')
  if(/^(?:(?:lihat|cek|tampilkan|ambil) )?(?:screenshot|tangkapan layar)(?: (?:layar|desktop))?(?: (?:saya|aku|sekarang|laptop|komputer))?$/i.test(q))return {op:'screen'}
  if(/^(?:lihat|cek|tampilkan) (?:layar|desktop)(?: (?:saya|aku|sekarang|laptop|komputer))?$/i.test(q))return {op:'screen'}
  if(/^(?:cek|lihat|daftar|tampilkan) tombol(?: (?:di )?(?:halaman ini|browser kerja|tab aktif))?$/i.test(q))return {op:'buttons'}
  const match=/^(?:klik|tekan) tombol (.{1,96}?)(?: di browser kerja)?$/i.exec(q)
  if(match)return {op:'click',label:match[1].replace(/^["“]|["”]$/g,'').trim()}
  return null
}
// Runs in Chromium's isolated world. Page scripts cannot replace this world's binding.
function inspectPage({action,nonce,query}){
  const privatePage=()=>document.querySelector('input[type=password],input[autocomplete=one-time-code],input[autocomplete^="cc-"]')||
    /(?:^|\/)(?:login|sign-?in|oauth|billing|payments?|checkout|authorize|password)(?:\/|$)/i.test(location.pathname)
  if(privatePage())return {error:'private'}
  if(action==='ocr')return {ok:!document.querySelector('iframe,webview,object,embed')}
  const name=el=>(el.getAttribute('aria-label')||el.innerText?.trim()||el.title||el.querySelector('img[alt]')?.alt||el.querySelector('svg title')?.textContent||el.querySelector('svg[aria-label]')?.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim()
  const visible=el=>{
    const r=el.getBoundingClientRect()
    if(r.width<3||r.height<3||el.closest('[hidden],[inert],[aria-hidden=true]')||el.matches(':disabled,[aria-disabled=true]'))return false
    if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))return false
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }
  const buttons=Array.from(document.querySelectorAll('button,[role=button],summary,a[href]')).slice(0,600)
    .filter(el=>visible(el)&&name(el)&&name(el).length<=96&&!el.closest('[contenteditable=true],form'))
  const clean=s=>s.toLocaleLowerCase('id')
  const key=clean(query||'')
  const matches=buttons.filter(el=>clean(name(el))===key)
  const el=matches[0]
  const signature=()=>{
    const text=[location.href,document.body.innerText.slice(0,12000),...buttons.map(b=>[b.getAttribute('aria-expanded'),b.getAttribute('aria-pressed'),b.getAttribute('aria-selected'),b.hasAttribute('open')].join(':'))].join('\n')
    let hash=2166136261
    for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619)
    return hash
  }
  if(action==='verify'){
    const ref=globalThis.__cikRef
    if(ref?.nonce!==nonce)return {changed:false}
    return {changed:ref.before!==signature()}
  }
  if(action==='list')return {names:buttons.map(name).slice(0,20),more:buttons.length>20}
  if(!el||matches.length!==1)return {error:el?'multiple':'missing'}
  const link=el.closest('a')
  if((link&&(link.download||link.target==='_blank'||new URL(link.href,location.href).origin!==location.origin))||
    el.closest('form')||el.form||/hapus|delete|remove|submit|send|kirim|bayar|pay\b|beli|order|purchase|confirm|konfirmasi|setuju|agree|accept|login|masuk|keluar|sign[ -]?(in|out)|logout|allow|izinkan|unduh|download|save|simpan|unggah|upload|publish|deploy|subscribe|transfer|password|sandi|otorisasi/i.test(name(el)))return {error:'sensitive'}
  const rect=el.getBoundingClientRect()
  const identity=[location.href,name(el),link?.href,el.getAttribute('role'),rect.x,rect.y,rect.width,rect.height].join('|')
  if(action==='prepare'){
    globalThis.__cikRef={nonce,el,identity}
    return {label:name(el),point:{x:rect.left+rect.width/2,y:rect.top+rect.height/2}}
  }
  const ref=globalThis.__cikRef
  if(!ref||ref.el!==el||ref.identity!==identity||ref.nonce!==nonce||ref.clicked)return {error:'stale'}
  ref.before=signature()
  ref.clicked=true
  el.click()
  return {clicked:true}
}
const messages={private:'Halaman privat. Gunakan Sesi privat untuk autentikasi.',missing:'Tombol belum terlihat. Ketik “lihat tombol” untuk memeriksa halaman.',multiple:'Ada beberapa tombol dengan nama ini. Persempit tampilan halaman terlebih dahulu.',sensitive:'Tindakan ini memerlukan kendali langsung di Browser kerja.',stale:'Tampilan berubah. Periksa kembali tombol sebelum melanjutkan.'}
function thumbnail(image){
  if(!image||image.isEmpty())return ''
  const width=Math.min(1024,image.getSize().width)
  return 'data:image/jpeg;base64,'+image.resize({width}).toJPEG(75).toString('base64')
}
async function screenPreview({signal,update,activity}){
  const {screen,desktopCapturer}=require('electron')
  const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  activity('Mengambil pratinjau lokal','desktop')
  const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:1024,height:Math.round(1024*display.size.height/display.size.width)}})
  signal.throwIfAborted()
  const target=sources.find(s=>s.display_id===String(display.id))||(sources.length===1?sources[0]:null)
  const image=thumbnail(target?.thumbnail)
  if(!image)throw Error('Layar tidak dapat ditampilkan. Coba lagi ketika desktop aktif.')
  update({kind:'desktop',title:'Layar aktif',info:'Pratinjau sementara di perangkat ini',image})
}
async function browserAction(intent,ctx){
  const {folder,browser,agent,signal,activity,ask,update,outcome}=ctx
  const wc=browser.current(folder)
  if(!wc||wc.isDestroyed()||!webAddress(wc.getURL()))throw Error('Buka halaman di Browser kerja terlebih dahulu.')
  const url=wc.getURL(),host=new URL(url).host,nonce=randomUUID()
  const current=()=>!wc.isDestroyed()&&browser.current(folder)===wc
  const inspect=async action=>{
    signal.throwIfAborted()
    if(!current()||wc.getURL()!==url)throw Error(messages.stale)
    const input=JSON.stringify({action,nonce,query:typeof intent.label==='string'?intent.label:''})
    return wc.executeJavaScriptInIsolatedWorld(1001,[{code:'('+inspectPage.toString()+')('+input+')'}])
  }
  const click=intent.op==='click'
  if(click&&!agent)throw Error('Pilih mode Agent untuk menekan tombol.')
  activity('Mencari kontrol yang terlihat di '+host,'browser')
  if(intent.op==='locate'){
    await ctx.indicatorReady?.()
    return vision.highlight(intent.label,async()=>{
      if(!(await inspect('ocr')).ok)throw Error(messages.private)
      const owner=require('electron').BrowserWindow.getAllWindows().find(w=>w.contentView.children.some(v=>v.webContents===wc))
      const view=owner?.contentView.children.find(v=>v.webContents===wc)
      if(!view?.getVisible()||!owner.isVisible()||owner.isMinimized())throw Error('Tampilkan Browser kerja terlebih dahulu.')
      const content=owner.getContentBounds(),rect=view.getBounds()
      const frame=await wc.capturePage()
      if(!(await inspect('ocr')).ok||frame.isEmpty())throw Error(messages.stale)
      return {frame,area:{...rect,x:content.x+rect.x,y:content.y+rect.y}}
    },ctx)
  }
  let state=await inspect(click?'prepare':'list')
  for(let n=0;n<4&&(state.error==='missing'||state.names?.length===0);n++){
    if(!n)activity('Menunggu kontrol halaman siap','browser')
    await delay(260,undefined,{signal})
    state=await inspect(click?'prepare':'list')
  }
  if(state.error){
    if(state.error==='missing')await outcome('controls',false)
    throw Error(messages[state.error])
  }
  await outcome('controls',click||state.names.length>0)
  const frame=await wc.capturePage().catch(()=>null)
  signal.throwIfAborted()
  if(!current()||wc.getURL()!==url)throw Error(messages.stale)
  const image=thumbnail(frame)
  if(!click){
    const detail=state.names.map((v,i)=>i+1+'. '+v).join('\n')+(state.more?'\n…':'')
    update({kind:'browser',title:host,info:'Kontrol yang terlihat · hanya di perangkat ini',detail,image})
    return state.names.length?'Ditemukan '+(state.more?'lebih dari ':'')+state.names.length+' kontrol. Ketik **klik tombol** diikuti nama persisnya.':'Belum ada tombol atau tautan yang bisa dipilih di area terlihat.'
  }
  if(!await ask({kind:'browser',title:'Klik “'+state.label+'”',info:host+' · periksa target sebelum melanjutkan',image,button:'Klik sekali'}))return 'Dibatalkan. Tombol tidak diklik.'
  activity('Memeriksa ulang target di '+host,'browser')
  await ctx.indicatorReady?.()
  if(ctx.point&&state.point&&current()){
    const owner=require('electron').BrowserWindow.getAllWindows().find(w=>w.contentView.children.some(v=>v.webContents===wc))
    const view=owner?.contentView.children.find(v=>v.webContents===wc)
    if(view?.getVisible()&&owner.isVisible()&&!owner.isMinimized()){
      const area=owner.getContentBounds(),rect=view.getBounds(),zoom=wc.getZoomFactor()
      ctx.point({x:area.x+rect.x+state.point.x*zoom,y:area.y+rect.y+state.point.y*zoom})
    }
  }
  const result=await inspect('click')
  if(!result.clicked)throw Error(messages[result.error]||messages.stale)
  activity('Memeriksa perubahan halaman','browser')
  for(let i=0;i<10;i++){
    await delay(180,undefined,{signal})
    if(!current())break
    if(wc.isLoadingMainFrame())continue
    const changed=wc.getURL()!==url?!!webAddress(wc.getURL()):(await inspect('verify').catch(()=>null))?.changed
    if(changed){
      await outcome('click',true)
      return 'Tombol diklik sekali. Tampilan halaman berubah.'
    }
  }
  await outcome('click',false)
  return 'Klik sudah dikirim satu kali. Perubahan halaman belum dapat diverifikasi, jadi klik tidak diulang.'
}
module.exports={visionIntent,screenPreview,browserAction}
