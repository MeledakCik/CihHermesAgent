// Token use and model choice: fewer tools per request, and small talk on the laptop's own model when asked for.
const test=require('node:test'),assert=require('node:assert/strict')
const toolLane=require('../electron/tool-lane.cjs')
const {plan}=require('../electron/cik-hermes.cjs')

test('no request is offered more than twelve tools, and the asked-for ones stay',()=>{
  for(const text of ['buka aplikasi lalu install npm dan deploy, cek git status, jalankan build, tes, lint, baca file package.json lalu edit','kenapa fungsi login di src/auth.ts error terus'])
    assert.ok(toolLane.choose(text,{agent:true}).length<=12,text)
  assert.ok(toolLane.choose('ringkas file data.csv',{agent:true}).some(t=>t.id==='data.ringkas'))
})

test('small talk goes to the laptop model only when the person switched it on',()=>{
  const state={ready:{codex:{available:true,authenticated:true},hermes:{available:true}},keys:['groq'],brain:true}
  assert.equal(plan({...state,mode:'flash',direct:true,text:'halo apa kabar'})[0].id,'groq')
  assert.equal(plan({...state,mode:'flash',direct:true,text:'halo apa kabar',localFirst:true})[0].id,'local')
  // Long, deep, tool or app work keeps the strongest connected model.
  assert.notEqual(plan({...state,mode:'flash',direct:true,text:'refactor arsitektur modul pembayaran',localFirst:true})[0].id,'local')
  assert.notEqual(plan({...state,mode:'flash',direct:false,text:'halo',localFirst:true})[0].id,'local')
  assert.notEqual(plan({...state,mode:'pro',direct:true,text:'halo',localFirst:true})[0].id,'local')
  assert.notEqual(plan({...state,mode:'flash',direct:true,text:'halo',localFirst:true,brain:false})[0]?.id,'local')
})
