const test=require('node:test')
const assert=require('node:assert/strict')
const {createMeter,counter,group}=require('../electron/token-meter.cjs')
const {run}=require('../electron/tool-lane.cjs')
const chat='11111111-1111-4111-8111-111111111111'
const setup=(time,store={})=>{const box={store,time};box.meter=createMeter({read:async()=>structuredClone(box.store),write:async v=>{box.store=structuredClone(v)},now:()=>box.time});return box}
const at=(...date)=>new Date(...date).getTime()

test('a week runs from Monday 00:00 to Monday 00:00 on this laptop',async()=>{
  const box=setup(at(2026,11,27,23,59)) // Sunday
  await box.meter.record('groq',{input:900,output:100,exact:true},false,chat)
  let week=await box.meter.week(0,0,{groq:'Groq'})
  assert.deepEqual([week.used,week.start,week.resets],[1000,at(2026,11,21),at(2026,11,28)])
  box.time=at(2026,11,28,0,0)
  week=await box.meter.week(0,0)
  assert.deepEqual([week.used,week.chats.length,week.start,week.resets],[0,0,at(2026,11,28),at(2027,0,4)])
})
test('chats, tools and models add up, the laptop model stays apart',async()=>{
  const box=setup(at(2026,11,25,12))
  await box.meter.record('groq',{input:900,output:100,exact:true,tools:{file_read:{calls:2,tokens:300},web_search:{calls:1,tokens:200}}},false,chat)
  await box.meter.record('gemini',{input:50,output:50,exact:false,tools:{file_list:{calls:1,tokens:900}}},true,'terjadwal')
  await box.meter.record('local',{input:7000,output:0,exact:true},false,chat)
  const week=await box.meter.week(2000,0,{groq:'Groq'})
  assert.deepEqual([week.used,week.local,week.limit,week.guessed,week.unknown],[1100,7000,2000,true,0])
  assert.deepEqual(week.chats,[{id:chat,tokens:1000},{id:'terjadwal',tokens:100}])
  assert.deepEqual(week.tools,[{name:'File & kode',calls:3,tokens:400},{name:'Web & browser',calls:1,tokens:200}])
  assert.equal(week.talk,500)
  assert.deepEqual(week.models.map(m=>[m.name,m.tokens]),[['Groq',1000],['gemini',100]])
})
test('days counted by an older version are shown as not recorded',async()=>{
  const box=setup(at(2026,11,25,12),{version:2,extra:{},days:{'2026-12-22':{groq:{requests:3,guessed:0,chat:0,input:400,output:100,cached:0}}}})
  await box.meter.record('groq',{input:10,output:0,exact:true},false,chat)
  const week=await box.meter.week(0,0)
  assert.deepEqual([week.used,week.unknown,week.chats[0].tokens],[510,500,10])
  await box.meter.reset()
  assert.deepEqual([(await box.meter.week(0,0)).used,box.store.detail],[0,{}])
})
test('the weekly mark never blocks, the daily limit stays daily',async()=>{
  const box=setup(at(2026,11,25,12))
  await box.meter.record('groq',{input:900,output:0,exact:true},false,chat)
  assert.equal((await box.meter.week(100,1000)).today.used,900)
  assert.equal((await box.meter.check(1000,50)).over,false)
  box.time=at(2026,11,26,0,1)
  const next=await box.meter.week(100,1000)
  assert.deepEqual([next.today.used,next.used],[0,900])
})
test('a task that moves to another model charges each model for its own part',()=>{
  const c=counter(0)
  c.exact({prompt_tokens:100,completion_tokens:10});c.tool('file_read','x'.repeat(36))
  assert.deepEqual(c.take(),{input:100,output:10,cached:0,exact:true,tools:{file_read:{calls:1,tokens:10}}})
  c.guess('x'.repeat(36))
  assert.deepEqual(c.take(),{input:10,output:0,cached:0,exact:false,tools:{}})
  assert.equal(c.spent,120)
})
test('a tool result is counted once, and only after the model has read it',async()=>{
  const c=counter(0);let round=0
  const stream=rows=>new Response(rows.map(r=>'data: '+JSON.stringify(r)+'\n\n').join('')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})
  const call=(id,path)=>[{choices:[{delta:{tool_calls:[{index:0,id,function:{name:'file_read',arguments:JSON.stringify({path})}}]},finish_reason:'tool_calls'}]},{choices:[],usage:{prompt_tokens:500,completion_tokens:10}}]
  const seen=[]
  const request=async()=>{seen.push(c.row().tools.file_read?.calls||0);round++;return stream(round===1?call('a','a.md'):round===2?call('b','b.md'):[{choices:[{delta:{content:'Selesai'},finish_reason:'stop'}]},{choices:[],usage:{prompt_tokens:900,completion_tokens:5}}])}
  await run({provider:'groq',key:'x',model:'m',prompt:'baca a.md dan b.md',asked:'baca a.md dan b.md',agent:true,signal:AbortSignal.timeout(5000),meter:c,request,use:async()=>'x'.repeat(360)})
  assert.deepEqual(seen,[0,0,1])
  assert.deepEqual(c.row().tools,{file_read:{calls:2,tokens:200}})
})
test('tool names from the app, Hermes and Codex land in a readable group',()=>{
  for(const [name,want] of [['komputer_klik','Kontrol komputer'],['hp_lihat','HP'],['web_buka','Web & browser'],['terminal','Terminal & skrip'],['mcp','Server MCP'],['search_files','File & kode'],['uang_cicilan','Alat lain']])assert.equal(group(name),want)
})
