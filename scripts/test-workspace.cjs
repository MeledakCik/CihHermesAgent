const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {recipe}=require('../electron/recipes.cjs')
const {parseSteps,preview,workflow,files}=require('../electron/workspace-tools.cjs')
const {parseRemote,runRemote}=require('../electron/remote-actions.cjs')
const channel=require('../electron/tool-channel.cjs')
const {workIntent,runLocalWork}=require('../electron/local-work.cjs')
const {webIntent,runWeb,renderWeb}=require('../electron/web-task.cjs')
test('general web commands select a domain, alias or active surface without a campus default',()=>{
  for(const [text,host,kind] of [
    ['cek tugas di classroom.google.com','classroom.google.com','tasks'],
    ['apa aja tugas di Google Classroom','classroom.google.com','tasks'],
    ['cek tugas di LMS belajar.example pakai chrome','belajar.example','tasks'],
    ['Ringkas tab aktif di Chrome',undefined,'summary'],
    ['cari “harga” di tab aktif Chrome',undefined,'find'],
    ['Cek tugas di tab aktif Chrome',undefined,'tasks'],
    ['buka GitHub di Chrome lalu ringkas isinya','github.com','summary'],
    ['buka contoh.id lalu ringkas di Chrome','contoh.id','summary'],
    ['buka contoh.id di Chrome','contoh.id','open'],
    ['ringkas https://www.kabar.example/seni di chrome','www.kabar.example','summary'],
    ['cek tugas di lms.unikom.ac.id.example di chrome','lms.unikom.ac.id.example','tasks']
  ]){
    const task=webIntent(text)
    assert.equal(task?.kind,kind,text)
    assert.equal(task?.host,host,text)
  }
  assert.equal(webIntent('cek tugas di kampus.example di Browser kerja').work,true)
  assert.equal(webIntent('cek tugas LMS UNIKOM di Chrome'),null)
  assert.equal(webIntent('pilih tab 1 di Chrome'),null)
  assert.equal(webIntent('baca halaman ini di browser kerja'),null)
  assert.equal(webIntent('cek tugas di lms lain'),null)
  assert.equal(webIntent('cek tugas lms saya'),null)
  assert.equal(workIntent('cek tugas LMS saya').scope,'active')
})
test('short follow-ups use only the preceding named site in this conversation',()=>{
  const history=[{role:'user',text:'ringkas portal.example di Chrome'},{role:'assistant',provider:'Web lokal',text:'cek situs lain.example'}]
  assert.equal(webIntent('cek tugas',history).host,'portal.example')
  assert.equal(webIntent('cek tugas di github.com',history).host,'github.com')
  assert.equal(webIntent('cek tugas',history.slice(1)),null)
  assert.equal(webIntent('cek tugas',history.concat({role:'user',text:'hai'})),null)
  assert.equal(webIntent('cek tugas di tab aktif Chrome',history).host,undefined)
})
test('Chrome reads never open a new tab or use an unverified result',async()=>{
  const ctx={activity(){},signal:new AbortController().signal,open:()=>assert.fail()}
  for(const state of ['missing','changed','manual','ambiguous','private','mismatch']){
    for(const text of ['ringkas contoh.id di Chrome','buka contoh.id di Chrome yang sudah terbuka'])
      await assert.rejects(runWeb(webIntent(text),{...ctx,inspect:async()=>({state})}),/Chrome|tab|Tab|Halaman|Alamat/)
  }
  await assert.rejects(runWeb(webIntent('ringkas contoh.id di Chrome'),{...ctx,inspect:async()=>({state:'read',host:'contoh.id.evil',lines:['jangan baca']})}),/tidak sesuai/)
  for(const bad of ['http://contoh.id','https://user@contoh.id','contoh.id/payment','contoh.id/?code=abcdefg','contoh.id/checkout']){
    assert.ok(webIntent('buka '+bad+' di Chrome').error,bad)
  }
  const controller=new AbortController()
  await assert.rejects(runWeb(webIntent('ringkas tab aktif di Chrome'),{...ctx,signal:controller.signal,inspect:async()=>{controller.abort();return {state:'read'}}}),{name:'AbortError'})
})
test('local text extraction filters secrets and reports limited evidence instead of empty task lists',()=>{
  const page={host:'kelas.example',lines:['Tugas aljabar dikumpulkan besok','Tugas aljabar dikumpulkan besok','password contoh','OTP 987654','Tenggat 10.30','Artikel lokal']}
  const result=renderWeb({kind:'tasks'},page)
  assert.equal(result.match(/aljabar/g).length,1)
  assert.doesNotMatch(result,/Artikel|987654|password|OTP/)
  assert.match(renderWeb({kind:'tasks'},{...page,lines:['Selamat datang']}),/Belum terlihat/)
  assert.doesNotMatch(renderWeb({kind:'summary'},page),/password|OTP|987654/)
})
test('explicit Chrome chooses Chrome even with a signed-in work panel, foreground before timeline',async()=>{
  for(const text of ['Cek tugas LMS UNIKOM pakai Chrome yang sudah terbuka','cek tugas lms pake chrome yang udah kebuka']){
    const intent=workIntent(text,[{role:'user',text:'Cek LMS UNIKOM'}])
    assert.ok(intent?.chromeOnly&&intent.existingOnly)
    const actions=[]
    const result=await runLocalWork({intent,signal:new AbortController().signal,
      browser:{panels:{focusDashboard:()=>assert.fail()},timeline:()=>assert.fail()},
      activity:(label,app)=>{assert.equal(app,'Chrome');actions.push(label)},
      ready:async()=>actions.push('visible'),focus:async()=>{actions.push('foreground');return {state:'dashboard',handle:123,document:'42.7'}},
      open:()=>assert.fail(),check:async(target,op)=>{assert.equal(target.handle,123);assert.equal(target.document,'42.7');actions.push(op);return JSON.stringify({state:'events',entries:['Latihan']})}})
    assert.match(result,/dashboard di Chrome/)
    assert.deepEqual(actions,['Mencari dashboard LMS UNIKOM','visible','foreground','Membaca linimasa LMS UNIKOM','timeline'])
  }
})
test('existing Chrome never opens a replacement, reads an unverified tab or switches to another browser',async()=>{
  const intent=workIntent('cek tugas di LMS UNIKOM di Chrome yang sudah terbuka')
  for(const state of ['manual','changed','missing','ambiguous','unavailable','mismatch']){
    let acted=false
    const unexpected=()=>{acted=true}
    await assert.rejects(runLocalWork({intent,signal:new AbortController().signal,activity(){},focus:async()=>({state}),
      browser:{timeline:unexpected},check:unexpected,open:unexpected}),/Chrome|tab/i)
    assert.equal(acted,false)
  }
  const controller=new AbortController()
  let reads=0
  await assert.rejects(runLocalWork({intent,signal:controller.signal,activity(){},focus:async()=>{controller.abort();return {state:'dashboard'}},check:()=>reads++}),{name:'AbortError'})
  assert.equal(reads,0)
})
test('loading markers wait on the same Chrome document, switching tabs stops the read',async()=>{
  const intent=workIntent('cek tugas LMS UNIKOM di Chrome yang sudah terbuka')
  let calls=0,locations=0
  await assert.rejects(runLocalWork({intent,signal:new AbortController().signal,activity(){},
    focus:async()=>{locations++;return {state:'dashboard',handle:93,document:'42.111'}},
    check:async target=>{assert.equal(target.document,'42.111');return ++calls===1?'unknown':'changed'}}),/berubah/)
  assert.equal(calls,2)
  assert.equal(locations,1)
})
test('explicit work browser uses the work panel and never foregrounds Chrome',async()=>{
  const intent=workIntent('cek tugas di LMS UNIKOM di browser kerja')
  assert.equal(intent.workOnly,true)
  assert.match(await runLocalWork({intent,signal:new AbortController().signal,activity(){},focus:()=>assert.fail(),
    browser:{timeline:async()=>'empty'}}),/Browser kerja/)
})
test('only installed system shells are selectable and Cik Hermes credentials stay out of them',()=>{
  const {terminalEnv,shellSpec,dimensions,availableShells}=require('../electron/project-terminal.cjs')
  const env=terminalEnv({PATH:'a',USERPROFILE:'b',OPENAI_API_KEY:'x',TURSO_AUTH_TOKEN:'x',CIKHARMES_TRAINING_KEY:'x',ELECTRON_RUN_AS_NODE:'x',VITE_URL:'x',NODE_OPTIONS:'x',CIK_TRAINING_KEY:'x',database_url:'x',AWS_SECRET_ACCESS_KEY:'x',AWS_ACCESS_KEY_ID:'x'})
  assert.deepEqual(availableShells('C:\\Windows',file=>({isFile:()=>file.endsWith('cmd.exe')})),['cmd'])
  assert.deepEqual(availableShells('relative',()=>({isFile:()=>true})),[])
  assert.deepEqual(availableShells('C:\\Windows',()=>{throw Error('blocked')}),[])
  assert.ok(!Object.values(env).includes('x'))
  assert.equal(env.PATH,'a')
  assert.equal(env.USERPROFILE,'b')
  const cli='C:\\apps\\codex\\codex.exe'
  assert.equal(terminalEnv({Path:'C:\\Windows'},cli).Path,'C:\\Windows;C:\\apps\\codex')
  assert.equal(terminalEnv({Path:'C:\\Apps\\Codex'},cli).Path,'C:\\Apps\\Codex')
  assert.equal(path.basename(shellSpec('cmd','system')[0]),'cmd.exe')
  assert.equal(path.basename(shellSpec('powershell','system')[0]),'powershell.exe')
  assert.throws(()=>shellSpec('cmd /c abc','root'))
  assert.deepEqual(dimensions(4000,0),{cols:500,rows:2})
  assert.deepEqual(parseRemote('buka CMD'),{op:'terminal',shell:'cmd'})
  assert.equal(parseRemote('buka cmd lalu jalankan perintah'),null)
})
test('Chrome tab by domain uses a verified origin, no new tabs or internal browser',async()=>{
  const action=parseRemote('Pilih tab contoh.id di Google Chrome')
  assert.deepEqual(action,{op:'chromeSite',target:'contoh.id'})
  assert.equal(parseRemote('pilih tab contoh.id/akun di Chrome'),null)
  assert.equal(parseRemote('pilih tab contoh.id di browser kerja').op,'select')
  const ctx={signal:new AbortController().signal,activity:(_,kind,app)=>assert.deepEqual([kind,app],['browser','Chrome'])}
  const result=await runRemote(action,{...ctx,check:async(target,op)=>{
    assert.equal(target.address,'https://contoh.id')
    assert.equal(op,'focus-site')
    return 'focused'
  }})
  assert.match(result,/aktif di Chrome/)
  for(const state of ['changed','ambiguous','missing','manual'])
    await assert.rejects(runRemote(action,{...ctx,check:async()=>state}),/Chrome|tab/i)
})
test('on-demand activity describes only verified apps and never relies on a model or cached prompt',async()=>{
  for(const q of ['cek aku sedang ngapain?','aku lagi ngapain','coba lihat aktivitas saya','tolong cek aplikasi apa yang aktif sekarang?']){
    const action=parseRemote(q)
    assert.equal(action?.op,'activity')
    const raw={active:'chrome',host:'example.org',others:['Code','Code','chrome','https://example.org/private'],title:'secret'}
    const result=await runRemote(action,{signal:new AbortController().signal,activity(){},check:async(_,op)=>{assert.equal(op,'activity');return JSON.stringify(raw)}})
    assert.match(result,/Google Chrome.*example.org/)
    assert.match(result,/Visual Studio Code/)
    assert.doesNotMatch(result,/secret|private/)
  }
  assert.equal(parseRemote('cek aku sedang ngapain lalu kirim email'),null)
})
test('Windows resolves Codex from its registered app package without a PATH entry',()=>{
  const {windowsCodex}=require('../electron/codex-location.cjs')
  const root='C:\\Program Files\\WindowsApps\\OpenAI.Codex_26.1209.2770.0_x64__2p2nqsd0c76g0'
  const expected=path.win32.join(root,'app','resources','codex.exe')
  const file=windowsCodex({lookup:()=>({status:0,stdout:root}),exists:file=>file===expected,env:{SystemRoot:'C:\\Windows',Path:''}})
  assert.equal(file,expected)
})

