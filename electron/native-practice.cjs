const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const http=require('node:http')
const {randomUUID}=require('node:crypto')
const {spawn}=require('node:child_process')
const {setTimeout:delay}=require('node:timers/promises')
const {bin,runNative}=require('./native-control.cjs')
const phrase='Latihan CikHarmes 20'
const names={windowsType:'Ketik di Windows',windowsClick:'Klik di Windows',chromeType:'Ketik di Chrome',chromeClick:'Klik di Chrome'}
const page='<!doctype html><html lang="id"><meta charset="utf-8"><title>Latihan Chrome · CikHarmes</title><style>body{background:#17191e;color:#ecf0f7;font:16px system-ui;margin:12vh auto;max-width:430px}h1{font-size:25px}input,button{box-sizing:border-box;font:inherit;color:#e9edf5;background:#20252f;border:1px solid #414853;padding:12px;border-radius:8px;margin-top:14px}input{width:100%}button{background:#accaff;color:#152036;font-weight:500;padding:10px 20px}</style><main><h1>Latihan Chrome</h1><p>Tab contoh di profil sementara. Tidak ada data akun.</p><label>Catatan<input autocomplete="off" aria-label="Catatan"></label><button>Periksa</button></main><script>document.querySelector("button").onclick=async function(){const ok=document.querySelector("input").value==="Latihan CikHarmes 20";this.innerText=ok?"Lulus":"Periksa lagi";if(ok)await fetch(location.pathname,{method:"POST"})}</script></html>'
async function chromeBinary(){
  for(const dir of [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)){
    const file=path.join(dir,'Google','Chrome','Application','chrome.exe')
    if(await fs.stat(file).then(x=>x.isFile()).catch(()=>false))return file
  }
  throw Error('Chrome belum ditemukan di perangkat ini.')
}
async function fixture(chrome,signal,body=''){
  const token='/'+randomUUID()
  const seen=[]
  let ready=false,pass=false,child,server,profile,url='',error=false
  const close=async()=>{
    if(child?.pid&&child.exitCode===null&&child.signalCode===null){
      const exited=new Promise(resolve=>child.once('exit',resolve))
      child.kill()
      await Promise.race([exited,delay(1500)])
    }
    if(server){server.closeAllConnections();server.close()}
    if(profile&&path.dirname(profile)===os.tmpdir()&&path.basename(profile).startsWith('cikharmes-practice-')){
      await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:250}).catch(()=>{})
    }
  }
  try{
    signal.throwIfAborted()
    if(chrome){
      const file=await chromeBinary()
      profile=await fs.mkdtemp(path.join(os.tmpdir(),'cikharmes-practice-'))
      server=http.createServer((req,res)=>{
        if(req.url!==token||req.headers.host!==new URL(url).host){res.writeHead(404);return res.end()}
        if(req.method==='POST'){pass=true;seen.push(decodeURIComponent(String(req.headers['x-event']||'')));return res.end('ok')}
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'})
        res.end((body||page).replace('<main>','<main style="min-height:165vh">').replace('<title>','<meta name="google" content="notranslate"><title>'));ready=true
      })
      await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
      url='http://127.0.0.1:'+server.address().port+token
      signal.throwIfAborted()
      child=spawn(file,['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--disable-backgrounding-occluded-windows','--new-window','--window-size=840,680',url],{stdio:'ignore'})
    }else{
      child=spawn(bin('CikPractice'),[],{stdio:['ignore','pipe','ignore']})
      child.stdout.setEncoding('utf8')
      child.stdout.on('data',data=>{if(data.includes('ready'))ready=true;if(data.includes('pass'))pass=true})
    }
    child.on('error',()=>{error=true})
    for(let n=0;n<100&&!ready&&!error&&child.exitCode===null;n++)await delay(120,undefined,{signal})
    if(!ready||!child.pid||error||child.exitCode!==null)throw Error('Jendela latihan tidak siap.')
    await delay(chrome?1100:450,undefined,{signal})
    return {pid:child.pid,url,seen,passed:()=>pass,close}
  }catch(e){await close();throw e}
}
async function practiceNative(signal,activity,order=['windows','chrome'],point){
  const results=[]
  for(const key of order){
    const chrome=key==='chrome'
    const app=chrome?'chrome':'cikpractice'
    const label=chrome?'Chrome':'Windows'
    activity('Menyiapkan latihan '+label,label)
    let target,stage='Type'
    try{
      target=await fixture(chrome,signal)
      let verified=false
      const ctx={signal,agent:true,point,activity:text=>activity(text.replace('cikpractice','Windows'),label),
        fixture:{pid:target.pid,url:target.url},update(){},outcome:async(metric,ok)=>{verified=metric===key+stage&&ok},
        // Only these hard-coded exercises may proceed on the child we spawned.
        ask:async op=>op.title==='Ketik di “Catatan”'?op.detail===phrase:op.title==='Klik “Periksa”'}
      await runNative({app,action:'type',label:'Catatan',content:phrase},ctx)
      if(!verified)throw Error('Teks belum terverifikasi.')
      results.push({key:key+stage,ok:true})
      stage='Click'
      verified=false
      await runNative({app,action:'click',label:'Periksa'},ctx)
      // Our own test controls emit a dedicated receipt after comparing the complete field.
      // It is stronger evidence than a visual change, which may arrive late or be occluded.
      for(let n=0;n<40&&!target.passed();n++)await delay(100,undefined,{signal})
      if(!target.passed())throw Error('Jendela latihan belum mengonfirmasi klik.')
      results.push({key:key+stage,ok:true})
    }catch(e){
      signal.throwIfAborted()
      results.push({key:key+stage,ok:false,issue:e.message.slice(0,164)})
      if(stage==='Type')results.push({key:key+'Click',ok:false,skipped:true,issue:'Menunggu keberhasilan pengetikan.'})
    }finally{await target?.close()}
  }
  signal.throwIfAborted()
  return results
}
function describeNative(rows){
  const passed=rows.filter(x=>x.ok).length
  return 'Latihan remote · '+passed+'/4 lulus\n\n'+rows.map(x=>'- '+names[x.key]+' · '+(x.ok?'Lulus':x.issue)).join('\n')
}
module.exports={practiceNative,describeNative,fixture}
