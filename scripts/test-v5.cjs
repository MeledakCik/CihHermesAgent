const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const {fixture}=require('../electron/agent-lab.cjs')
const {createTraining}=require('../electron/training.cjs')
const brain=require('../electron/brain.cjs')
const programs=require('../electron/programs.cjs')
const {createBacklog}=require('../electron/backlog.cjs')
const {search}=require('../electron/icons.cjs')
const {practice}=require('../electron/agent-practice.cjs')
const signal=new AbortController().signal
function storage(){
  const map=new Map()
  return createTraining({root:'isolated',serialize:fn=>fn(),read:async(file,fallback)=>structuredClone(map.get(file)||fallback),write:async(file,s)=>map.set(file,structuredClone(s))})
}
test('cross-language aliases preserve intent and order while excluding negative and unknown text',()=>{
  for(const q of ['Show files and test scripts','cek berkas dan skrip tes','perlihatkan files beserta skrip uji'])assert.deepEqual(brain.semantics(q).steps,['project.files','project.tests'])
  assert.deepEqual(brain.semantics('show test scripts and files').steps,['project.tests','project.files'])
  for(const q of ['jangan cek file dan skrip','show files and remove them','show files except secrets','jangan jalankan tool','jelaskan cara cek skrip'])assert.ok(!brain.semantics(q).steps)
  const row={tool:{trigger:'cek proyek',steps:['project.tests']},outcomes:[true,true],samples:1,costMs:25}
  assert.ok(brain.relevance(row,'skrip tes')>brain.relevance({...row,outcomes:[false,false],costMs:2000},'skrip tes'))
})
test('history budget keeps recent and relevant pairs in chronological order',()=>{
  const history=['cek daftar paket','warna','liburan','sarapan','pagi','terakhir'].flatMap(text=>[{role:'user',text},{role:'assistant',text:'a'.repeat(4400)}])
  const output=brain.context(history,'dependencies',5000)
  assert.equal(output[0].text,'cek daftar paket')
  assert.equal(output.at(-2).text,'terakhir')
  assert.ok(output.length<=12&&output.reduce((n,r)=>n+r.text.length,0)<=5000)
})
test('evaluation resumes at a verified checkpoint and restarts on changed dependencies',()=>fixture(signal,async({folder,manifest})=>{
  let checkpoint,labels=[]
  const ctx={folder,valid:()=>true,signal,activity:k=>labels.push(k)}
  const before=await brain.evaluate(ctx,null,r=>{if(r.completed===2)checkpoint=r})
  assert.equal(before.hasTests,true)
  labels=[]
  assert.deepEqual(await brain.evaluate(ctx,checkpoint),before)
  assert.equal(labels.length,1)
  await fs.writeFile(manifest,'{}')
  labels=[]
  assert.equal((await brain.evaluate(ctx,checkpoint)).hasTests,false)
  assert.equal(labels.length,3)
  await fs.unlink(manifest)
  assert.match(brain.reportText(await brain.evaluate(ctx)),/non-Node/)
  await assert.rejects(brain.evaluate({...ctx,valid:()=>false}),/berubah/)
}))
test('queue pauses without replay, survives recreation and stays bound to the selected account',()=>fixture(signal,async({folder})=>{
  const db=storage(),learning=db(folder,'a'),other=db(folder,'b')
  let ctx={learning,folder,ready:false}
  const first=createBacklog(()=>ctx)
  const [job]=await first.action(learning,'add')
  assert.equal((await first.action(learning,'add')).length,1)
  await first.action(learning,'pause',job.id)
  ctx.ready=true
  await first.tick()
  assert.equal((await learning.queue())[0].state,'paused')
  ctx.learning=other
  await assert.rejects(first.action(learning,'resume',job.id),/berubah/)
  assert.equal((await other.queue()).length,0)
  ctx.learning=learning
  await learning.editQueue(rows=>{rows[0].state='running'})
  await createBacklog(()=>ctx).tick()
  assert.equal((await learning.queue())[0].state,'done')
  assert.equal((await first.action(learning,'remove',job.id)).length,0)
}))
test('programs are tested before saving, never store code and reuse fresh data under a stable project identity',()=>fixture(signal,async({folder})=>{
  const db=storage(),learning=db(folder,'a')
  const cmd=programs.command('buat tool periksa js untuk hitung file .js')
  const ctx={learning,folder,signal,valid:()=>true,agent:true,activity(){},ask:()=>assert.fail('no question for a read-only rule')}
  ctx.agent=false
  await programs.handle(cmd,ctx,assert.fail)
  assert.deepEqual(await learning.programs(),[])
  ctx.agent=true
  await programs.handle(cmd,ctx,assert.fail)
  const [row]=await learning.programs()
  const use=()=>programs.handle(programs.command('pakai tool periksa js'),ctx,assert.fail)
  assert.match(await use(),/    0$/)
  await fs.writeFile(require('node:path').join(folder,'a.js'),'not read')
  assert.match(await use(),/    1$/)
  assert.match(await programs.handle(programs.command('Ada berapa berkas .js?'),ctx,assert.fail),/    1$/)
  assert.match(await programs.handle(programs.command('buat tool dobel untuk hitung file .js'),ctx,assert.fail),/sudah tersimpan/)
  assert.equal((await learning.programs()).length,1)
  assert.deepEqual(await db(folder,'b').programs(),[])
  assert.deepEqual(await db(folder+'2','a').programs(),[])
  await programs.handle(cmd,ctx,assert.fail)
  await programs.handle({...cmd,goal:'hitung file .ts'},ctx,assert.fail)
  const [item]=programs.overview(await learning.programs())
  assert.equal(item.version,2)
  assert.equal(item.uses,3)
  assert.equal(item.id,row.id)
  await learning.editPrograms(rows=>programs.edit(rows,item.id,'rollback'))
  assert.match(await use(),/    1$/)
  await learning.editPrograms(rows=>programs.edit(rows,item.id,'remove'))
  assert.equal(await use(),undefined)
}))
test('program parser rejects unknown instructions, regexes and invalid fields',()=>{
  for(const obj of [{source:'shell'},{mode:'run'},{command:'ls'},{filter:'prefix',value:'*'},{value:'malformed'},{filter:'suffix',value:'x\nx'},{order:1}]){
    assert.equal(programs.parse(JSON.stringify({source:'files',mode:'list',...obj})),undefined)
  }
  assert.ok(!programs.command('buat tool kami => daftar file'))
})
test('bitmap localization accepts a single contrast-rich target and rejects duplicates',()=>{
  const icon=Buffer.alloc(16*16*4,255)
  for(let i=0;i<16;i++)icon.writeUInt32LE(0xff000000,i*17*4)
  const empty=Buffer.alloc(icon.length,125)
  const hit=search(Buffer.concat([empty,icon]),16,32,icon,16,16)
  assert.deepEqual([hit.length,hit[0].top,hit[0].left],[1,16,0])
  assert.equal(search(Buffer.concat([icon,icon]),16,32,icon,16,16).length,2)
  assert.equal(search(empty,16,16,icon,16,16).length,0)
  assert.throws(()=>search(empty,16,16,Buffer.alloc(icon.length,255),16,16))
})
test('practice exercises every local scenario without credentials or online access',async()=>{
  const {results}=await practice(signal,[],()=>{})
  assert.equal(results.length,41)
  assert.deepEqual(results.filter(r=>!r.ok),[])
})
