// Where each selectable model really runs. Hermes has no provider called "groq", and "ollama" needs an
// address, so both use its OpenAI-compatible endpoint. Hermes only sends a key to the host it belongs to.
const sources={
  groq:{name:'Groq',key:'GROQ_API_KEY',base:'https://api.groq.com/openai/v1',args:['--provider','custom','--base-url','https://api.groq.com/openai/v1'],needsModel:true},
  openai:{name:'OpenAI',key:'OPENAI_API_KEY',base:'https://api.openai.com/v1',args:['--provider','openai'],needsModel:true},
  openrouter:{name:'OpenRouter',key:'OPENROUTER_API_KEY',base:'https://openrouter.ai/api/v1',args:['--provider','openrouter']},
  // Anthropic allows only API keys from the Claude Console in other apps; Pro/Max logins stay in Claude's own apps.
  claude:{name:'Claude',key:'ANTHROPIC_API_KEY',base:'https://api.anthropic.com/v1',header:key=>({'x-api-key':key,'anthropic-version':'2023-06-01'}),args:['--provider','anthropic']},
  gemini:{name:'Gemini',key:'GEMINI_API_KEY',alsoKey:'GOOGLE_API_KEY',base:'https://generativelanguage.googleapis.com/v1beta/openai',args:['--provider','gemini']},
  deepseek:{name:'DeepSeek',key:'DEEPSEEK_API_KEY',base:'https://api.deepseek.com',args:['--provider','deepseek']},
  mistral:{name:'Mistral',key:'MISTRAL_API_KEY',base:'https://api.mistral.ai/v1',args:['--provider','mistral']},
  xai:{name:'Grok · xAI',key:'XAI_API_KEY',base:'https://api.x.ai/v1',args:['--provider','xai']},
  nous:{name:'Nous Portal',args:['--provider','nous']},
  local:{name:'Model lokal',base:'http://127.0.0.1:11434/v1',args:['--provider','custom','--base-url','http://127.0.0.1:11434/v1'],needsModel:true}
}
// Providers that run with an API key the user saves on this laptop.
const keyed=['claude','gemini','openai','deepseek','mistral','xai','groq','openrouter']
// The key goes to the runtime as environment variables only, never on the command line.
function keyEnv(provider,key){
  const source=sources[provider]
  if(!source?.key||!key)return {}
  return {[source.key]:key,...(source.alsoKey?{[source.alsoKey]:key}:{})}
}
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,158}$/.test(id)
function route(modelProvider,hermesProvider){
  if(Object.hasOwn(sources,modelProvider))return [...sources[modelProvider].args]
  return hermesProvider&&hermesProvider!=='default'?['--provider',hermesProvider]:[]
}
// Models that cannot answer a chat are left out of the list.
const chat=id=>!/whisper|tts|speech|embed|moderation|guard|dall-e|image|transcri|realtime|audio|rerank|davinci|babbage/i.test(id)
async function list(provider,{key='',request=fetch}={}){
  const source=sources[provider]
  if(!source?.base)return []
  if(source.key&&provider!=='openrouter'&&!key)throw Error('Simpan API key '+source.name+' terlebih dahulu.')
  let res
  try{
    res=await request(source.base+'/models',{headers:!key?{}:source.header?source.header(key):{authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(provider==='local'?1500:12000)})
  }catch{throw Error(provider==='local'?'Ollama belum berjalan. Buka aplikasi Ollama, lalu coba lagi.':source.name+' tidak dapat dihubungi. Periksa koneksi internet.')}
  if([401,403].includes(res.status))throw Error('API key '+source.name+' ditolak. Periksa atau ganti kunci.')
  if(!res.ok)throw Error(source.name+' belum dapat memberi daftar model (kode '+res.status+').')
  const body=await res.json().catch(()=>null)
  return [...new Set((Array.isArray(body?.data)?body.data:[]).map(m=>String(m?.id||'').replace(/^models\//,'')).filter(id=>validId(id)&&chat(id)))].sort().slice(0,400)
}
// Failures are short-lived and never erase a list that worked before.
function createCatalog(load,now=Date.now){
  let cache={at:0,ok:false,rows:[]}
  return force=>{
    if(!force&&cache.at&&now()-cache.at<(cache.ok?600000:20000))return cache.rows
    let rows=null
    try{rows=load()}catch{/* keep the last good list */}
    cache=Array.isArray(rows)&&rows.length?{at:now(),ok:true,rows}:{at:now(),ok:false,rows:rows===undefined?[]:cache.rows}
    return cache.rows
  }
}
// The first message and the settings screen may request the same list during startup.
function asyncCatalog(load,now=Date.now){
  let running, at=0, ok=false, rows=[]
  return async force=>{
    if(running)return running
    if(!force&&at&&now()-at<(ok?600000:20000))return rows
    running=Promise.resolve().then(load).catch(()=>null).then(result=>{
      ok=Array.isArray(result)&&result.length>0
      if(ok)rows=result
      if(result===undefined)rows=[]
      at=now()
      return rows
    }).finally(()=>{running=undefined})
    return running
  }
}
module.exports={sources,keyed,keyEnv,route,list,createCatalog,asyncCatalog,validId}
