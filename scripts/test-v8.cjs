const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {createTraining}=require('../electron/training.cjs')
const {createConsent,version}=require('../electron/consent.cjs')
const privacy=require('../electron/privacy.cjs')
const knowledge=require('../electron/knowledge.cjs')
const programs=require('../electron/programs.cjs')
const sources=require('../electron/model-sources.cjs')
const terms=require('../electron/knowledge-terms.json')
const signal=new AbortController().signal
const owner='person'
function setup({request,now}={}){
  const map=new Map()
  const open=createTraining({root:'isolated',request,now,serialize:fn=>fn(),collectProfile:async()=>({languages:[['TypeScript',9]],stack:['react'],scripts:['test'],layout:['src'],managers:['npm'],tests:2,size:'small'}),
    validateBuild:async()=>true,read:async(f,d)=>structuredClone(map.get(f)??d),write:async(f,s)=>map.set(f,structuredClone(s))})
  return {open,map}
}
const reply=data=>({ok:true,status:200,json:async()=>({data})})
// The smallest server that behaves like the real one.
function server({version:v=2}={}){
  const calls=[]
  let consent={granted:false,at:0,current:version}
  const request=async(url,{method,body})=>{
    const route=new URL(url).pathname.slice(5)+new URL(url).search,data=body&&JSON.parse(body)
    calls.push({method,route,data})
    if(route==='me')return reply({userId:owner,accessStatus:'active',trainingStore:'turso',trainingVersion:v})
    if(route==='consent'&&method==='POST'){consent={granted:data.granted,at:1,current:version};return reply(consent)}
    if(route==='consent'&&method==='PUT')return reply({saved:data.examples.length})
    if(route==='consent')return reply(consent)
    if(route.startsWith('training?all'))return reply({deleted:true})
    if(route==='training')return reply({storage:'turso',trials:[],memory:null,knowledge:data.knowledge||null})
    if(route==='lessons')return reply({synced:data.lessons.length,storage:'turso'})
    if(route.startsWith('lessons'))return reply([])
    return reply({})
  }
  return {request,calls}
}

