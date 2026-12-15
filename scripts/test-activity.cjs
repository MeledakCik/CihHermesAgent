const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs/promises')
const {activityLog,history,safeOutput,filePreview}=require('../electron/activity-log.cjs')
const {createLibrary,commandStep}=require('../electron/tool-library.cjs')
const {createTraining}=require('../electron/training.cjs')
const {workflow}=require('../electron/workspace-tools.cjs')
const reads=require('../electron/work-intent.cjs')
const {windowsCodex,cliEnvironment}=require('../electron/codex-location.cjs')

test('native Codex runs independently of the parent desktop and retains normal policy',()=>{
  const env={Path:'C:\\WindowsApps\\Codex;C:\\npm',CODEX_WINDOWS_REGISTERED_CORE:'parent',CODEX_PERMISSION_PROFILE:'read-only',SystemRoot:'C:\\Windows'}
  const expected='C:\\npm\\node_modules\\@openai\\codex\\node_modules\\@openai\\codex-win32-'+process.arch+'\\vendor\\'+(process.arch==='arm64'?'aarch64':'x86_64')+'-pc-windows-msvc\\bin\\codex.exe'
  assert.equal(windowsCodex({env,exists:file=>file===expected||file==='C:\\WindowsApps\\Codex\\codex.exe'}),expected)
  assert.equal(cliEnvironment(env).CODEX_WINDOWS_REGISTERED_CORE,undefined)
  assert.equal(cliEnvironment(env).CODEX_PERMISSION_PROFILE,'read-only')
  assert.equal(env.CODEX_WINDOWS_REGISTERED_CORE,'parent')
})
test('a read request must have complete coverage in order and no extra work',()=>{
  const expected=['project.files','project.scripts']
  for(const text of [
  "Tiap pagi sebelum mulai kerja saya perlu tahu isi proyek ini. Tampilkan daftar file di folder utama dan nama semua skrip npm yang tersedia. Cukup dua daftar singkat, jangan jalankan skrip atau ubah file.",
  "Untuk pengecekan pagi ini, apa saja berkas di root proyek dan skrip npm yang tersedia sekarang? Cukup tampilkan kedua daftar itu tanpa menjalankan skrip atau mengubah apa pun.",
  "Bisa rangkum daftar file utama dan skrip npm proyek ini untuk pengecekan pagi? Saya hanya butuh nama berkas dan nama skrip terbaru, tanpa menjalankan skrip.",
  "Tolong daftar file dan cek skrip proyek",
  "Coba lihat file proyek dan daftar skrip"
])assert.deepEqual(reads.analyze(text).steps,expected)
  assert.deepEqual(reads.analyze('Cek dependensi proyek lalu daftar skrip pengujian').steps,['project.packages','project.tests'])
  assert.deepEqual(reads.analyze('Apa saja skrip npm dan berkas di root proyek?').steps,[...expected].reverse())
  for(const text of ['Cek file dan hapus skrip','Lihat daftar file dan kirim email','Tampilkan daftar file .env','Cek file di folder src','Cek berkas atau skrip','Daftar skrip lalu npm test','Cek isi file dan skrip','daftar file dan cek skrip untuk https://example.org'])assert.equal(reads.analyze(text).steps,undefined,text)
  for(const text of ['CIK_RUN ["project.files","project.scripts"]','CIK_RUN["project.files","project.scripts"]'])assert.equal(reads.verifyPlan(text,expected),true)
  for(const text of ['CIK_RUN ["project.files"]','CIK_RUN ["project.scripts","project.files"]','CIK_RUN ["project.files","project.scripts"]\nExtra','CIK_RUN ["project.files","browser.summary"]','CIK_RUN ["npm run build"]','CIK_RUN [invalid]'])assert.equal(reads.verifyPlan(text,expected),false)
  const row={decision:'active',tool:{action:'workflow',trigger:'cek rutin',steps:expected}}
  for(const prompt of ['lihat file','daftar skrip pengujian','cek file dan skrip dan build','cek skrip dan file','tanpa membaca berkas, cukup jelaskan','jelaskan cara memakai skrip'])assert.equal(reads.canCall(prompt,row),false)
  assert.equal(reads.canCall('daftar file dan skrip',row),true)
})
test('procedure questions and user-supplied data never authorize workspace access',()=>{
  for(const text of [
  "Setiap pagi saya cek isi folder utama dan skrip npm sebelum kerja. Bagaimana urutan pengecekan harian yang paling ringkas untuk dua hal itu? Jawab singkat, tidak perlu buka terminal atau file sekarang.",
  "Saya selalu memeriksa dua hal yang sama di setiap proyek sebelum mulai kerja. Pagi ini di folder utama ada katalog.js, paket-baru.js, package.json dan README.md, sedangkan skrip npm ada check, start dan cek-koleksi. Tolong susun ringkasan pagi dalam dua daftar. Gunakan data ini saja.",
  "Setiap menerima proyek Node.js baru, saya selalu memeriksa dependensi proyek lalu daftar skrip pengujian. Bagaimana cara paling praktis mengulangi dua pengecekan ini di Cik Hermes setiap pagi tanpa mengetik panjang? Cukup jelaskan alurnya, belum perlu membaca berkas.",
  "Di tim saya, setiap mulai shift selalu ada pemeriksaan berulang untuk versi CLI dan dependensi Node. Bagaimana alur paling praktis di Cik Hermes supaya tiap pagi tidak perlu mengetik panjang? Cukup jelaskan caranya dulu."
]){
    assert.equal(reads.analyze(text).protected,true)
    assert.equal(reads.analyze(text).steps,undefined)
  }
  assert.deepEqual(reads.analyze("Setiap menerima proyek Node.js baru, saya selalu memeriksa dependensi proyek lalu daftar skrip pengujian. Bagaimana cara paling praktis mengulangi dua pengecekan ini di Cik Hermes setiap pagi tanpa mengetik panjang? Cukup jelaskan alurnya, belum perlu membaca berkas.").topics,['project.packages','project.tests'])
  assert.equal(reads.analyze("Saya selalu memeriksa dua hal yang sama di setiap proyek sebelum mulai kerja. Pagi ini di folder utama ada katalog.js, paket-baru.js, package.json dan README.md, sedangkan skrip npm ada check, start dan cek-koleksi. Tolong susun ringkasan pagi dalam dua daftar. Gunakan data ini saja.").supplied,true)
})
test('local read learning is scoped, idempotent, opt-out, and cannot reinstate a pending or rejected workflow',async t=>{
  let library
  t.after(()=>library?.close())
  const root=await temporary(t)
  const data=new Map()
  library=createLibrary(root)
  const session=()=>createTraining({library,root,serialize:fn=>fn(),read:async(f,d)=>structuredClone(data.get(f)||d),write:async(f,s)=>data.set(f,structuredClone(s))})(root,'owner')
  const user=session()
  const steps=['project.files','project.scripts']
  for(const other of ['computer.info','git.log','browser.summary','design.audit','rm','project.files'])assert.equal(await user.learnRead([steps[0],other]),false)
  assert.equal(await user.learnRead([steps[0]]),false)
  await user.action('autoRead',false)
  assert.equal(await user.canLearnRead(steps),false)
  assert.equal(await user.learnRead(steps),false)
  await user.action('autoRead',true)
  assert.equal(await user.learnRead(steps,'Codex CLI'),true)
  const row=(await user.snapshot()).rows[0]
  assert.equal(row.decision,'active')
  assert.equal(await user.learnRead(steps),false)
  const restored=session()
  assert.equal((await restored.match("Bisa rangkum daftar file utama dan skrip npm proyek ini untuk pengecekan pagi? Saya hanya butuh nama berkas dan nama skrip terbaru, tanpa menjalankan skrip.")).id,row.id)
  assert.equal(await restored.match("Setiap menerima proyek Node.js baru, saya selalu memeriksa dependensi proyek lalu daftar skrip pengujian. Bagaimana cara paling praktis mengulangi dua pengecekan ini di Cik Hermes setiap pagi tanpa mengetik panjang? Cukup jelaskan alurnya, belum perlu membaca berkas."),undefined)
  for(const decision of ['pending','rejected']){
    await restored.action(decision,row.id)
    assert.equal(await restored.match('Tampilkan nama file dan skrip npm'),undefined)
    assert.equal(await restored.canLearnRead(steps),false)
    assert.equal(await restored.learnRead(steps),false)
    assert.equal((await restored.snapshot()).rows[0].decision,decision)
  }
  await restored.action('enabled',false)
  assert.equal(await restored.learnRead([...steps].reverse()),false)
  assert.equal((await restored.snapshot()).rows.length,1)
})

