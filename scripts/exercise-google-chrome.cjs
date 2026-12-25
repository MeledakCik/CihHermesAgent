// The computer agent in a real Chrome with a temporary profile, on Google and YouTube. A scripted stand-in chooses the
// steps, so no model and no quota is used. Start it through scripts/hidden-desktop.ps1: then Chrome opens on a desktop of
// its own, and the person's windows, mouse and keyboard are left alone.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawn}=require('node:child_process')
const agent=require('../electron/computer-agent.cjs'),{connect}=require('../electron/native-control.cjs')
const wait=ms=>new Promise(r=>setTimeout(r,ms)),out=process.argv[2],rounds=Number(process.argv[3])||3
const say=line=>{fs.appendFileSync(out,line+'\n')}
const file=[process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean).map(d=>path.join(d,'Google/Chrome/Application/chrome.exe')).find(f=>fs.existsSync(f))
const requests=[
  {say:'buka chrome yang aktif , di yt cari lagu montagem vandela lalu jalankan',link:/vandela/i,good:url=>/youtube\.com\/(?:watch|shorts)/.test(url)},
  {say:'buka chrome lalu cari cuaca bandung di google',good:url=>/google\.com\/search\?q=cuaca/.test(url)},
]
async function main(){
  let failed=0
  // Google answers many searches in a row with a robot check, so by default only YouTube is repeated.
  for(const request of requests.slice(0,process.argv[4]==='semua'?2:1))for(let n=1;n<=rounds;n++){
    const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cikharmes-practice-')),at=Date.now(),flags=['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--mute-audio','--disable-backgrounding-occluded-windows']
    // Starts on an empty tab, exactly as in the report.
    const chrome=spawn(file,[...flags,'--window-size=1100,850','chrome://newtab'],{stdio:'ignore'})
    const link=(query,signal)=>connect({...query,fixturePid:chrome.pid},signal);let note='',last='',steps=[]
    try{
      await wait(3500)
      const ctx={signal:AbortSignal.timeout(45000),valid:()=>true,link,where:'',activity(){},installedNames:async()=>[],emit:rows=>{steps=rows.map(r=>r.label+(r.state==='failed'?'(gagal)':''))},open:async()=>true,ask:async()=>true,
        openSite:async url=>{spawn(file,[...flags,url],{stdio:'ignore'}).unref()}}
      await agent.run({task:request.say,ctx,models:[{provider:'groq',label:'Pengganti'}],lane:async({prompt,use:call})=>{
        let page=prompt
        for(let i=0;request.link&&i<5;i++){
          const row=page.split('\n').find(l=>/^\[\d+\] (?:tautan|item)/.test(l)&&request.link.test(l)&&!/channel/i.test(l))
          // As in tool-lane.cjs: a step that fails is told to the model, which looks again.
          let missed=false;const tried=error=>{if(error.fatal)throw error;missed=true;return ''}
          page=await (row?call('komputer.klik',{nomor:Number(/\d+/.exec(row)[0])}):await call('komputer.lihat',{app:'chrome'})).catch(tried)
          if(row&&!missed)break
        }
        return {text:'ok'}
      }})
    }catch(error){note=' '+error.message}
    const channel=link({app:'chrome',action:'look'},AbortSignal.timeout(20000));const view=await channel.inspect().catch(e=>({error:e.message}));channel.close();last=view.url||view.error
    const ok=request.good(last||'');if(!ok)failed++
    say((ok?'OK    ':'GAGAL ')+n+' '+request.say.slice(0,30)+' '+Math.round((Date.now()-at)/100)/10+' s'+note+' '+String(last).slice(0,100)+' | '+steps.join(' > ').slice(0,260))
    chrome.kill();await wait(700);fs.rmSync(profile,{recursive:true,force:true,maxRetries:6,retryDelay:250})
  }
  say(failed?failed+' gagal':'Semua lolos')
}
main().catch(error=>say('ERROR '+error.stack)).finally(()=>process.exit())
