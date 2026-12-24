// Opens one page of the project out of sight and measures what people trip over on a phone, tablet and laptop width.
// The page runs in its own throwaway session: no sign-ins, no popups, no downloads, no dialogs, no other local address.
const path=require('node:path')
const fs=require('node:fs/promises')
const {randomUUID}=require('node:crypto')
const {fileURLToPath,pathToFileURL}=require('node:url')
const {setTimeout:sleep}=require('node:timers/promises')
const {protectedFile}=require('./workspace-tools.cjs')
const {cleanLine}=require('./agent-terminal.cjs')
const WIDTHS=[375,768,1280]
const localPage=value=>{try{const url=new URL(value);return url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&!url.username&&!url.password?url:null}catch{return null}}
const privateHost=host=>/^(?:localhost|.*\.(?:localhost|local|internal|lan|home|test)|\[.*\]|0x[\da-f]+|\d+|(?:0|10|127)\.[\d.]+|169\.254\.[\d.]+|192\.168\.[\d.]+|172\.(?:1[6-9]|2\d|3[01])\.[\d.]+|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.[\d.]+)$/i.test(host)||!host.includes('.')
// Which requests the page may make. Pure, so it can be tested without a window.
async function allowed(value,{root,origin}){
  let url
  try{url=new URL(value)}catch{return false}
  if(['data:','blob:'].includes(url.protocol))return true
  if(origin&&(url.origin===origin||url.protocol==='ws:'&&'http://'+url.host===origin))return true
  if(url.protocol==='https:')return !privateHost(url.hostname)
  if(url.protocol!=='file:'||origin||url.host)return false
  try{
    // A missing file inside the project may be asked for, so the report can say it is missing.
    const file=fileURLToPath(url),real=await fs.realpath(file).catch(error=>{if(error.code!=='ENOENT')throw error;return path.resolve(file)}),rel=path.relative(root,real)
    return !!rel&&!rel.startsWith('..')&&!path.isAbsolute(rel)&&!rel.split(path.sep).some(protectedFile)
  }catch{return false}
}
// Runs inside the page, in a world the page's own scripts cannot reach.
function inspect(){
  const width=innerWidth,shown=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'}
  const name=el=>(el.tagName.toLowerCase()+(el.id?'#'+el.id:'')+(typeof el.className==='string'&&el.className.trim()?'.'+el.className.trim().split(/\s+/)[0]:'')).slice(0,70)
  const all=[...document.querySelectorAll('body *')].slice(0,8000).filter(shown)
  const scrolls=el=>{for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement)if(/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX))return true;return false}
  const page=document.scrollingElement||document.documentElement
  const wide=page.scrollWidth>width+1?all.filter(el=>el.getBoundingClientRect().right>width+1&&!scrolls(el)):[]
  const label=el=>(el.getAttribute('aria-label')||el.getAttribute('title')||el.textContent||'').trim()||[...el.querySelectorAll('img')].map(i=>i.alt).join('').trim()||(el.getAttribute('aria-labelledby')||'').split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join('').trim()
  const touch=all.filter(el=>el.matches('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=checkbox],[role=tab]'))
  const inText=el=>el.matches('a')&&getComputedStyle(el).display==='inline'&&!!el.closest('p,li,td,dd,blockquote,figcaption')
  const target=el=>(el.matches('input[type=checkbox],input[type=radio]')&&el.closest('label'))||el
  const pick=list=>({n:list.length,some:list.slice(0,4).map(name)})
  return {width,scroll:page.scrollWidth,
    wide:pick(wide.filter(el=>!wide.some(o=>o!==el&&o.contains(el)))),
    small:pick(touch.filter(el=>{const r=target(el).getBoundingClientRect();return !inText(el)&&(r.width<24||r.height<24)})),
    alt:pick(all.filter(el=>el.matches('img:not([alt])')&&!el.closest('[aria-hidden=true]'))),
    fields:pick(all.filter(el=>el.matches('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=reset]):not([type=image]),select,textarea')&&!el.labels?.length&&!el.getAttribute('aria-label')&&!el.getAttribute('aria-labelledby')&&!el.title)),
    names:pick(all.filter(el=>el.matches('button,[role=button],a[href]')&&!label(el))),
    broken:pick(all.filter(el=>el.matches('img')&&el.complete&&!el.naturalWidth)),
    tiny:pick(all.filter(el=>parseFloat(getComputedStyle(el).fontSize)<12&&[...el.childNodes].some(n=>n.nodeType===3&&n.data.trim()))),
    lang:!!document.documentElement.lang,title:!!document.title.trim(),viewport:!!document.querySelector('meta[name=viewport]'),h1:document.querySelectorAll('h1').length}
}
async function visit({page,root,signal},electron=require('electron')){
  const {BrowserWindow,session}=electron
  const live=localPage(page),origin=live?.origin||null,address=live?live.href:pathToFileURL(page).href
  const box=session.fromPartition('cik-tampilan-'+randomUUID(),{cache:false})
  const failed=new Map(),errors=new Map(),blockedHosts=new Set()
  const note=(map,key)=>{key=cleanLine(String(key)).slice(0,160);if(map.size<40||map.has(key))map.set(key,(map.get(key)||0)+1)}
  const short=value=>{try{const url=new URL(value);return url.protocol==='file:'?path.basename(fileURLToPath(url)):url.origin===origin?url.pathname:url.host+url.pathname}catch{return 'alamat tidak valid'}}
  box.setPermissionRequestHandler((_,__,done)=>done(false))
  box.setPermissionCheckHandler(()=>false)
  box.on('will-download',event=>event.preventDefault())
  box.webRequest.onBeforeRequest((details,done)=>{allowed(details.url,{root,origin}).then(ok=>{if(!ok)blockedHosts.add(cleanLine(short(details.url)).slice(0,80));done({cancel:!ok})},()=>done({cancel:true}))})
  box.webRequest.onCompleted(details=>{if(details.statusCode>=400&&!/favicon\.ico$/.test(details.url))note(failed,short(details.url)+' ('+details.statusCode+')')})
  box.webRequest.onErrorOccurred(details=>{if(!/ERR_ABORTED|ERR_BLOCKED_BY_CLIENT/.test(details.error))note(failed,short(details.url)+' ('+details.error.replace('net::','')+')')})
  const win=new BrowserWindow({show:false,frame:false,width:WIDTHS[0],height:900,useContentSize:true,skipTaskbar:true,
    webPreferences:{session:box,sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true,disableDialogs:true,backgroundThrottling:false,spellcheck:false}})
  const web=win.webContents,stop=()=>{if(!win.isDestroyed())win.destroy()}
  web.setAudioMuted(true)
  web.setWindowOpenHandler(()=>({action:'deny'}))
  web.on('will-navigate',event=>event.preventDefault())
  web.on('will-redirect',(event,url)=>{if(!origin||new URL(url).origin!==origin)event.preventDefault()})
  web.on('will-prevent-unload',event=>event.preventDefault())
  web.on('console-message',event=>{if(event.level==='error')note(errors,event.message)})
  signal.addEventListener('abort',stop,{once:true})
  try{
    const views=[]
    let title=false
    for(const width of WIDTHS){
      signal.throwIfAborted()
      win.setContentSize(width,900)
      // Reloaded at each width, because many pages choose their layout only once.
      const loaded=title?new Promise(done=>{web.once('did-stop-loading',done);web.reload()}):web.loadURL(address)
      const result=await Promise.race([loaded.then(()=>'ok',error=>error),sleep(15000,'lama')])
      // A page that tries to send itself elsewhere is stopped; what it already showed is still checked.
      if(!title&&result!=='ok'&&result!=='lama'&&result?.code!=='ERR_ABORTED')throw Error(live?'Halaman tidak dapat dibuka. Pastikan server lokalnya menyala.':'Halaman tidak dapat dibuka.')
      title=true
      await sleep(500,null,{signal})
      const data=await Promise.race([web.executeJavaScriptInIsolatedWorld(999,[{code:'('+inspect+')()'}]),sleep(8000,null)])
      if(!data)throw Error('Halaman tidak merespons saat diperiksa.')
      views.push({...data,asked:width})
    }
    return {views,failed:[...failed],errors:[...errors],blocked:[...blockedHosts].slice(0,10)}
  }catch(error){signal.throwIfAborted();throw error}
  finally{signal.removeEventListener('abort',stop);stop();await box.clearStorageData().catch(()=>{})}
}
const num=n=>Number.isFinite(n)?n:0
function report(name,{views,failed,errors,blocked}){
  const list=item=>num(item?.n)+(item?.some?.length?' ('+item.some.map(s=>cleanLine(String(s)).slice(0,70)).join(', ')+(num(item.n)>item.some.length?', …':'')+')':'')
  const out=[],good=[]
  let problems=0
  const check=(bad,text,ok)=>{if(bad){problems++;out.push('- '+text)}else if(ok)good.push(ok)}
  for(const v of views){
    const at=v.asked+' px: '
    check(num(v.scroll)>num(v.width)+1,at+'isi melebar '+(num(v.scroll)-num(v.width))+' px ke samping'+(num(v.wide?.n)?', penyebab '+list(v.wide):''),'tidak melebar di '+v.asked+' px')
    if(v.asked<1000)check(num(v.small?.n)>0,at+'tombol atau tautan di bawah 24 px: '+list(v.small))
    if(v.asked===WIDTHS[0])check(num(v.tiny?.n)>0,at+'teks di bawah 12 px: '+list(v.tiny))
  }
  const v=views.at(-1),worst=key=>views.map(row=>row[key]).reduce((a,b)=>num(b?.n)>num(a?.n)?b:a)
  check(num(worst('alt')?.n)>0,'Gambar tanpa alt: '+list(worst('alt')),'semua gambar punya alt')
  check(num(worst('fields')?.n)>0,'Kolom isian tanpa label: '+list(worst('fields')))
  check(num(worst('names')?.n)>0,'Tombol atau tautan tanpa nama: '+list(worst('names')))
  check(num(worst('broken')?.n)>0,'Gambar gagal tampil: '+list(worst('broken')))
  check(!v.lang,'Atribut lang di <html> belum ada');check(!v.title,'Judul halaman kosong');check(!v.viewport,'Meta viewport belum ada, jadi tampilan HP akan mengecil')
  check(v.h1!==1,'Judul utama (h1) ada '+num(v.h1)+', biasanya satu')
  const times=([text,n])=>text+(n>1?' ×'+n:'')
  check(errors.length>0,'Galat di konsol: '+errors.slice(0,5).map(times).join(' | '),'tidak ada galat di konsol')
  check(failed.length>0,'Berkas gagal dimuat: '+failed.slice(0,6).map(times).join(', '))
  return name+' · '+views.map(row=>row.asked).join(', ')+' px · '+(problems?problems+' hal perlu dilihat':'tidak ada masalah yang terdeteksi')+(out.length?'\n'+out.join('\n'):'')+(good.length?'\nSudah baik: '+good.join(', ')+'.':'')
    +(blocked.length?'\nTidak dimuat karena di luar izin: '+blocked.join(', '):'')+'\nIni pemeriksaan otomatis. Coba juga dengan keyboard dan HP asli.'
}
module.exports={WIDTHS,localPage,allowed,visit,report,inspect}