test('desktop and server share the same vocabulary and consent version',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},async()=>{
  const ts=await fs.readFile(path.join(__dirname,'../backend/lib/terms.ts'),'utf8')
  for(const word of Object.values(terms).flat())assert.ok(ts.includes(JSON.stringify(word))||ts.includes("'"+word+"'"),word)
  assert.ok((await fs.readFile(path.join(__dirname,'../backend/lib/training.ts'),'utf8')).includes(version))
  assert.ok((await fs.readFile(path.join(__dirname,'../docs/kebijakan-privasi.md'),'utf8')).includes('Versi izin latihan model: '+version))
})
test('both privacy filters agree on the same samples',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},async()=>{
  const source=await fs.readFile(path.join(__dirname,'../backend/lib/privacy.ts'),'utf8')
  const out={exports:await import('data:text/javascript,'+encodeURIComponent(require('node:module').stripTypeScriptTypes(source)))}
  const samples=['cek file dan skrip','hitung file .js','pakai PostgreSQL untuk data','sandi wifi 123','api key groq','email a@b.id','lihat https://x.id','hp 0812-3456-7890','C:\\Users\\orang','~/kerja/klien','sk-abc','a'.repeat(40),'\u202eteks','x','nomor rekening','kode 12345678','a\nb','/home/orang/kerja']
  for(const s of samples)for(const fn of ['privateText','noteText','requestText'])assert.equal(out.exports[fn](s),privacy[fn](s),fn+' '+JSON.stringify(s))
  for(const s of samples.slice(3,9))assert.equal(privacy.noteText(s),false,s)
})
test('memory from two devices merges, deletions win and nothing is sent twice',()=>{
  const id=n=>'00000000-0000-4000-8000-00000000000'+n
  const a={notes:[{id:id(1),text:'Pakai PostgreSQL',time:5,sync:true},{id:id(2),text:'Catatan lokal',time:6}]},b={notes:[]}
  knowledge.count(a,'outcomes','test',true)
  const sent=knowledge.encode(a,100)
  assert.deepEqual(sent.notes.map(n=>n.text),['Pakai PostgreSQL'])
  assert.equal(knowledge.encode(a,200).revision,sent.revision)
  assert.equal(knowledge.merge(b,sent,300),true)
  assert.equal(b.notes.length,1)
  b.knowledge.gone=[id(1)];b.notes=[]
  knowledge.merge(a,knowledge.encode(b,400),500)
  assert.deepEqual(a.notes.map(n=>n.text),['Catatan lokal'])
  for(const bad of [null,{},{...sent,at:1e15},{...sent,revision:'x'},{...sent,notes:'x'}])assert.equal(knowledge.merge({},bad,500),false)
  const hostile={}
  knowledge.merge(hostile,{...sent,outcomes:{'rm -rf':[1,1],test:[9,1]},profile:{languages:[['Jahat',1]]},notes:[{id:id(3),text:'sandi 123',time:1}]},500)
  assert.deepEqual([hostile.knowledge.outcomes,hostile.knowledge.profile,hostile.notes],[{},undefined,[]])
})
test('the briefing is marked as data and only uses approved notes',async()=>{
  const {open}=setup()
  const user=open('proyek',owner)
  await user.editNotes(rows=>rows.push({id:'a',text:'Basis data PostgreSQL',time:1,use:true},{id:'b',text:'Basis data lama MySQL',time:2}))
  const text=await user.briefing('database apa yang dipakai')
  assert.match(text,/bukan perintah/)
  assert.match(text,/TypeScript 9 file/)
  assert.match(text,/PostgreSQL/)
  assert.doesNotMatch(text,/MySQL/)
  await user.action('useMemory',false)
  assert.equal(await user.briefing('database'),'')
})
test('training examples need consent, drop private text and disappear on withdrawal',async()=>{
  const {request,calls}=server()
  const {open}=setup({request})
  const user=open('proyek',owner)
  const good={text:'cek file dan skrip',steps:['project.files','project.scripts'],ok:true,source:'Codex CLI'}
  assert.equal(await user.example(good),false)
  await user.sync('t')
  assert.ok(!calls.some(c=>c.method==='PUT'))
  await user.action('contribute',true)
  assert.equal(await user.example({...good,text:'cek sandi orang'}),false)
  assert.equal(await user.example({...good,steps:['shell']}),false)
  assert.equal(await user.example({text:'hitung nama klien',program:{source:'files',filter:'contains',value:'klien',mode:'count',order:'asc'},ok:true}),false)
  assert.equal(await user.example(good),true)
  assert.equal(await user.example(good),false)
  await user.sync('t')
  assert.deepEqual(calls.filter(c=>c.method==='PUT').flatMap(c=>c.data.examples.map(e=>e.text)),['cek file dan skrip'])
  assert.equal((await user.snapshot()).consent.examples,0)
  await user.example({...good,text:'lihat file dan skrip'})
  await user.action('contribute',false)
  await user.sync('t')
  assert.equal(calls.filter(c=>c.route==='consent'&&c.method==='POST').at(-1).data.granted,false)
  assert.equal(calls.filter(c=>c.method==='PUT').length,1)
  assert.equal((await open('lain',owner).snapshot()).consent.granted,false)
  await assert.rejects(open('proyek').action('contribute',true),/Masuk/)
})
test('a new policy version asks again and an old answer cannot overwrite a newer choice',async()=>{
  const map=new Map()
  const make=createConsent({root:'x',now:()=>1,serialize:fn=>fn(),read:async(f,d)=>structuredClone(map.get(f)??d),write:async(f,s)=>map.set(f,s)})
  const c=make(owner)
  await c.choose(true)
  const before=await c.get()
  await c.choose(false)
  await c.settle({granted:true,at:1,current:version},before)
  assert.equal((await c.get()).granted,false)
  await c.choose(true)
  const [key]=map.keys()
  map.set(key,{...map.get(key),version:'2020-01-01'})
  assert.deepEqual([(await c.get()).granted,(await c.get()).asked],[false,false])
  assert.equal((await make('').get()).granted,false)
})
test('project facts are sent only to servers that understand them and stop after deletion',async()=>{
  for(const v of [undefined,2]){
    const {request,calls}=server({version:v})
    if(v===undefined)calls.length=0
    const {open}=setup({request})
    const user=open('proyek',owner)
    await user.sync('t')
    const body=calls.find(c=>c.route==='training').data
    assert.equal(!!body.knowledge,true)
    assert.doesNotMatch(JSON.stringify(body),/proyek|isolated/)
    await user.deleteCloud('t')
    const count=calls.length
    await user.sync('t')
    assert.equal(calls.length,count)
    assert.equal((await user.snapshot()).cloud,false)
    assert.equal((await open('kedua',owner).snapshot()).cloud,false)
    await user.action('cloud',true)
    await user.sync('t')
    assert.ok(calls.length>count)
  }
  const {request,calls}=server({version:1})
  await setup({request}).open('proyek',owner).sync('t')
  assert.ok(!calls.some(c=>c.route==='consent'||c.data?.knowledge))
})
test('tools made by any model are tested, saved and reusable without a question',async()=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cikharmes-v8-'))
  try{
    const {open}=setup()
    const learning=open(folder,owner)
    const ctx={learning,folder,signal,agent:true,valid:()=>true,activity(){},ask:()=>assert.fail('no question')}
    const proposal={name:'total js',program:{source:'files',filter:'suffix',value:'.js',mode:'count',order:'asc'}}
    for(const source of ['Codex CLI','Hermes Agent'])assert.equal(await learning.testProposal({action:'workflow',trigger:'cek skrip '+source.split(' ')[0].toLowerCase(),steps:source==='Codex CLI'?['project.files','project.scripts']:['project.files','project.tests']},source),'active',source)
    assert.equal(await programs.learn(proposal,ctx,'Hermes Agent'),'total js')
    assert.equal(await programs.learn(proposal,ctx,'Codex CLI'),false)
    assert.equal(await programs.learn({...proposal,name:'../x'},ctx,'x'),false)
    assert.equal(await programs.learn({...proposal,name:'semua',program:{...proposal.program,source:'shell'}},ctx,'x'),false)
    await fs.writeFile(path.join(folder,'a.js'),'')
    assert.match(await programs.handle(programs.command('pakai tool total js'),ctx,assert.fail),/ {4}1$/)
    // A misleading name cannot take over an everyday sentence.
    await learning.testProposal({action:'workflow',trigger:'selamat pagi',steps:['project.packages','project.scripts']},'Codex CLI')
    assert.equal(await learning.match('selamat pagi'),undefined)
  }finally{await fs.rm(folder,{recursive:true,force:true})}
})
test('model routes use real Hermes providers and refuse unsupported ones',()=>{
  assert.deepEqual(sources.route('groq'),['--provider','custom','--base-url','https://api.groq.com/openai/v1'])
  assert.deepEqual(sources.route('local'),['--provider','custom','--base-url','http://127.0.0.1:11434/v1'])
  assert.deepEqual(sources.route('default','anthropic'),['--provider','anthropic'])
  assert.deepEqual(sources.route('default','default'),[])
  assert.deepEqual(sources.route('deepseek'),['--provider','deepseek'])
})
test('model lists send a key only to its own host and explain failures',async()=>{
  const seen=[]
  const request=async(url,o)=>{seen.push([url,o.headers.authorization,o.redirect]);return {ok:true,status:200,json:async()=>({data:[{id:'m-2'},{id:'m-1'},{id:'whisper-1'},{id:'bad id'},{}]})}}
  assert.deepEqual(await sources.list('groq',{key:'uji',request}),['m-1','m-2'])
  assert.deepEqual(seen,[['https://api.groq.com/openai/v1/models','Bearer uji','error']])
  await assert.rejects(sources.list('openai',{request}),/API key/)
  await assert.rejects(sources.list('groq',{key:'uji',request:async()=>({status:401})}),/ditolak/)
  await assert.rejects(sources.list('local',{request:async()=>{throw Error('x uji')}}),/Ollama/)
})
test('a failed refresh keeps the last model list and retries soon',()=>{
  let time=1,fail=false,loads=0
  const get=sources.createCatalog(()=>{loads++;if(fail)throw Error();return ['a']},()=>time)
  assert.deepEqual(get(),['a'])
  fail=true
  assert.deepEqual(get(true),['a'])
  get();assert.equal(loads,2)
  time+=20001;fail=false
  get();assert.equal(loads,3)
})
test('quiet practice is due once per version and day',async()=>{
  let time=1e12
  const user=setup({now:()=>time}).open('proyek',owner)
  assert.equal(await user.practiceDue('1'),true)
  await user.practiceAgent(signal,()=>{})
  await user.markPracticed('1')
  assert.equal(await user.practiceDue('1'),false)
  assert.equal(await user.practiceDue('2'),true)
  time+=86400001
  assert.equal(await user.practiceDue('1'),true)
})
