// Opens one address in an Electron page and waits until it can be used.
// Google and YouTube often go on to a second address by themselves right after opening (“?themeRefresh=1”, “&sei=…”).
// Electron reports the first load as ERR_ABORTED then, although the page is there. What is on the screen decides.
const {setTimeout:delay}=require('node:timers/promises')

const parse=value=>{try{return new URL(value)}catch{return null}}
const failed=(code,text)=>Object.assign(Error(text),{code})
// halted: the person pressed stop or something else took this page over.
async function loadPage(wc,url,{signal,halted=()=>false,limit=30000,grace=8000}={}){
  signal?.throwIfAborted()
  const before=wc.getURL?.()||''
  let late,cap,ready
  // One slow picture or advert must not hold up a page that can already be read.
  const early=new Promise(resolve=>{
    ready=()=>{clearTimeout(late);late=setTimeout(resolve,grace,{ready:true})}
    wc.on?.('dom-ready',ready)
    cap=setTimeout(resolve,limit,{slow:true})
  })
  let result
  try{result=await Promise.race([wc.loadURL(url).then(()=>({}),error=>({error})),early])}
  finally{clearTimeout(late);clearTimeout(cap);if(!wc.isDestroyed?.())wc.removeListener?.('dom-ready',ready)}
  signal?.throwIfAborted()
  if(result.slow){
    if(!wc.isDestroyed())wc.stop()
    throw failed('ERR_TIMED_OUT','Halaman belum terbuka setelah '+Math.round(limit/1000)+' detik. Periksa internet, lalu coba lagi.')
  }
  if(!result.error)return
  if(result.error.code!=='ERR_ABORTED')throw result.error
  for(let i=0;i<100;i++){
    await delay(i?100:200,undefined,{signal})
    if(wc.isDestroyed()||halted())throw result.error
    if(!wc.isLoadingMainFrame())break
  }
  const now=parse(wc.getURL()),wanted=parse(url)
  // Still on the old page: the address was a download or was refused, so nothing was opened.
  if(!now||!/^https?:$/.test(now.protocol)||now.href===before&&now.host+now.pathname!==wanted?.host+wanted?.pathname)throw result.error
}

// A robot check or a consent choice belongs to the person. It is named, never pressed or worked around.
function gate(value){
  const url=parse(value)
  if(!url)return ''
  if(/(?:^|\.)google\.[a-z.]+$/i.test(url.hostname)&&/^\/sorry(?:\/|$)/.test(url.pathname))return 'Google minta bukti bahwa kamu bukan robot.'
  if(/^consent\.(?:google|youtube)\.[a-z.]+$/i.test(url.hostname))return 'Google minta kamu memilih persetujuan cookie dulu.'
  return ''
}
const gateError=(text,where)=>Object.assign(Error(text+' Bagian itu perlu kamu kerjakan sendiri di '+where+'. Setelah itu tekan “Jalankan lagi”.'),{fatal:true})
module.exports={loadPage,gate,gateError}
