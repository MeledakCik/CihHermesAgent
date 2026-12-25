const test=require('node:test')
const assert=require('node:assert/strict')
const {recipe,extract,researchTopic,smallTalk}=require('../electron/recipes.cjs')
const {createTraining}=require('../electron/training.cjs')
const toolSync=require('../electron/tool-sync.cjs')
const {research}=require('../electron/research.cjs')
const {requiresApproval}=require('../electron/security.cjs')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')

const tool={trigger:'baca artikel saya',action:'read'}
function fixture(request,root) {
  const store=new Map()
  let queue=Promise.resolve()
  return createTraining({root:root||path.join(os.tmpdir(),'unit-'+require('node:crypto').randomUUID()),request,
    read:async(f,d)=>structuredClone(store.get(f)||d),write:async(f,data)=>store.set(f,structuredClone(data)),
    serialize:fn=>{const next=queue.then(fn);queue=next.catch(()=>{});return next}})
}
test('only declarative tools enter the queue and model markup is removed',()=>{
  assert.equal(requiresApproval('buat format dokumen'),false)
  assert.equal(requiresApproval('format CIK_CALL'),false)
  assert.equal(requiresApproval('format C:'),true)
  assert.equal(requiresApproval('Format-Volume -DriveLetter X'),true)
  assert.deepEqual(extract('Siap.\nCIK_TOOL '+JSON.stringify(tool)),{text:'Siap.',tool})
  for(const input of [{...tool,action:'shell'},{...tool,code:'hello'},{...tool,trigger:'secret 1234'},
    {...tool,trigger:'nama@example.org'},{trigger:'cek info',action:'research',topic:'https://test.invalid'},
    {...tool,action:'skill',skill:'../local'},{...tool,trigger:'OTP 0000'}])assert.equal(recipe(input),null)
  assert.equal(smallTalk('halo buatkan web'),null)
  assert.equal(researchTopic('cari penjelasan tentang password aku'),null)
  assert.equal(researchTopic('cari penjelasan tentang fotosintesis dong'),'fotosintesis')
  assert.match(smallTalk('hai!'),/Halo/)
})
test('real stdio MCP accepts proposals, rejects scripts and requires activation in one project',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'ch-mcptest-'))
  const session=fixture(null,root)('p','a')
  const client=new Client({name:'desktop-test',version:'1.0.0'})
  const code='require("./electron/training-mcp.cjs").startTrainingServer(process.argv[1],process.argv[2])'
  await client.connect(new StdioClientTransport({command:process.execPath,args:['-e',code,root,session.scope]}))
  t.after(async()=>{await client.close();await fs.rm(root,{recursive:true,force:true})})
  const names=(await client.listTools()).tools.map(row=>row.name)
  assert.equal(names.length,66)
  assert.ok(names.includes('file_read'))
  // The laptop owner must switch these on first.
  assert.ok((await client.callTool({name:'file_read',arguments:{path:'package.json'}})).isError)
  assert.ok((await client.callTool({name:'propose_tool',arguments:{...tool,action:'cli'}})).isError)
  for(let i=0;i<2;i++)assert.ok(!(await client.callTool({name:'propose_tool',arguments:tool})).isError)
  const {rows}=await session.snapshot()
  assert.equal(rows.length,1)
  assert.equal(await session.match(tool.trigger),undefined)
  await session.action('active',rows[0].id)
  assert.ok(await session.match(tool.trigger))
  await session.action('rejected',rows[0].id)
  assert.equal(await session.match(tool.trigger),undefined)
  await session.action('enabled',false)
  assert.equal(await session.propose({trigger:'jadwal kampus',action:'timeline'},'Codex'),false)
})
test('network failure survives retry, per-account restore requires approval, no message content',async()=>{
  let offline=true,remote=[],calls=[],owner='alice',status='active'
  const request=async(url,init)=>{
    if(offline)throw Error('offline')
    const route=new URL(url).pathname
    const body=init.body&&JSON.parse(init.body)
    calls.push([route,body])
    if(route==='/api/me')return Response.json({data:{userId:owner,accessStatus:status}})
    if(route==='/api/usage')return Response.json({data:{recorded:true}})
    if(!body)return Response.json({data:remote,backup:'ready'})
    remote=body.lessons
    return Response.json({data:{synced:remote.length,storage:'turso'}})
  }
  const device=fixture(request)
  const a=device('confidential','alice')
  await a.propose(tool,'Codex CLI')
  await a.usage('Codex CLI',10,1,true)
  await a.sync('test')
  assert.equal((await a.snapshot()).queue,2)
  offline=false;status='waitlist'
  await a.sync('test')
  assert.equal(calls.length,1)
  status='active';owner='other'
  await a.sync('test')
  assert.equal(calls.length,2)
  owner='alice'
  await Promise.all([a.sync('test'),a.sync('test')])
  assert.equal((await a.snapshot()).status,'turso')
  assert.equal((await a.snapshot()).queue,0)
  assert.doesNotMatch(JSON.stringify(calls),/confidential/)
  assert.equal(calls.filter(([route])=>route==='/api/usage').length,1)
  assert.equal((await device('confidential','bob').snapshot()).rows.length,0)
  assert.equal((await device('another','alice').snapshot()).rows.length,0)
  const b=fixture(request)('different device','alice')
  await b.action('link',(await a.snapshot()).key)
  await b.sync('test')
  assert.equal((await b.snapshot()).rows[0].decision,'pending')
  assert.equal(await b.match(tool.trigger),undefined)
  await b.action('cloud',false)
  calls=[]
  await b.sync('test')
  assert.equal(calls.length,0)
})
test('a pending Supabase tool mirror is visible and manual sync retries it without rebuilding the tool',async()=>{
  let mirror='pending',toolCalls=0
  const request=async(url)=>{
    const route=new URL(url).pathname
    if(route==='/api/me')return Response.json({data:{userId:'alice',accessStatus:'active',trainingStore:'turso',trainingVersion:2,toolStore:1}})
    if(route==='/api/consent')return Response.json({data:{granted:false,version:'2026-12-14'}})
    if(route==='/api/training')return Response.json({data:{storage:'turso',trials:[]}})
    if(route==='/api/tools'){
      toolCalls++
      return Response.json({data:{storage:'turso',mirror,tools:[],results:[],runs:[],catalog:[],stores:{turso:66,supabase:66}}})
    }
    if(route==='/api/lessons')return Response.json({data:[],backup:'ready'})
    if(route==='/api/usage')return Response.json({data:{recorded:true}})
    throw Error('unexpected route '+route)
  }
  const session=fixture(request)('mirror-retry','alice')
  await session.sync('token')
  assert.equal((await session.snapshot()).toolSync.mirror,'pending')
  assert.equal(toolSync.received({mirror:'pending'},123).mirror,'pending')
  await session.sync('token')
  assert.equal(toolCalls,1,'automatic retries respect the five-minute retry window')
  mirror='ready'
  await session.sync('token',true)
  assert.equal(toolCalls,2,'manual sync retries the Supabase backup immediately')
  assert.equal((await session.snapshot()).toolSync.mirror,'ready')
  await session.sync('token')
  assert.equal(toolCalls,2,'a verified backup is reused without another write')
})
test('Wikipedia excerpts cite fixed origins and cached reads make no further requests',async()=>{
  const a=fixture()('workspace')
  const signal=new AbortController().signal
  let count=0
  const request=async()=>{count++;return Response.json({query:{pages:[{ns:0,pageid:10,title:'Energi',extract:'Energi adalah topik untuk pengujian petikan artikel publik.'}]}})}
  const result=await research('energi',a,signal,()=>{},request)
  assert.match(result,/id.wikipedia.org/)
  assert.match(await research('energi',a,signal,()=>{},request),/cache proyek/)
  assert.equal(count,2)
})
test('skill aliases take explicit tasks and pause after two consecutive failures',async()=>{
  const s=fixture()('p')
  await s.propose({trigger:'pakai riset',action:'skill',skill:'research'},'Hermes Agent',true)
  const active=await s.match('Pakai riset: cari referensi')
  assert.equal(active.tool.skill,'research')
  await s.used(active.id,false)
  await s.used(active.id,true)
  await s.used(active.id,false)
  assert.ok(await s.match('pakai riset'))
  await s.used(active.id,false)
  assert.equal(await s.match('pakai riset'),undefined)
  assert.equal((await s.snapshot()).rows[0].decision,'pending')
})

