// Signs an installer for the app's own update check. The private key stays on this laptop, encrypted by Windows for
// this Windows account, outside the repository. Make a copy of it with --backup and keep that offline.
//   node scripts/sign-update.cjs --new             make the key once and write the public half to electron/update-key.json
//   node scripts/sign-update.cjs                   sign release/CikHarmes-Agent-Setup-<version>.exe, after npm run dist
//   node scripts/sign-update.cjs --backup <file>   write the private key, unencrypted, to for example a USB drive
const fs=require('node:fs'),path=require('node:path')
const {spawnSync}=require('node:child_process')
const {generateKeyPairSync,createPrivateKey,createPublicKey,sign}=require('node:crypto')
const {message,nameOf,hashOf,valid}=require('../electron/update-signature.cjs')
const root=path.join(__dirname,'..'),pinned=path.join(root,'electron','update-key.json')
const home=process.env.CIK_UPDATE_KEY_DIR||path.join(process.env.USERPROFILE||require('node:os').homedir(),'.cik-hermes')
const file=path.join(home,'update-key.dpapi')
const stop=text=>{console.error(text);process.exit(1)}
// The key goes through standard input, so it is never on a command line.
function dpapi(way,input){
  const run=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    "Add-Type -AssemblyName System.Security;$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::"+way+"($b,$null,'CurrentUser'))"],{input,encoding:'utf8',windowsHide:true})
  if(run.status!==0)stop('Windows tidak bisa membuka atau mengunci kunci ini.')
  return run.stdout.trim()
}
const load=()=>fs.existsSync(file)?createPrivateKey({key:Buffer.from(dpapi('Unprotect',fs.readFileSync(file,'utf8')),'base64'),format:'der',type:'pkcs8'}):stop('Kunci belum ada. Jalankan dulu dengan --new.')
async function main(){
  const [op,target]=process.argv.slice(2)
  if(op==='--new'){
    if(fs.existsSync(file)||JSON.parse(fs.readFileSync(pinned,'utf8')).publicKey)stop('Kunci sudah ada. Kunci baru membuat aplikasi yang sudah terpasang menolak pembaruan berikutnya.')
    const pair=generateKeyPairSync('ed25519')
    fs.mkdirSync(home,{recursive:true})
    fs.writeFileSync(file,dpapi('Protect',pair.privateKey.export({format:'der',type:'pkcs8'}).toString('base64')),{flag:'wx',mode:0o600})
    fs.writeFileSync(pinned,JSON.stringify({publicKey:pair.publicKey.export({format:'der',type:'spki'}).toString('base64')})+'\n')
    return console.log('Kunci dibuat di '+file+'. Simpan salinannya dengan --backup, lalu build versi berikutnya.')
  }
  const key=load(),publicKey=createPublicKey(key).export({format:'der',type:'spki'}).toString('base64')
  if(op==='--backup'){
    if(!target)stop('Sebutkan file tujuan, misalnya E:\\cik-hermes-update.pem')
    fs.writeFileSync(path.resolve(target),key.export({format:'pem',type:'pkcs8'}),{flag:'wx',mode:0o600})
    return console.log('Salinan ditulis. Simpan di luar laptop ini dan jangan unggah ke mana pun.')
  }
  if(op)stop('Pilihan tidak dikenal: '+op)
  if(JSON.parse(fs.readFileSync(pinned,'utf8')).publicKey!==publicKey)stop('Kunci di laptop ini berbeda dengan yang ditanam di aplikasi.')
  const {version}=require('../package.json')
  const installer=path.join(root,'release','CikHarmes-Agent-Setup-'+version+'.exe')
  if(!fs.existsSync(installer))stop('Installer '+version+' tidak ditemukan. Jalankan npm run dist dulu.')
  const hash=await hashOf(installer),signature=sign(null,message(version,hash),key).toString('base64')
  if(!valid(publicKey,version,hash,signature))stop('Tanda tangan tidak lolos pemeriksaan.')
  fs.writeFileSync(path.join(root,'release',nameOf(version)),signature+'\n')
  console.log('Siap: release/'+nameOf(version)+'. Unggah bersama installer, blockmap, dan latest.yml.')
}
main().catch(error=>stop(error.message))
