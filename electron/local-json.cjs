// A local file that can no longer be read (cut off, or encrypted for another Windows account) must not
// block the app forever. It is moved aside with its time, never deleted, and the caller starts fresh.
const path=require('node:path')
async function setAside(fs,filePath,now=Date.now()){
  const aside=filePath+'.rusak-'+now
  await fs.rename(filePath,aside)
  return path.basename(aside)
}
async function readOrSetAside({fs,filePath,fallback,decode,onSetAside=()=>{}}){
  let content
  try{content=await fs.readFile(filePath)}catch(error){
    if(error.code==='ENOENT')return fallback
    throw new Error('Data lokal '+path.basename(filePath)+' tidak dapat dibaca.')
  }
  try{return JSON.parse(await decode(content))}catch{
    const name=await setAside(fs,filePath).catch(()=>null)
    if(!name)throw new Error('Data lokal '+path.basename(filePath)+' tidak dapat dibaca.')
    onSetAside(name)
    return fallback
  }
}
// Windows refuses to replace a file for a moment while something else reads it, such as an antivirus scan. The new text
// is already on disk by then, so the swap is tried again instead of losing a chat or a setting.
const waits=[20,60,150,300,600]
async function replaceFile(fs,from,to,pause=ms=>new Promise(done=>setTimeout(done,ms))){
  for(let i=0;;i++){
    try{return await fs.rename(from,to)}
    catch(error){if(i>=waits.length||!['EPERM','EACCES','EBUSY'].includes(error.code))throw error}
    await pause(waits[i])
  }
}
module.exports={readOrSetAside,setAside,replaceFile}