test('saved workflows are shared across models and equivalent local aliases are reused in order',async()=>{
  const session=fixture()('project')
  const body={action:'workflow',trigger:'cek kualitas',steps:['design.audit','browser.summary']}
  assert.ok(await session.propose(body,'Codex CLI',true))
  assert.equal(await session.propose({...body,trigger:'validasi tampilan'},'Hermes Agent'),false)
  assert.equal((await session.workflows('periksa desain dan struktur halaman'))[0].tool.trigger,'cek kualitas')
  assert.equal((await session.workflows('tolong cek email saya')).length,0)
  assert.equal((await session.match('audit ui + cek halaman')).tool.trigger,'cek kualitas')
  assert.equal(await session.match('cek halaman + audit ui'),undefined)
  await session.action('enabled',false)
  assert.equal(await session.match('audit ui + cek halaman'),undefined)
})

test('practice history is bounded, per owner and project, and prioritizes only the latest failures',async()=>{
  const session=fixture()
  const a=session('a','alice')
  const [first,...rest]=await a.practicePlan('all')
  assert.equal(rest.length,3)
  await a.recordPractice([{id:first,ok:true,ms:41},{id:rest[2],ok:false,ms:202,reason:'private content',url:'secret'}])
  assert.equal((await a.practicePlan('all'))[0],rest[2])
  assert.deepEqual(await a.practicePlan('weak'),[rest[2]])
  const state=await a.snapshot()
  assert.equal(state.practice.cases.at(-1).issue,'Hasil belum sesuai')
  assert.doesNotMatch(JSON.stringify(state.practice),/private content|secret/)
  assert.equal(state.queue,0)
  assert.equal((await session('b','alice').snapshot()).practice.total,0)
  assert.equal((await session('a','bob').snapshot()).practice.total,0)
  await assert.rejects(a.recordPractice([{id:'shell',ok:true,ms:1}]))
  await assert.rejects(a.recordPractice([{id:first,ok:true,ms:1},{id:first,ok:false,ms:0}]))
  await a.action('enabled',false)
  assert.equal(await a.recordPractice([{id:rest[2],ok:true,ms:200}]),false)
  assert.deepEqual(await a.practicePlan('weak'),[])
  await a.action('enabled',true)
  assert.deepEqual(await a.practicePlan('weak'),[rest[2]])
  for(let i=0;i<21;i++)await a.recordPractice([{id:rest[2],ok:true,ms:200}])
  assert.deepEqual(await a.practicePlan('weak'),[])
  assert.equal((await a.snapshot()).practice.total,20)
  assert.equal((await a.snapshot()).practice.cases.at(-1).passed,20)
})
test('success-only built-in sequences suggest one reviewed shortcut without sharing raw prompts',async()=>{
  const session=fixture()
  const a=session('alpha')
  const b=session('beta')
  const steps=['project.files','cli.versions']
  assert.equal(await a.observe(['project.files']),false)
  assert.equal(await a.observe(['project.files','git status']),false)
  assert.equal(await a.observe(steps),false)
  assert.equal(await b.observe(steps),false)
  assert.equal(await a.observe([...steps].reverse()),false)
  assert.equal(await a.observe(steps),true)
  const [item]=(await a.snapshot()).rows
  assert.equal(item.decision,'pending')
  assert.equal(item.source,'Tool lokal')
  assert.deepEqual(item.tool.steps,steps)
  assert.equal(await a.match('ls + cek cli'),undefined)
  await a.action('active',item.id)
  assert.equal((await a.match('ls + cek cli')).id,item.id)
  await a.action('rejected',item.id)
  assert.equal(await a.observe(steps),false)
  assert.equal(await a.observe(steps),false)
  assert.equal((await a.snapshot()).rows.length,1)
  await b.action('enabled',false)
  assert.equal(await b.observe(steps),false)
  assert.equal((await b.snapshot()).rows.length,0)
})
test('a repeated adjacent pair also teaches a workflow, inactivity and disabling reset adjacency',async()=>{
  let time=1000
  let store
  const a=createTraining({root:'store',now:()=>time,read:async(_key,d)=>store||d,write:async(_key,d)=>{store=d},serialize:fn=>fn()})('project')
  const first=()=>a.observe(['project.files'])
  const second=()=>a.observe(['cli.versions'])
  await first()
  time+=90001
  assert.equal(await second(),false)
  await first()
  await a.action('enabled',false)
  await a.action('enabled',true)
  assert.equal(await second(),false)
  time+=90001
  await first()
  assert.equal(await second(),false)
  await first()
  assert.equal(await second(),true)
  assert.ok((await a.snapshot()).rows.some(r=>r.tool.steps.join()==='project.files,cli.versions'))
})
test('recent verified outcomes break relevance ties without overriding an exact match',async()=>{
  const session=fixture()('quality')
  for(const [trigger,first] of [['cek paket','project.files'],['cek sistem','computer.info']]){
    await session.propose({trigger,action:'workflow',steps:[first,'cli.versions']},'Pengguna',true)
  }
  const x=await session.match('cek paket'),y=await session.match('cek sistem')
  await session.used(y.id,false)
  await session.used(x.id)
  assert.equal((await session.workflows('versi cli'))[0].id,x.id)
  assert.equal((await session.workflows('cek sistem'))[0].id,y.id)
  for(let i=0;i<22;i++)await session.used(y.id)
  assert.equal((await session.workflows('versi cli'))[0].id,y.id)
  const row=(await session.snapshot()).rows.find(r=>r.id===y.id)
  assert.equal(row.attempts,20)
  assert.equal(row.passed,20)
})
test('dashboard choice checks exact address and refuses an ambiguous background match',()=>{
  const {dashboardIndex}=require('../electron/dashboard.cjs')
  const live='https://lms.unikom.ac.id/my/'
  const tabs=[live+'?lang=id','https://lms.unikom.ac.id.evil.example/my/','http://lms.unikom.ac.id/my/','https://lms.unikom.ac.id:8443/my/','https://lms.unikom.ac.id/my/course','about:blank']
  assert.equal(dashboardIndex(tabs,1),0)
  assert.equal(dashboardIndex(tabs.slice(1)),-1)
  tabs.push(live)
  assert.throws(()=>dashboardIndex(tabs,1),/beberapa dashboard/)
  assert.equal(dashboardIndex(tabs,6),6)
})
