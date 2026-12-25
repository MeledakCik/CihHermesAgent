// A second lock on updates. The hash in latest.yml comes from the same GitHub release as the installer, so whoever can
// publish a release can change both. This signature is made with a key that never goes to GitHub.
// update-key.json holds the public half. While it is empty, updates work as before.
const fs=require('node:fs')
const {createHash,createPublicKey,verify}=require('node:crypto')
const {publicKey=''}=require('./update-key.json')
const site='https://github.com/MeledakCik/CihHermesAgent/releases/download/'
const message=(version,sha512)=>Buffer.from('cik-hermes-update/1\n'+version+'\n'+sha512+'\n')
const nameOf=version=>'CikHarmes-Agent-Setup-'+version+'.exe.sig'
const hashOf=file=>new Promise((resolve,reject)=>{
  const hash=createHash('sha512')
  fs.createReadStream(file).on('error',reject).on('data',part=>hash.update(part)).on('end',()=>resolve(hash.digest('hex')))
})
const valid=(key,version,sha512,signature)=>{
  try{return verify(null,message(version,sha512),createPublicKey({key:Buffer.from(key,'base64'),format:'der',type:'spki'}),Buffer.from(signature,'base64'))}catch{return false}
}
// The version is part of what is signed, so an old installer cannot be offered again under a new number.
async function verifyUpdate({file,version},{key=publicKey,request=fetch}={}){
  if(!/^\d+\.\d+\.\d+$/.test(version||'')||!file)return false
  const response=await request(site+'v'+version+'/'+nameOf(version),{signal:AbortSignal.timeout(20000)})
  if(!response.ok)return false
  const signature=(await response.text()).trim()
  return /^[A-Za-z0-9+/]{86}==$/.test(signature)&&valid(key,version,await hashOf(file),signature)
}
module.exports={verifyUpdate,signed:!!publicKey,message,nameOf,hashOf,valid}
