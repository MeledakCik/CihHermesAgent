// Opt-in model test on an isolated Electron profile. No physical ADB device is used.
// Run with node scripts/exercise-phone-language.cjs after packaging the app.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
if(!process.versions.electron){
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'cikharmes-phone-'))
  try{
    const child=require('node:child_process').spawnSync(require('electron'),[__filename],{
      timeout:355000,stdio:'inherit',windowsHide:true,env:{...process.env,CIKHARMES_TEST_ROOT:tmp}
    })
    if(child.error)throw child.error
    process.exitCode=child.status??1
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true,maxRetries:8,retryDelay:250})
  }
  return
}
const {app}=require('electron')
app.setPath('userData',process.env.CIKHARMES_TEST_ROOT)
const lib=path.join(process.env.CIKHARMES_PACKAGED_TEST||path.resolve(__dirname,'../release/win-unpacked'),'resources','app.asar','electron')
const fromApp=name=>require(path.join(lib,name+'.cjs'))
const {createStandin}=require('./phone-training/standin-adb.cjs')
const phone=fromApp('phone-agent')
const brain=fromApp('local-brain').createLocalBrain({root:process.env.CIKHARMES_BRAIN_ROOT||path.join(process.env.APPDATA,'cikharmes-agent'),graphics:false})
const abort=AbortSignal.timeout(315000)
async function check(query,expected){
  const adb=createStandin({speed:0.015,overlay:false})
  assert.equal(adb.file,'standin')
  const events=[]
  let asked=0,used=0
  const ctx={signal:abort,adb,opening:0,valid:()=>true,activity:t=>events.push(t),
     ask:async card=>{asked++;return asked===1&&card.kind==='phone'}}
  const model={provider:'local',label:'Qwen3.5',use:fn=>brain.use(config=>{used++;return fn(config)},abort)}
  assert.equal(fromApp('reply-mode').replyMode(query),'')
  assert.ok(phone.goal(query))
  const result=await phone.run({ctx,task:query,models:[model],steps:6})
  console.log('Local model:',brain.state().name,'used',used,'permissions',asked,'events',events)
  console.log('Result',result.text.slice(0,160),'state',adb.phone.clockTab,'actions',adb.sent.map(r=>r[0]))
  assert.equal(used,1)
  assert.equal(asked,1)
  assert.ok(events.some(t=>/terdeteksi di HP/.test(t)))
  assert.ok(events.some(t=>/terbaca/.test(t)))
  assert.equal(adb.phone.app,'com.transsion.deskclock')
  assert.equal(adb.phone.clockTab,expected)
  assert.match(result.text,new RegExp(expected+'.*sudah dipilih','i'))
  assert.deepEqual(adb.sent.map(r=>r[0]),['shell','shell','launch','tap','shell'])
  assert.deepEqual(adb.sent.filter(r=>r[0]==='shell').map(r=>r[1]),['settings get system show_touches','settings put system show_touches 1','settings put system show_touches 0'])
  console.log('PASS: local Qwen selected',expected,'with one tap and restored show_touches.')
}
async function main(){
  const {replyMode}=fromApp('reply-mode')
  for(const query of ['di HP, ketuk yang tadi muncul dong','klik tombol yang itu di ponselku','di hape pencet yang di sana dong','Eits, di HP ketuk tombol yang barusan','Pilih aplikasi yang tadi di ponsel dong','di HP tap Kalender atau Galeri']){
    assert.equal(replyMode(query),'choosePhone',query)
    assert.equal(phone.goal(query),null,query)
  }
  const adb=createStandin({speed:0.015,overlay:false})
  assert.equal(adb.file,'standin')
  adb.phone.app='com.transsion.deskclock'
  const task='Yah bro, kasih tau aku nama aplikasi apa yang terbuka utama di HP ya?'
  assert.equal(phone.goal(task)?.status,true)
  const result=await phone.screenStatus({task,adb,signal:abort,ask:async card=>card.kind==='phone'})
  assert.match(result,/aktif di HP/i)
  assert.deepEqual(adb.sent,[])
  console.log('PASS: unclear targets ask first, status is read-only.')
  await check('tolong di hape buka Jam lalu ketuk tab Stopwatch ya','Stopwatch')
  await check('buka Jam di ponsel terus pilih tab Alarm dong','Alarm')
}
app.whenReady().then(main).then(()=>0,e=>{console.error(e.message.slice(0,260));return 1}).then(code=>{brain.stop();app.exit(code)})