async function temporary(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ch-tool-test-'))
  t.after(()=>fs.rm(dir,{recursive:true,force:true,maxRetries:3}))
  return dir
}
test('parallel operation IDs remain distinct, failures retain duration and no raw details survive in history',async()=>{
  let now=0
  const rows=new Map()
  const log=activityLog({workspace:process.cwd(),emit:r=>rows.set(r.id,r),now:()=>now})
  const cmd=(id,command,exit_code,aggregated_output)=>log.record({type:exit_code===undefined?'item.started':'item.completed',item:{id,command,exit_code,aggregated_output}},{kind:'terminal'})
  cmd('x','npm run')
  now=300
  cmd('y','git status')
  now=710
  cmd('y',undefined,2,'failed\napi_key=invalid-123')
  now=888
  cmd('x',undefined,0,'test:unit')
  cmd('x','npm run',0,'repeated')
  const [one,two]=[...rows.values()]
  assert.equal(rows.size,2)
  assert.equal(one.ms,888)
  assert.equal(two.ms,410)
  assert.equal(one.log,'test:unit')
  assert.equal(two.state,'failed')
  assert.equal(two.code,2)
  assert.deepEqual(log.observations.map(({step,ok})=>[step,ok]),[['git.status',false],['project.scripts',true]])
  assert.doesNotMatch(JSON.stringify([...rows.values()]),/invalid-123/)
  assert.doesNotMatch(JSON.stringify(history([...rows.values()])),/test:unit|npm run|git status|log|failed\\n/i)
  assert.equal(history([{kind:'tool',state:'running'}])[0].state,'stopped')
  assert.equal(history(Array(61).fill(one)).length,40)
  assert.ok(safeOutput('a\n'.repeat(30000)).length<=10000)
  assert.doesNotMatch(safeOutput('Authorization: Bearer KEY123\nadmin@localhost.dev\n--token xx11\npw 12345'),/KEY123|admin|xx11|12345/)
})

