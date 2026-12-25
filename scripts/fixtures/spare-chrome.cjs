// A Chrome of its own with an empty temporary profile, so an exercise never touches the person's Chrome.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {spawn}=require('node:child_process')
const {setTimeout:delay}=require('node:timers/promises')
const {connect}=require('../../electron/native-control.cjs')
async function open(url,{position='-2600,40'}={}){
  let file
  for(const dir of [process.env.ProgramFiles,process.env['ProgramFiles(x86)'],process.env.LOCALAPPDATA].filter(Boolean)){
    const exe=path.join(dir,'Google','Chrome','Application','chrome.exe')
    if(!file&&await fs.stat(exe).then(()=>true,()=>false))file=exe
  }
  if(!file)throw Error('Chrome belum terpasang.')
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'cikharmes-practice-'))
  const child=spawn(file,['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--force-renderer-accessibility','--disable-backgrounding-occluded-windows','--window-size=900,700','--window-position='+position,'--new-window',url],{stdio:'ignore'})
  await delay(2500)
  return {pid:child.pid,
    // Every question to Windows is held to this Chrome's own process.
    link:(query,signal)=>connect({...query,fixturePid:child.pid},signal),
    async close(){
      const gone=new Promise(done=>child.once('exit',done))
      child.kill();await Promise.race([gone,delay(2000)])
      await fs.rm(profile,{recursive:true,force:true,maxRetries:6,retryDelay:250}).catch(()=>{})
    }}
}
module.exports={open}
