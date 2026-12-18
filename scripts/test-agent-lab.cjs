const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {randomUUID}=require('node:crypto')
const lab=require('../electron/agent-lab.cjs')
const {createTraining}=require('../electron/training.cjs')
const {workflow}=require('../electron/workspace-tools.cjs')
const {nativeIntent,runNative}=require('../electron/native-control.cjs')
const {webIntent,runWeb}=require('../electron/web-task.cjs')
const {analyze}=require('../electron/work-intent.cjs')
const steps=['project.files','project.scripts']
const prompt='Cek rutin'
function fixture(validateBuild){
  const saved=new Map()
  let queue=Promise.resolve()
  const root=path.join(os.tmpdir(),randomUUID())
  const open=()=>createTraining({root,validateBuild,
    serialize:fn=>{const turn=queue.then(fn);queue=turn.catch(()=>{});return turn},
    read:async(file,d)=>structuredClone(saved.get(file)||d),
    write:async(file,s)=>saved.set(file,structuredClone(s))})
  return {open,saved,user:open()('test-project','user')}
}
test('builder exercises real read primitives in a clean fixture and rejects wrong outputs and non-reads',async()=>{
  assert.ok(await lab.testBuild([...steps,'project.packages','project.structure','project.tests']))
  let pathUsed
  assert.equal(await lab.testBuild(steps,null,async(ids,ctx)=>{
    pathUsed=ctx.folder
    assert.equal(path.dirname(pathUsed),os.tmpdir())
    assert.deepEqual(Object.keys(ctx),['folder','signal'])
    return (await workflow(ids,ctx)).reverse()
  }),false)
  await assert.rejects(fs.stat(pathUsed),{code:'ENOENT'})
  for(const invalid of [[],['git.status','git.diff'],['project.files','browser.summary'],['project.files','computer.info'],['project.files','shell'],['project.files','project.files']]){
    assert.equal(await lab.testBuild(invalid,null,()=>assert.fail()),false)
  }
  assert.deepEqual(analyze('Ringkas proyek Node.js ini').steps,['project.files','project.packages','project.scripts'])
  assert.equal(analyze('Ringkas proyek Node.js ini lalu kirim ke email').steps,undefined)
})
test('failed checks and changed scopes cannot activate or save tools',async()=>{
  const {user}=fixture(async()=>false)
  assert.equal(await user.learnRead(steps),false)
  assert.equal(await user.testProposal({action:'workflow',trigger:'ringkas',steps},'Codex CLI'),false)
  assert.deepEqual((await user.snapshot()).builds,{passed:0,failed:2})
  assert.deepEqual((await user.snapshot()).rows,[])
  const isolated=fixture().user
  assert.equal(await isolated.learnRead(steps,'Codex CLI',{valid:()=>false}),false)
  assert.equal(await isolated.testProposal({action:'workflow',trigger:'cek paket',steps},'Codex CLI'),'active')
  const [row]=(await isolated.snapshot()).rows
  assert.equal(row.checked,true)
  assert.equal(row.decision,'active')
  assert.equal((await isolated.match(row.id)).id,row.id)
  assert.equal(await isolated.learnRead(steps),false)
})
test('concurrent builds deduplicate, recall survives re-open but is private to the owner and folder',async()=>{
  const {user,open,saved}=fixture()
  const built=await Promise.all([user.learnRead(steps),user.learnRead(steps)])
  assert.equal(built.filter(Boolean).length,1)
  const results=[{id:'project.files',text:'src/\nsecret.txt\npackage.json\ntsconfig.json\npersonal-site.example'},{id:'project.scripts',text:'private-command'}]
  await user.rememberRead(results)
  assert.equal((await user.memory()).frequent,null)
  await user.rememberRead(results)
  const again=open()('test-project','user')
  const m=await again.memory()
  assert.deepEqual(m.traits,['src','Node.js','TypeScript'])
  assert.equal(m.frequent.count,2)
  assert.equal((await again.match(m.last.id)).checked,true)
  assert.equal((await open()('another','user').memory()).last,null)
  assert.equal((await open()('test-project','other').memory()).last,null)
  assert.doesNotMatch(JSON.stringify([...saved.values()]),/secret.txt|private-command|personal-site/)
  await again.action('useMemory',false)
  await again.rememberRead(results)
  assert.equal((await again.memory()).last,null)
  await again.action('useMemory',true)
  assert.equal((await again.memory()).last.count,2)
  await again.action('rejected',m.last.id)
  assert.equal((await again.memory()).frequent,null)
  await again.action('forgetMemory',again.scope)
  assert.deepEqual((await again.memory()).traits,[])
  assert.equal((await again.snapshot()).rows.length,1)
})
test('campus memory accepts explicit domain only and never implicitly opens a window',async()=>{
  const {user}=fixture()
  for(const site of ['https://bad.example/login','https://user:pwd@example.org','localhost','192.168.1.1','sekolah.example/path?token=abc','a.local'])assert.equal(await user.setSite(site),false)
  const q=lab.recall('Ingat situs tugas https://kelas.example/')
  assert.equal(await user.setSite(q.site),true)
  assert.equal((await user.memory()).site,'kelas.example')
  assert.equal(webIntent('cek tugas di '+q.site+' di Chrome').allowOpen,false)
  assert.equal(lab.recall('Cek tugas kuliah').kind,'tasks')
  assert.equal(lab.recall('Tolong '+prompt).kind,'frequent')
  assert.equal(lab.recall('cek rutin lalu kirim email'),undefined)
  await user.setSite('')
  assert.equal((await user.memory()).site,'')
})
test('the failed read alone retries, records recovery, supports long manifests, and adapts once',async()=>{
  const {user}=fixture()
  await lab.fixture(null,async({folder,manifest})=>{
    await fs.writeFile(manifest,'{')
    const names=[],waits=[]
    const run=()=>workflow(steps,{folder,smart:true,learning:user,activity:name=>names.push(name),wait:async ms=>{
      waits.push(ms)
      if(waits.length===1||waits.length===3)await fs.writeFile(manifest,'\ufeff'+JSON.stringify({description:'a'.repeat(75000),scripts:{start:'exit 10'}}))
    }})
    assert.equal((await run())[1].text,'start')
    assert.equal(names.filter(n=>n==='Daftar file').length,1)
    await fs.writeFile(manifest,'{')
    assert.equal((await run())[1].text,'start')
    assert.deepEqual(waits,[220,250,600])
    assert.equal((await user.memory()).recovered,2)
    assert.equal((await user.memory()).lastFix,'Skrip proyek')
    assert.equal((await user.snapshot()).rows.length,0)
  })
})
test('denied, cancelled, untrusted, write-like and stale operations never replay',async()=>{
  for(const [id,code,smart] of [['project.files','EACCES',true],['project.scripts','EBUSY',false],['browser.summary','EBUSY',true],['windowsClick','ENOENT',true],['chromeType','EBUSY',true]]){
    let count=0
    await assert.rejects(lab.recover(id,()=>{count++;throw Object.assign(Error('failed'),{code})},{smart}),/failed/)
    assert.equal(count,1)
  }
  for(const stop of ['abort','switch']){
    let count=0,valid=true
    const controller=new AbortController()
    await assert.rejects(lab.recover('project.files',()=>{count++;throw Object.assign(Error('temporary'),{code:'EBUSY'})},
      {signal:controller.signal,smart:true,valid:()=>valid,wait:async()=>{if(stop==='abort')controller.abort();else valid=false}}))
    assert.equal(count,1)
  }
})
test('Chrome retries only a named missing page, never a private, changed or ambiguous tab',async()=>{
  const task=webIntent('cek tugas di kelas.example di Chrome')
  for(const state of ['private','changed','ambiguous','missing']){
    let count=0
    const run=()=>runWeb(task,{activity(){},smart:true,signal:new AbortController().signal,open:()=>assert.fail(),
      inspect:async()=>++count===1?{state}:{state:'read',host:'kelas.example',lines:['Tugas kelompok Jumat']}})
    if(state==='missing')assert.match(await run(),/kelompok/)
    else await assert.rejects(run())
    assert.equal(count,state==='missing'?2:1)
  }
})
test('highlighting an ambiguous or protected target does not type, click or pass coordinates to chat',{skip:process.platform!=='win32'},async()=>{
  assert.ok(nativeIntent('Sorot kolom Password di Chrome').error)
  const intent=nativeIntent('Tunjukkan tombol Detail di Chrome #12')
  assert.equal(intent.highlight,'click')
  const ops=[]
  const result=await runNative(intent,{signal:new AbortController().signal,activity(){},update:o=>ops.push(o),point:()=>assert.fail(),outcome:async()=>{},
    connect:()=>({close(){},inspect:async()=>({handle:12,items:[{label:'Detail',kind:'click',unique:false,point:{x:789,y:999}}]}),apply:()=>assert.fail()})})
  assert.match(result,/lebih dari satu/)
  assert.doesNotMatch(JSON.stringify(ops),/789|999/)
})
test('practice uses synthetic data, remembers outcomes only and prioritizes the failure',async()=>{
  const {user,saved}=fixture()
  const signal=new AbortController().signal
  assert.match(await user.practiceAgent(signal,()=>{}),/41\/41 lulus/)
  const snapshot=await user.snapshot()
  assert.equal(snapshot.agentLab.passed,41)
  assert.match(await user.practiceAgent(signal,()=>{}),/24\/24 lulus \(putaran 2\)/)
  assert.equal(snapshot.memory.attempts,0)
  assert.deepEqual(snapshot.rows,[])
  assert.doesNotMatch(JSON.stringify([...saved.values()]),/sample-module|sentinel|package\.json/)
  const run=await require('../electron/agent-practice.cjs').practice(signal,[{id:'heal',ok:false}],()=>{})
  assert.equal(run.results[0].id,'heal')
})