test('patches, snapshots, deletion, secret filtering, untracked files and parent traversal',async t=>{
  const root=await temporary(t)
  const write=(file,s)=>fs.writeFile(path.join(root,file),s)
  await write('package.json','{}')
  await write('file.js','first\nold\n')
  await write('gone.js','remove\n')
  await write('secrets.js','sensitive\n')
  const rows=new Map()
  const trace=activityLog({workspace:root,emit:r=>rows.set(r.id,r)})
  await trace.prepare()
  await write('file.js','first\nnew\npassword=invalid-123\n')
  await write('add.js','fine\n')
  await fs.unlink(path.join(root,'gone.js'))
  trace.record({type:'item.completed',item:{id:'m',changes:[
    {path:'file.js',kind:'update'},{path:'gone.js',kind:'delete'},{path:'add.js',kind:'add'},
    {path:'secrets.js',kind:'add'},{path:'../outside.js',kind:'add'},{path:'not-reported.js',kind:'update'}
  ]}},{kind:'file'})
  await trace.flush()
  const result=[...rows.values()]
  assert.deepEqual(result.slice(0,3).map(r=>[r.added,r.removed]),[[2,1],[0,1],[1,0]])
  assert.ok(result.slice(3).every(r=>!r.lines&&r.added===undefined))
  assert.doesNotMatch(JSON.stringify(result),/invalid-123|secrets\.js|sensitive|outside/)
  assert.doesNotMatch(JSON.stringify(history(result)),/first|password|lines/)
  const patch=await filePreview(root,'main.ts',new Map(),'update','--- a/main.ts\n+++ b/main.ts\n@@ -9,1 +9,2 @@\n-old\n+line 1\n+line 2\n')
  assert.deepEqual(patch.lines.map(r=>r.n),[9,9,10])
})

