const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const {EventEmitter}=require('node:events')
const {createReporter,describe}=require('../electron/error-reports.cjs')
const {createUpdater}=require('../electron/updater.cjs')
const root='C:\\Program Files\\CikHarmes Agent\\resources\\app.asar'
const about={root,version:'0.8.0',os:{platform:'win32',release:'10.0.26300'}}
const failure=Object.assign(new TypeError('sandi budi@contoh.id di C:\\Users\\Budi\\rahasia.txt'),{code:'ENOENT',
  stack:`TypeError: sandi budi@contoh.id di C:\\Users\\Budi\\rahasia.txt:1:2
    at baca (${root}\\electron\\training.cjs:12:34)
    at async klien (C:\\Users\\Budi\\klien\\app.js:3:4)
    at ${root}\\electron\\main.cjs:5:6
    at t (file:///C:/Program%20Files/CikHarmes%20Agent/resources/app.asar/dist/assets/index-Ab_1.js:7:8)
    at x (${root}\\node_modules\\lain\\index.js:9:9)
    at node:internal/process/task_queues:105:5`})
function setup(options={}){
  let saved,clock=1e12
  const calls=[]
  const reporter=createReporter({file:'problems',...about,read:async(_,d)=>structuredClone(saved??d),write:async(_,s)=>{saved=structuredClone(s)},serialize:fn=>fn(),now:()=>clock,
    request:async(url,init)=>{calls.push({url,init,data:JSON.parse(init.body)});return options.reply?.()??{ok:true,status:200}}})
  return {reporter,calls,saved:()=>saved,later:ms=>{clock+=ms}}
}
test('a report keeps the place of the problem and drops all text, and the server accepts it',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},async()=>{
  const r=describe('main',failure,about)
  assert.deepEqual(r,{version:'0.8.0',os:'win32 10.0.26300',kind:'main',name:'TypeError',code:'ENOENT',
    frames:['electron/training.cjs:12:34','electron/main.cjs:5:6','app/index-Ab_1.js:7:8']})
  const source=await fs.readFile(path.join(__dirname,'../backend/lib/reports.ts'),'utf8')
  const {validReport}=await import('data:text/javascript,'+encodeURIComponent(require('node:module').stripTypeScriptTypes(source)))
  for(const [kind,error] of [['main',failure],['promise','teks biasa'],['promise',undefined],['view',{name:'Budi',stack:'x'}],['renderer-gone',{code:'oom'}],['child-gone',{code:'launch-failed'}],['update',Error('x')]]){
    const row=describe(kind,error,about)
    assert.equal(validReport({...row,count:1}),true,kind)
    assert.doesNotMatch(JSON.stringify(row),/budi|rahasia|klien|sandi/i)
  }
  assert.equal(describe('lain',failure,about),undefined)
})
test('equal problems are counted, sent once and only for a signed-in account',async()=>{
  const {reporter,calls,saved}=setup()
  await reporter.record('main',failure);await reporter.record('main',failure);await reporter.record('promise',Error('x'))
  assert.equal(await reporter.flush(''),false)
  assert.equal(calls.length,0)
  assert.equal(await reporter.flush('token'),true)
  assert.deepEqual(calls[0].data.reports.map(r=>r.count),[2,1])
  assert.equal(saved().rows.length,0)
  assert.equal(await reporter.flush('token'),false)
  assert.equal(calls.length,1)
})
test('a refusal or outage never causes a burst of requests and the queue stays small',async()=>{
  const answers=[{ok:false,status:429},{ok:false,status:400}]
  const {reporter,calls,saved,later}=setup({reply:()=>answers.shift()})
  for(let i=0;i<40;i++)await reporter.record('main',{name:'Error',stack:`at ${root}\\electron\\main.cjs:${i+1}:1`})
  assert.equal(saved().rows.length,20)
  await reporter.flush('token');await reporter.flush('token')
  assert.equal(calls.length,1)
  assert.equal(saved().rows.length,20)
  later(900001)
  await reporter.flush('token')
  assert.equal(saved().rows.length,10)
})
test('daily limit holds and switching off removes what was waiting',async()=>{
  const {reporter,calls,later}=setup()
  for(let i=0;i<12;i++){await reporter.record('main',{stack:`at ${root}\\electron\\main.cjs:${i+1}:1`});await reporter.flush('token');later(900001)}
  assert.equal(calls.length,8)
  await reporter.choose(false)
  assert.equal(await reporter.record('main',failure),false)
  assert.deepEqual(await reporter.settings(),{enabled:false,waiting:0})
  await assert.rejects(reporter.choose('ya'))
})
function updates(extra={}){
  const updater=Object.assign(new EventEmitter(),{checks:0,installed:[],checkForUpdates:async()=>{updater.checks++},quitAndInstall:(...a)=>updater.installed.push(a)})
  const seen=[],reports=[]
  const app=createUpdater({updater,supported:true,busy:()=>'',notify:s=>seen.push(s.status+s.percent),report:e=>reports.push(e),...extra})
  return {updater,app,seen,reports}
}
test('an update downloads by itself but installs only on request, never during a task',async()=>{
  let busy='Tunggu tugas',order=[]
  const {updater,app,seen}=updates({busy:()=>busy,save:async()=>{order.push('save')}})
  assert.equal(updater.autoDownload,true)
  assert.equal(updater.allowDowngrade,false)
  await assert.rejects(app.install(),/belum siap/)
  updater.emit('update-available',{version:'0.9.0'})
  for(const percent of [1,5.5,6,50,NaN])updater.emit('download-progress',{percent})
  updater.emit('update-downloaded',{version:'0.9.0'})
  assert.deepEqual(seen,['downloading0','downloading5','downloading50','ready100'])
  await assert.rejects(app.install(),/Tunggu tugas/)
  assert.equal(updater.installed.length,0)
  busy=''
  await app.install()
  assert.deepEqual(order,['save'])
  assert.deepEqual(updater.installed,[[true,true]])
  await app.check()
  assert.equal(updater.checks,0)
})
test('offline checks stay quiet, broken downloads are reported, and a failed save stops the install',async()=>{
  const {updater,app,reports}=updates({save:async()=>{throw Error('disk')}})
  updater.emit('checking-for-update');updater.emit('error',Error('offline'))
  assert.equal(app.state().status,'failed')
  assert.equal(reports.length,0)
  updater.emit('update-available',{version:'../../x'})
  assert.equal(app.state().version,'')
  updater.emit('error',Error('sha512'))
  assert.equal(reports.length,1)
  updater.emit('update-downloaded',{version:'0.9.0'})
  await assert.rejects(app.install(),/disk/)
  assert.equal(updater.installed.length,0)
  const off=createUpdater({updater:null,supported:false,busy:()=>'',notify(){}})
  off.start()
  assert.equal((await off.check()).status,'unsupported')
})
test('privacy contact opens outside the app and the policy names the new data',async()=>{
  const policy=await fs.readFile(path.join(__dirname,'../docs/kebijakan-privasi.md'),'utf8')
  for(const text of ['mailto:depupdev@gmail.com','https://depupstudio.com/cikharmes/privacy-policy','Laporan masalah aplikasi'])assert.ok(policy.includes(text))
  const main=await fs.readFile(path.join(__dirname,'../electron/main.cjs'),'utf8')
  const code=/const allowedExternalHosts[\s\S]*?\n\]\n[\s\S]*?\n}\n/.exec(main)[0]
  const allowed=Function(code+'return isAllowedExternalUrl')()
  for(const url of ['mailto:depupdev@gmail.com','https://depupstudio.com/cikharmes/privacy-policy'])assert.equal(allowed(url),true)
  for(const url of ['mailto:orang@lain.id','mailto:depupdev@gmail.com?body=x','https://depupstudio.com.jahat.id','http://depupstudio.com'])assert.equal(allowed(url),false)
})
