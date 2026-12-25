// The app's own files, its window rules and its updates.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {EventEmitter}=require('node:events')
const {generateKeyPairSync,sign}=require('node:crypto')
const {createUpdater}=require('../electron/updater.cjs')
const {verifyUpdate,message,hashOf}=require('../electron/update-signature.cjs')
const {unsafeSwitch}=require('../electron/security.cjs')
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')

test('an update needs our own signature, for this file and this version',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-sign-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const file=path.join(dir,'setup.exe');fs.writeFileSync(file,'installer')
  const pair=generateKeyPairSync('ed25519'),other=generateKeyPairSync('ed25519')
  const key=pair.publicKey.export({format:'der',type:'spki'}).toString('base64')
  const make=async(version,by=pair)=>sign(null,message(version,await hashOf(file)),by.privateKey).toString('base64')
  const check=(text,version='1.2.3',ok=true)=>verifyUpdate({file,version},{key,request:async url=>{
    assert.equal(url,'https://github.com/MeledakCik/CihHermesAgent/releases/download/v'+version+'/CikHarmes-Agent-Setup-'+version+'.exe.sig')
    return {ok,text:async()=>text}}})
  const good=await make('1.2.3')
  assert.equal(await check(good+'\n'),true)
  assert.equal(await check(good,'1.2.4'),false,'an old installer under a new number')
  assert.equal(await check(await make('1.2.3',other)),false)
  assert.equal(await check('',undefined,false),false);assert.equal(await check('x'),false)
  assert.equal(await verifyUpdate({file,version:'../x'},{key,request:()=>assert.fail()}),false)
  assert.equal(await verifyUpdate({file,version:'1.2.3'},{key:'',request:async()=>({ok:true,text:async()=>good})}),false)
  fs.appendFileSync(file,'!');assert.equal(await check(good),false,'a changed file')
})
test('an update without a valid signature is never ready, also not when the app closes',async()=>{
  for(const [answer,status,onQuit] of [[true,'ready',true],[false,'failed',false],[Error('offline'),'failed',false]]){
    const updater=Object.assign(new EventEmitter(),{checkForUpdates:async()=>{updater.checks=(updater.checks||0)+1},quitAndInstall:()=>assert.fail()}),reports=[]
    const app=createUpdater({updater,supported:true,busy:()=>'',notify(){},report:e=>reports.push(e.code),verify:async()=>{if(answer instanceof Error)throw answer;return answer}})
    updater.emit('update-available',{version:'1.2.3'});updater.emit('update-downloaded',{version:'1.2.3',downloadedFile:'x'})
    assert.equal(updater.autoInstallOnAppQuit,true,'the library registers its close handler here')
    await null;assert.equal(updater.autoInstallOnAppQuit,false)
    await new Promise(setImmediate)
    assert.equal(app.state().status,status);assert.equal(updater.autoInstallOnAppQuit,onQuit)
    if(status!=='ready')await assert.rejects(app.install())
    await app.check()
    // A refused update is not downloaded over and over. A signature that could not be fetched is tried again.
    assert.equal(updater.checks,answer instanceof Error?1:undefined)
    assert.deepEqual(reports,answer===false?['ERR_UPDATE_SIGNATURE']:[])
  }
})
test('switches that open the window to other programs are recognised',()=>{
  assert.equal(unsafeSwitch(name=>name==='remote-debugging-port'),'remote-debugging-port')
  assert.equal(unsafeSwitch(name=>['hidden','allow-file-access-from-files','updated'].includes(name)),'')
})
test('the installed app is locked: fuses, page rules and every message checked',()=>{
  const {electronFuses:fuses}=JSON.parse(read('package.json')).build
  assert.deepEqual([fuses.enableEmbeddedAsarIntegrityValidation,fuses.onlyLoadAppFromAsar,fuses.enableNodeOptionsEnvironmentVariable,fuses.enableNodeCliInspectArguments],[true,true,false,false])
  const main=read('electron/main.cjs').replace(/\r/g,'')
  // Each handler checks who is calling before it does anything.
  const handlers=[...main.matchAll(/ipcMain\.(?:handle|on)\([^\n]*\n([^\n]*)/g)]
  assert.ok(handlers.length>10)
  for(const [text,next] of handlers)assert.match(next,/assertTrustedAuthRenderer\(event\)/,text)
  const page=read('index.html')
  for(const rule of ["object-src 'none'","base-uri 'none'","form-action 'none'","frame-src 'none'"])assert.ok(page.includes(rule),rule)
  assert.doesNotMatch(page,/script-src[^;]*(?:unsafe-inline|'unsafe-eval'|https?:)/)
  const built=path.join(__dirname,'..','dist','index.html')
  if(fs.existsSync(built)){
    const csp=/connect-src[^;"]*/.exec(fs.readFileSync(built,'utf8'))[0]
    assert.doesNotMatch(csp,/\*|127\.0\.0\.1|localhost|ws:/)
  }
})
