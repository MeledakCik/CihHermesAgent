const test=require('node:test')
const assert=require('node:assert/strict')
const {createMeter,counter,read}=require('../electron/token-meter.cjs')
const fastLane=require('../electron/fast-lane.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const stream=rows=>new Response(rows.map(row=>'data: '+JSON.stringify(row)+'\n\n').join('')+'data: [DONE]\n\n')
test('usage from each provider is read without counting cached input twice',()=>{
  assert.deepEqual(read({prompt_tokens:1000,completion_tokens:50,prompt_tokens_details:{cached_tokens:800}}),{input:200,output:50,cached:800})
  assert.deepEqual(read({input_tokens:900,cached_input_tokens:600,output_tokens:40}),{input:300,output:40,cached:600})
  assert.deepEqual(read({input:700,output:20,total:5720,cache_read:5000}),{input:700,output:20,cached:5000})
  assert.equal(read({input:0,output:0}),null)
})
test('the daily limit asks, can be extended, ignores local models and starts again the next day',async()=>{
  let store,time=new Date(2026,11,15,10).getTime()
  const meter=createMeter({read:async()=>structuredClone(store),write:async value=>{store=structuredClone(value)},now:()=>time})
  await Promise.all([meter.record('groq',{input:700,output:100,cached:0,exact:true}),meter.record('groq',{input:100,output:50,cached:0}),meter.record('local',{input:9000,output:0,cached:0})])
  assert.equal((await meter.check(1000,10)).over,false)
  assert.equal((await meter.check(1000,100)).over,true)
  assert.equal((await meter.check(0,9999999)).over,false)
  await meter.extend(1000,100)
  assert.equal((await meter.check(1000,100)).over,false)
  const view=await meter.view(1000,{groq:'Groq'})
  assert.equal(view.used,950);assert.equal(view.rows.find(r=>r.id==='groq').requests,2);assert.equal(view.days.at(-1).tokens,950)
  time+=86400000
  assert.deepEqual([(await meter.check(1000)).used,(await meter.check(1000)).limit],[0,1000])
})
test('a direct answer uses the provider count, and Mistral is not sent the extra setting',async()=>{
  const meter=counter(60000),bodies=[]
  const request=async(_,init)=>{bodies.push(JSON.parse(init.body));return stream([{choices:[{delta:{content:'Halo'},finish_reason:'stop'}]},{choices:[],usage:{prompt_tokens:80,completion_tokens:9}}])}
  await fastLane.ask({provider:'groq',key:'x',model:'m',prompt:'hai',signal:AbortSignal.timeout(5000),meter,request})
  assert.equal(meter.spent,89);assert.equal(meter.row().exact,true)
  await fastLane.ask({provider:'mistral',key:'x',model:'m',prompt:'hai',signal:AbortSignal.timeout(5000),request})
  assert.deepEqual([bodies[0].stream_options,bodies[1].stream_options],[{include_usage:true},undefined])
})
test('a task with tools answers with what it has when the limit is near',async()=>{
  const meter=counter(4000),choices=[]
  const request=async(_,init)=>{
    const body=JSON.parse(init.body);choices.push(body.tool_choice)
    return stream(body.tool_choice==='none'?[{choices:[{delta:{content:'Ringkasan sementara'},finish_reason:'stop'}]},{choices:[],usage:{prompt_tokens:900,completion_tokens:20}}]
      :[{choices:[{delta:{tool_calls:[{index:0,id:'a',function:{name:'file_read',arguments:'{"path":"README.md"}'}}]},finish_reason:'tool_calls'}]},{choices:[],usage:{prompt_tokens:2500,completion_tokens:30}}])
  }
  const result=await toolLane.run({provider:'groq',key:'x',model:'m',prompt:'baca README.md',asked:'baca README.md',agent:true,signal:AbortSignal.timeout(5000),meter,request,use:async()=>'isi '.repeat(1200)})
  assert.equal(result.text,'Ringkasan sementara');assert.deepEqual(choices,['auto','none'])
})
