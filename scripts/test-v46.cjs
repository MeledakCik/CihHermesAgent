const test=require('node:test')
const assert=require('node:assert/strict')
const lane=require('../electron/tool-lane.cjs')
const sse=rows=>({ok:true,status:200,headers:new Headers(),body:(async function*(){for(const row of rows)yield Buffer.from('data: '+JSON.stringify(row)+'\n\n')})()})
const call={choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'it_ubah',arguments:'{"teks":"halo"}'}}]},finish_reason:'tool_calls'}]}
const empty={choices:[{delta:{content:''},finish_reason:'stop'}]}
const said=text=>({choices:[{delta:{content:text},finish_reason:'stop'}]})
const tool={id:'it.ubah',title:'Ubah',risk:'read',description:'Ubah teks.',schema:{type:'object',properties:{teks:{type:'string'}}}}

test('a model that goes quiet after a tool result is reminded once to answer from it',async()=>{
  const replies=[call,empty,said('Hasilnya aGFsbw==.')],sent=[],retries=[]
  const request=async(url,init)=>{sent.push(JSON.parse(init.body).messages.at(-1));return sse([replies.shift()])}
  const out=await lane.run({provider:'groq',key:'k',model:'m',asked:'ubah halo ke base64',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'aGFsbw==',onRetry:r=>retries.push(r.kind)})
  assert.equal(out.text,'Hasilnya aGFsbw==.')
  assert.match(sent.at(-1).content,/Jawab sekarang/)
  assert.deepEqual(retries,['empty'])
})

test('it is reminded only once, and an empty first reply without tools still fails plainly',async()=>{
  const replies=[call,empty,empty]
  const request=async()=>sse([replies.shift()])
  await assert.rejects(lane.run({provider:'groq',key:'k',model:'m',asked:'ubah',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x'}),/berhenti tanpa jawaban setelah 1 langkah/)
  const none=[empty]
  await assert.rejects(lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request:async()=>sse([none.shift()]),use:async()=>'x'}),/setelah 0 langkah/)
})

test('waiting for a per-minute limit is reported, so slow answers can be told apart from slow models',async()=>{
  let n=0;const retries=[]
  const request=async()=>++n===1?{ok:false,status:429,headers:new Headers({'retry-after':'2'}),text:async()=>'{"error":{"message":"rate limit"}}'}:sse([said('ok')])
  const out=await lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x',wait:async()=>{},onRetry:r=>retries.push(r)})
  assert.equal(out.text,'ok')
  assert.deepEqual(retries,[{kind:'rate',wait:2300}])
})

test('tool steps carry the mode\'s thinking effort, and none when there is none',async()=>{
  const bodies=[]
  const request=async(url,init)=>{bodies.push(JSON.parse(init.body));return sse([said('ok')])}
  await lane.run({provider:'groq',key:'k',model:'openai/gpt-oss-20b',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x',effort:'low'})
  await lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x'})
  assert.equal(bodies[0].reasoning_effort,'low')
  assert.equal('reasoning_effort' in bodies[1],false)
  const {effortFor}=require('../electron/fast-lane.cjs')
  assert.equal(effortFor('groq','openai/gpt-oss-20b','flash'),'low')
  assert.equal(effortFor('gemini','gemini-2.5-flash','flash'),'')
})
