// "Cik Hermes" is the app's default model. It is not a model of its own: for each request it picks one of the
// providers the user has connected on this laptop, by kind of task, and moves to the next one when a provider
// is out of quota or not signed in. The answer always names the provider that really answered.
const {classify}=require('./smart-router.cjs')
const direct=require('./fast-lane.cjs').lanes.filter(id=>id!=='local')

const names={codex:'Codex',copilot:'Copilot',claude:'Claude',gemini:'Gemini',openai:'OpenAI',deepseek:'DeepSeek',
  mistral:'Mistral',xai:'Grok',groq:'Groq',openrouter:'OpenRouter',nous:'Nous Portal',local:'Model lokal'}
// Order of preference per kind of task. Account providers first where they fit, since they use plans the user
// already pays for; fast providers first for short questions.
const order={
  deep:['codex','claude','copilot','openai','gemini','deepseek','mistral','xai','openrouter','nous','groq','local'],
  normal:['codex','claude','copilot','gemini','openai','deepseek','mistral','xai','openrouter','nous','groq','local'],
  light:['groq','gemini','codex','copilot','claude','deepseek','mistral','openai','xai','openrouter','nous','local'],
  visual:['codex','claude','gemini','copilot','openai','xai','openrouter','nous','groq','local'],
}
// Two ways to use the same connected providers. Flash takes the quickest one whenever a direct answer is enough.
// Pro always takes the strongest one and lets it think longer. Neither is a model of its own.
// Base only uses the model downloaded to this laptop, and never hands a request to a provider.
const modes={flash:'cik-flash-v1',pro:'cik-pro-v1',base:'cik-base-v1'}
const modeOf=value=>Object.hasOwn(modes,value)?value:'flash'
// Hermes providers that need a model id chosen by the user before they can answer.
const needsModel=['openai','local']
// The app's own path: it calls these providers itself, with the built-in tools, so nothing has to be installed.
// Groq and Gemini get a sensible model by themselves; the others need the one the person picked.
const builtIn=(id,model={})=>direct.includes(id)&&(['groq','gemini'].includes(id)||model.provider===id&&!!model.id)

// ready: {codex,copilot,hermes} runtime states, keys: providers with a saved key, model: {provider,id} the user picked.
function targets({ready={},keys=[],local=false,brain=false,nous=false,model={}}){
  const list={}
  if(ready.codex?.available&&ready.codex.authenticated!==false)list.codex={runtime:'codex'}
  if(ready.copilot?.available&&ready.copilot.authenticated!==false)list.copilot={runtime:'copilot'}
  if(ready.hermes?.available){
    for(const id of keys){
      if(needsModel.includes(id)&&!(model.provider===id&&model.id))continue
      list[id]={runtime:'hermes',modelProvider:id}
    }
    if(local)list.local={runtime:'hermes',modelProvider:'local'}
    if(nous)list.nous={runtime:'hermes',modelProvider:'nous'}
  }
  else for(const id of keys)if(builtIn(id,model))list[id]={runtime:'hermes',modelProvider:id}
  // The downloaded model on this laptop runs without any runtime or account.
  if(brain)list.local={runtime:'hermes',modelProvider:'local'}
  return list
}
// Returns the providers to try, best first. Tasks that control Windows apps need the Hermes runtime.
// Runtime 'hermes' also covers the app's own path: main.cjs answers those providers itself when it can.
// direct: the request can be answered without the full agent runtime.
function plan({text='',interaction=false,skip=[],mode='',direct=false,...state}){
  const kind=classify(text)
  // Only Codex makes pictures; another model would just describe one.
  if(state.picture&&mode!=='base'){const list=targets(state);return list.codex&&!skip.includes('codex')?[{id:'codex',...list.codex,label:names.codex,kind:'visual'}]:[]}
  if(mode==='base')return state.brain&&!interaction&&!skip.includes('local')?[{id:'local',runtime:'hermes',modelProvider:'local',label:names.local,kind}]:[]
  const list=targets(state)
  const rank=kind==='visual'||interaction?kind:mode==='pro'?'deep':mode==='flash'&&direct?'light':kind
  let ids=order[rank].filter(id=>list[id]&&!skip.includes(id))
  // Small talk and short direct questions can stay on the laptop's own model: free, private, no quota.
  if(state.localFirst&&state.brain&&rank==='light'&&kind==='light'&&direct&&!interaction&&text.length<=160&&ids.includes('local'))ids=['local',...ids.filter(id=>id!=='local')]
  if(interaction)ids=ids.filter(id=>list[id].runtime==='hermes'&&!(id==='local'&&state.brain))
  // A provider the user picked for its model id goes first among those that fit the task.
  if(state.model?.provider&&ids.includes(state.model.provider)&&rank!=='light')ids=[state.model.provider,...ids.filter(id=>id!==state.model.provider)]
  const rows=ids.map(id=>({id,...list[id],label:names[id],kind}))
  // Hermes may also have its own provider set up with `hermes model`; it is the last resort.
  if(state.ready?.hermes?.available&&!skip.includes('hermes')&&(interaction||!rows.length))rows.push({id:'hermes',runtime:'hermes',modelProvider:'default',label:'Hermes',kind})
  return rows
}
const label=(row,mode)=>(modes[mode]||'Cik Hermes')+' · '+(row?.label||'model')
module.exports={modes,modeOf,plan,targets,builtIn,label,names,order,ids:Object.keys(names)}
