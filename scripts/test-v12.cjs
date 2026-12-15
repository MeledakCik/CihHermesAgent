// 0.11.0: Cik Hermes default model, GitHub Copilot CLI and more API key providers.
const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const cik=require('../electron/cik-hermes.cjs')
const copilot=require('../electron/copilot-cli.cjs')
const sources=require('../electron/model-sources.cjs')

const ready={codex:{available:true,authenticated:true},copilot:{available:true,authenticated:null},hermes:{available:true}}

test('Cik Hermes picks a connected provider by kind of task and skips busy ones',()=>{
  const deep=cik.plan({text:'tolong refactor arsitektur aplikasi ini',ready,keys:['claude','groq']})
  assert.deepEqual(deep.map(r=>r.id),['codex','claude','copilot','groq'])
  assert.equal(deep[0].runtime,'codex')
  assert.equal(deep[1].runtime,'hermes')
  assert.equal(deep[1].modelProvider,'claude')
  // Groq answers short questions first. OpenAI waits until the user has picked a model id.
  assert.equal(cik.plan({text:'halo apa kabar',ready,keys:['groq']})[0].id,'groq')
  assert.equal(cik.plan({text:'halo apa kabar',ready,keys:['openai']}).some(r=>r.id==='openai'),false)
  assert.equal(cik.plan({text:'halo apa kabar',ready,keys:['groq'],model:{provider:'groq',id:'llama-3.3-70b'}})[0].id,'groq')
  assert.deepEqual(cik.plan({text:'refactor aplikasi',ready,keys:['claude'],skip:['codex']}).map(r=>r.id),['claude','copilot'])
  assert.equal(cik.label(deep[1]),'Cik Hermes · Claude')
  assert.equal(cik.label(deep[1],'pro'),'cik-pro-v1 · Claude')
})
test('Cik Hermes never routes to providers that are not connected',()=>{
  assert.deepEqual(cik.plan({text:'halo',ready:{codex:{available:true,authenticated:false},copilot:{available:false},hermes:{available:false}},keys:['claude']}),[])
  // Keys need the Hermes runtime; without it only CLI accounts are used.
  assert.deepEqual(cik.plan({text:'halo',ready:{...ready,hermes:{available:false}},keys:['claude']}).map(r=>r.id),['codex','copilot'])
  // Hermes with its own setup is the last resort.
  assert.deepEqual(cik.plan({text:'halo',ready:{hermes:{available:true}},keys:[]}).map(r=>r.id),['hermes'])
})
test('Windows control goes through Hermes only',()=>{
  const rows=cik.plan({text:'buka spotify',interaction:true,ready,keys:['claude']})
  assert.ok(rows.every(r=>r.runtime==='hermes'))
  assert.equal(rows[0].modelProvider,'claude')
  assert.equal(rows.at(-1).id,'hermes')
})
test('Copilot CLI flags keep plan mode read-only and never allow shell',()=>{
  const plan=copilot.args({prompt:'cek',mode:'plan'})
  assert.deepEqual(plan.slice(0,2),['-p','cek'])
  assert.ok(plan.includes('--deny-tool=shell')&&plan.includes('--deny-tool=write')&&plan.includes('--no-ask-user'))
  const agent=copilot.args({prompt:'ubah',mode:'agent',model:'gpt-5'})
  assert.ok(agent.includes('--allow-tool=write')&&agent.includes('--deny-tool=shell')&&agent.includes('--model=gpt-5'))
  assert.ok(copilot.args({prompt:'x',mode:'agent',isolated:true}).includes('--deny-tool=write'))
  assert.equal(copilot.fit('a'.repeat(30000)).length<25000,true)
  assert.ok(copilot.fit('a'.repeat(30000)).endsWith('a'))
})
test('An npm-installed Copilot runs its script with Node, never through cmd.exe',()=>{
  const dir=path.join('C:','npm')
  const lookup=(cmd,[name])=>({status:0,stdout:name==='copilot'?path.join(dir,'copilot.cmd')+'\r\n'+path.join(dir,'copilot')+'\r\n':'C:\\node\\node.exe\r\n'})
  const read=()=>JSON.stringify({bin:{copilot:'npm-loader.js'}})
  const found=copilot.locate({lookup,read,exists:()=>true})
  if(process.platform==='win32'){
    assert.equal(found.command,'C:\\node\\node.exe')
    assert.equal(found.prefix[0],path.join(dir,'node_modules','@github','copilot','npm-loader.js'))
  }
  const escape=()=>JSON.stringify({bin:{copilot:'../../evil.js'}})
  if(process.platform==='win32')assert.equal(copilot.locate({lookup,read:escape,exists:()=>true}),null)
  assert.equal(copilot.locate({lookup:()=>({status:1,stdout:''})}),null)
})
test('API keys go only to their own environment variables',()=>{
  assert.deepEqual(sources.keyEnv('claude','k'),{ANTHROPIC_API_KEY:'k'})
  assert.deepEqual(sources.keyEnv('gemini','k'),{GEMINI_API_KEY:'k',GOOGLE_API_KEY:'k'})
  assert.deepEqual(sources.keyEnv('nous','k'),{})
  assert.deepEqual(sources.route('claude'),['--provider','anthropic'])
  assert.deepEqual(sources.route('xai'),['--provider','xai'])
  for(const id of sources.keyed)assert.ok(sources.sources[id].key,id)
})
test('Claude model lists use Anthropic headers, not a bearer token',async()=>{
  let seen
  const request=async(url,init)=>{seen={url,headers:init.headers};return {ok:true,status:200,json:async()=>({data:[{id:'claude-sonnet-4-5'}]})}}
  assert.deepEqual(await sources.list('claude',{key:'k',request}),['claude-sonnet-4-5'])
  assert.equal(seen.headers['x-api-key'],'k')
  assert.equal(seen.headers.authorization,undefined)
  const gemini=async()=>({ok:true,status:200,json:async()=>({data:[{id:'models/gemini-2.5-flash'}]})})
  assert.deepEqual(await sources.list('gemini',{key:'k',request:gemini}),['gemini-2.5-flash'])
})

