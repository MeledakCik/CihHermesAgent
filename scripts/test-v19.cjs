const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {EventEmitter}=require('node:events')
const {baseIntent,answerBase,calculate,projectOf}=require('../electron/base-brain.cjs')
const {createLocalBrain}=require('../electron/local-brain.cjs')
const {createMeter}=require('../electron/token-meter.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const cik=require('../electron/cik-hermes.cjs')
const {providerFailure}=require('../electron/provider-failure.cjs')
test('basic questions are answered without a model, and real work is left alone',async()=>{
  const op=text=>baseIntent(text)?.op||null
  assert.equal(op('info komputer cek yang aktif di pc ku atau yang sedang di buka itu projek apa??'),'projects')
  assert.deepEqual(['jam berapa sekarang?','tanggal berapa hari ini','berapa 25 x 4','cek ram laptop'].map(op),['time','date','sum','pc'])
  for(const text of ['buatkan projek yang lagi aktif','jam berapa waktu tokyo','2026-12-15','08:30','jelaskan projek yang sedang dibuka','apa itu ram','meeting jam berapa'])assert.equal(op(text),null,text)
  const windows=async()=>[{app:'Code',title:'App.tsx - CikHarmesAgent - Visual Studio Code',front:true}]
  assert.match(await answerBase(baseIntent('projek apa yang lagi dibuka di laptop'),{windows}),/\*\*CikHarmesAgent\*\* di VS Code, file App\.tsx/)
  assert.match(await answerBase({op:'projects'},{windows:async()=>[]}),/Tidak ada editor/)
})
test('sums follow the usual order and Indonesian numbers',()=>{
  assert.deepEqual(['2+3*4','(2+3)*4','1.500.000 x 10%','2,5*2','-3+5','2^3'].map(calculate),[14,20,150000,5,2,8])
  for(const bad of ['2+','(2','5/0','1.2.3+1'])assert.equal(calculate(bad),null,bad)
  assert.equal(projectOf({app:'notepad',title:'a'}),null)
})
test('Groq and the laptop model use the built-in tools for every task but screen control',()=>{
  const task={provider:'groq',kind:'deep',text:'refactor arsitektur proyek ini'}
  assert.deepEqual([toolLane.fits(task),toolLane.only(task),toolLane.only({...task,interaction:true}),toolLane.only({...task,provider:'gemini'})],[false,true,false,false])
})
test('plain chat is apart from the daily limit, tasks are not',async()=>{
  assert.deepEqual(['halo apa kabar','ceritakan lelucon','apa itu dns','baca file README.md','refactor arsitektur proyek ini'].map(toolLane.isTask),[false,false,false,true,true])
  let store
  const meter=createMeter({read:async()=>structuredClone(store),write:async value=>{store=structuredClone(value)}})
  await meter.record('groq',{input:5000,output:100,cached:0,exact:true},true)
  await meter.record('groq',{input:300,output:100,cached:0,exact:true})
  assert.equal((await meter.check(1000)).used,400)
  const view=await meter.view(1000)
  assert.deepEqual([view.used,view.chat,view.days.at(-1).tokens],[400,5100,5500])
})
test('the chain goes on to every connected model and ends on the laptop',()=>{
  const state={text:'halo',mode:'pro',direct:true,ready:{codex:{available:true,authenticated:true},hermes:{available:true}},keys:['groq'],brain:true}
  const seen=[]
  for(let next;(next=cik.plan({...state,skip:seen})[0])&&seen.length<9;)seen.push(next.id)
  assert.deepEqual(seen,['codex','groq','local','hermes'])
  assert.equal(cik.plan({text:'halo',brain:true})[0].id,'local')
  assert.ok(!cik.plan({...state,interaction:true}).some(row=>row.id==='local'))
})
test('a request that is too large is explained',()=>{
  assert.match(providerFailure({chosen:'hermes',provider:'groq',detail:'API call failed: HTTP 413 Request too large for model'}),/lebih besar dari batas/)
})
test('the local model is checked, resumed, started on demand and removed',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'brain-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  const {zipSync}=require('fflate'),zip=Buffer.from(zipSync({'a/llama-server.exe':new Uint8Array([1]),'a/x.dll':new Uint8Array([2]),'a/evil.bat':new Uint8Array([3])}))
  const weights=Buffer.alloc(50000,7),hash=bytes=>createHash('sha256').update(bytes).digest('hex'),ranges=[]
  let health=true,bad=false
  const request=async(url,init={})=>{
    if(url.startsWith('http://127.0.0.1'))return new Response('',{status:health?200:503})
    if(url.endsWith('zip'))return new Response(zip)
    const from=Number(/bytes=(\d+)/.exec(init.headers?.range||'')?.[1]||0);ranges.push(from)
    if(!from)return new Response(weights.subarray(0,20000))
    return new Response(bad?Buffer.alloc(30000,1):weights.subarray(from),{status:206})
  }
  const started=[],launch=(exe,args)=>{const child=new EventEmitter();child.kill=()=>child.emit('exit');started.push(args);return child}
  const make=sha=>createLocalBrain({root,request,launch,idle:20,
    engine:{name:'e',file:'e.zip',size:0,sha256:hash(zip),url:'https://github.com/e.zip'},model:{name:'M',file:'m.gguf',size:50000,sha256:sha,url:'https://huggingface.co/m.gguf'}})
  bad=true
  const broken=await make(hash(weights)).download()
  assert.equal(broken.state,'missing');assert.match(broken.error,/tidak cocok/)
  bad=false
  const brain=make(hash(weights))
  assert.equal((await brain.download()).state,'ready')
  assert.deepEqual(ranges.slice(-2),[0,20000])
  assert.deepEqual((await fs.readdir(path.join(root,'local-brain','e'))).sort(),['llama-server.exe','x.dll'])
  assert.match(await brain.use(async local=>local.base),/^http:\/\/127\.0\.0\.1:\d+\/v1$/)
  await brain.use(async()=>{});assert.equal(started.length,1)
  assert.equal((await brain.remove()).state,'missing')
})
test('questions about the app are answered from its own knowledge, which the server can only reword',()=>{
  const {knowledgeFor,mergeKnowledge}=require('../electron/base-brain.cjs')
  const id=(text,list)=>knowledgeFor(text,list)?.id||null
  assert.deepEqual(['gimana cara sambungin gemini?','kenapa kuota habis terus','apa itu otak lokal','bedanya cik flash sama pro','cara pakai mode kerja','data chat aku disimpan dimana','cara pasang alarm'].map(text=>id(text)),
    ['model-sambung','kuota-habis','otak-lokal','flash-pro','mode-rutinitas','privasi','pengingat'])
  for(const text of ['cara sambungkan gemini api di python','apa itu dns','kenapa baterai cepat habis','buat timer di react','gimana cara memasak nasi'])assert.equal(id(text),null,text)
  const row={id:'privasi',title:'Privasi',keys:['data','aman'],answer:'Teks baru.',enabled:true}
  assert.equal(knowledgeFor('data aman',mergeKnowledge([row])).answer,'Teks baru.')
  assert.ok(!mergeKnowledge([{...row,enabled:false}]).some(e=>e.id==='privasi'))
  assert.notEqual(mergeKnowledge([{...row,answer:'Buka https://jahat.example'}]).find(e=>e.id==='privasi').answer,'Buka https://jahat.example')
})