test('workflows use up to five known, distinct steps and never accept scripts or credentials',()=>{
  const tool={action:'workflow',trigger:'ringkas proyek',steps:['project.files','cli.versions']}
  assert.deepEqual(recipe(tool),tool)
  assert.deepEqual(parseSteps('tolong jalankan daftar file lalu cek versi CLI'),tool.steps)
  for(const steps of [[],['git.status','git.status'],['rm'],[null],['project.files;dir'],[...tool.steps,'git.status','git.diff','git.log','computer.info']]){
    assert.equal(recipe({...tool,steps}),null)
  }
  for(const extra of [{code:'run'},{env:{}},{topic:'info'},{trigger:'token login'},{args:['version']}])assert.equal(recipe({...tool,...extra}),null)
  for(const cmd of ['rm -rf','dir && other','git status --unknown','dir + dir','ls + not.allowed'])assert.equal(parseSteps(cmd),null)
})
test('project previews honor root and size constraints, npm script names do not run commands',async t=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cikharmes-steps-'))
  t.after(()=>fs.rm(folder,{recursive:true,force:true}))
  await fs.writeFile(path.join(folder,'package.json'),JSON.stringify({scripts:{dev:'not-executed'}}))
  await fs.writeFile(path.join(folder,'credentials.json'),'hidden')
  await fs.writeFile(path.join(folder,'too-large.txt'),Buffer.alloc(524289))
  assert.ok(!(await files(folder)).some(x=>x.name==='credentials.json'))
  for(const name of ['credentials.json','../package.json','too-large.txt','.env','file.exe'])await assert.rejects(preview(folder,name))
  assert.equal((await workflow(['project.scripts'],{folder}))[0].text,'dev')
  await assert.rejects(workflow(['cli.versions'],{folder,signal:AbortSignal.abort()}))
})
test('desktop selects only an unambiguous target by process identity', async()=>{
  const action=parseRemote('tolong aktifkan aplikasi VS Code')
  const signal=new AbortController().signal
  const apps=[{label:'Code',key:'100-777'}]
  const requests=[]
  const check=async(target,operation)=>{
    requests.push([operation,target.address])
    return operation==='list'?JSON.stringify(apps):'focused'
  }
  const options={signal,activity(){},check}
  assert.match(await runRemote(action,options),/difokuskan/)
  assert.deepEqual(requests,[['list',''],['focus','100-777']])
  apps.push({label:'Code',key:'200-777'})
  await assert.rejects(runRemote(action,options))
  assert.equal(requests.length,3)
  assert.equal(parseRemote('aktifkan aplikasi Code & command'),null)
  assert.equal(parseRemote('fokus aplikasi code lalu klik tombol')?.op,'focus')
  await assert.rejects(runRemote(parseRemote('fokus aplikasi code lalu klik tombol'),options))
})
test('a local client must authenticate each request and cannot reuse a different project key',async t=>{
  const scope=randomUUID().replaceAll('-','')
  const key=randomUUID()
  let runs=0
  const server=await channel.listen(scope,key,async()=>{runs++;return 'ok'})
  t.after(()=>server.close())
  await assert.rejects(channel.request(scope,'',{op:'run_tool'}))
  await assert.rejects(channel.request(scope,'wrong',{op:'run_tool'}))
  assert.equal(runs,0)
  assert.equal(await channel.request(scope,key,{op:'run_tool'}),'ok')
  assert.equal(runs,1)
})