test('flash takes the quickest provider for direct answers, pro always the strongest',()=>{
  const ready={codex:{available:true,authenticated:true},copilot:{available:false},hermes:{available:true}},keys=['claude','groq']
  const first=(text,more)=>cik.plan({text,ready,keys,...more})[0].id
  assert.equal(first('analisis kelebihan belajar malam',{mode:'flash',direct:true}),'groq')
  assert.equal(first('refactor arsitektur proyek ini',{mode:'flash'}),'codex','long project work still needs a full agent')
  assert.equal(first('halo apa kabar',{mode:'pro',direct:true}),'codex')
  assert.equal(first('halo apa kabar',{mode:'pro',skip:['codex']}),'claude')
  assert.equal(first('halo apa kabar',{mode:'pro',skip:['codex','claude']}),'groq')
  assert.equal(cik.modeOf('lain'),'flash')
  const lane=require('../electron/fast-lane.cjs'),ids=['openai/gpt-oss-120b','openai/gpt-oss-20b']
  assert.equal(lane.pick('groq',ids,'flash'),'openai/gpt-oss-20b')
  assert.equal(lane.pick('groq',ids,'pro'),'openai/gpt-oss-120b')
  assert.equal(lane.pick('gemini',['gemini-3-flash','gemini-3-pro'],'pro'),'gemini-3-pro')
  assert.equal(lane.pick('gemini',['gemini-3-flash'],'pro'),'gemini-3-flash')
  assert.equal(lane.effortFor('groq','openai/gpt-oss-120b','pro'),'high')
  assert.equal(lane.effortFor('groq','llama-3.3-70b-versatile','pro'),'','other models refuse the setting')
})