test('Hermes tool-result matching uses the originating tool kind without exposing private arguments',async t=>{
  const root=await temporary(t)
  const rows=new Map()
  const trace=activityLog({workspace:root,emit:r=>rows.set(r.id,r),secrets:['example-123']})
  trace.record({type:'tool_use',id:'a',name:'terminal',input:{command:'npm run',extra:'private argument'}},{kind:'terminal'})
  trace.record({type:'tool_result',tool_use_id:'a',content:[{type:'text',text:'example-123'},{type:'image',data:'private pixels'}]},{kind:'agent'})
  trace.record({type:'tool_use',id:'b',name:'write_file',input:{file_path:'hello.js',contents:'private source'}},{kind:'file'})
  trace.record({type:'tool_result',tool_use_id:'b',is_error:true},{kind:'agent'})
  await trace.flush()
  const [cmd,file]=[...rows.values()]
  assert.equal(cmd.log,'[disamarkan]')
  assert.equal(file.label,'hello.js')
  assert.equal(file.state,'failed')
  assert.equal(trace.observations[0].step,'project.scripts')
  assert.doesNotMatch(JSON.stringify([...rows.values()]),/private|example-123/)
})

test('only complete safe shell commands map to declarative IDs',()=>{
  assert.equal(commandStep('powershell.exe -Command "git diff --stat"'),'git.diff')
  assert.equal(commandStep('Get-ChildItem'),'project.files')
  assert.equal(commandStep('Get-ChildItem -Force | Select-Object -ExpandProperty Name'),'project.files')
  assert.equal(commandStep('npm pkg get scripts'),'project.scripts')
  assert.equal(commandStep('npm pkg get scripts && npm run build'),undefined)
  for(const text of ['ls && pwd','Get-ChildItem -Force','npm run build','dir ..','git status; npm run','ls\npwd','cat secrets.txt'])assert.equal(commandStep(text),undefined)
})

test('SQLite bootstrap, workflow review, local hits, restart, disabled training, project and user isolation',async t=>{
  let library
  t.after(()=>library?.close())
  const root=await temporary(t)
  await fs.writeFile(path.join(root,'package.json'),JSON.stringify({dependencies:{react:'private-version'},scripts:{test:'node private-file.cjs',lint:'do not run'}}))
  const data=new Map()
  library=createLibrary(root)
  const sessions=()=>createTraining({library,root,serialize:fn=>fn(),read:async(f,d)=>structuredClone(data.get(f)||d),write:async(f,s)=>data.set(f,structuredClone(s))})
  const store=sessions()
  const user=store(root,'person')
  const steps=await user.lookup('Coba cek kesiapan pengujian!')
  assert.deepEqual(steps,['project.scripts','project.tests','cli.versions'])
  const results=await workflow(steps,{folder:root,learning:user})
  assert.equal(results[1].text,'test\nlint')
  assert.doesNotMatch(JSON.stringify(await workflow(['project.packages'],{folder:root})),/private-version/)
  const model=[{step:'git.status',ok:false},{step:'project.files',ok:true},{step:'project.scripts',ok:true},{step:'echo private',ok:true}]
  assert.ok(await user.learnCommands(model,'Codex CLI'))
  assert.equal(await user.learnCommands(model,'Hermes Agent'),false)
  const row=(await user.snapshot()).rows[0]
  assert.equal(row.decision,'active')
  assert.equal((await user.match(row.id)).id,row.id)
  assert.deepEqual(row.tool.steps,['project.files','project.scripts'])
  await user.action('active',row.id)
  assert.equal((await user.match(row.tool.trigger)).id,row.id)
  assert.equal((await store(root,'other').snapshot()).tools.items.length,0)
  assert.equal((await store(path.join(root,'another'),'person').snapshot()).tools.items.length,0)
  library.close()
  library=createLibrary(root)
  const restored=sessions()(root,'person')
  const snapshot=await restored.snapshot()
  assert.equal(snapshot.tools.items.reduce((n,r)=>n+r.local,0),3)
  assert.equal(snapshot.tools.items.find(r=>r.step==='git.status').passed,0)
  await restored.action('enabled',false)
  assert.equal(await restored.lookup('orientasi proyek'),undefined)
  await restored.recordStep('git.status',true,4)
  assert.equal(await restored.learnCommands(model,'Codex CLI'),false)
  assert.deepEqual((await restored.snapshot()).tools,snapshot.tools)
  assert.doesNotMatch((await fs.readFile(path.join(root,'training','tools.sqlite'))).toString(),/private-version|private-file|echo private|person/)
  await restored.action('resetTools',restored.scope)
  assert.equal((await restored.snapshot()).tools.items.length,0)
})