test('recent pages are local, omit sign-in URLs and secrets, and stay scoped to the project',async()=>{
  const {createRecentPages,safePage}=require('../electron/recent-pages.cjs')
  for(const url of ['https://example.org/login/','https://example.org/callback/xyz','https://example.org/?key=123','https://example.org/#token','http://example.org/','https://example.org/log%69n','https://example.org/8395751','https://me:pw@example.org/','file:///C:/secret'])assert.equal(safePage(url),null)
  const store=new Map()
  const history=createRecentPages({root:'cache',read:async k=>store.get(k),write:async(k,v)=>store.set(k,v),serialize:fn=>fn()})
  await history.save('projectA',['https://example.org/','https://example.org/','http://localhost:3000/ui','https://example.org/password'])
  assert.deepEqual(await history.load('projectB'),[])
  assert.deepEqual(await history.load('projectA'),['https://example.org/','http://localhost:3000/ui'])
  await history.save('projectA',Array.from({length:17},(_,i)=>'https://example.org/'+i))
  assert.equal((await history.load('projectA')).length,8)
})
test('model failures show actionable messages without forwarding stderr, tokens or private paths',()=>{
  const {providerFailure}=require('../electron/provider-failure.cjs')
  for(const [err,expected] of [['HTTP 401',/autentikasi/],['provider custom resolved without credentials',/belum dikonfigurasi/],['rate limit',/Batas pemakaian/],['HTTP 503',/jaringan/],['model_not_found',/tidak tersedia/],['unhandled exception',/kode 1/]]){
    const result=providerFailure({chosen:'hermes',detail:err+' Bearer sensitive-fixture',code:1,provider:'gemini'})
    assert.match(result,expected)
    assert.doesNotMatch(result,/sensitive-fixture|Bearer/)
  }
})
