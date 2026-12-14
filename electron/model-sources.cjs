// Where each selectable model really runs. Hermes has no provider called "groq", and "ollama" needs an
// address, so both use its OpenAI-compatible endpoint. Hermes only sends a key to the host it belongs to.
const sources={
  groq:{name:'Groq',key:'GROQ_API_KEY',base:'https://api.groq.com/openai/v1',args:['--provider','custom','--base-url','https://api.groq.com/openai/v1'],needsModel:true},
  openai:{name:'OpenAI',key:'OPENAI_API_KEY',base:'https://api.openai.com/v1',args:['--provider','openai'],needsModel:true},
  openrouter:{name:'OpenRouter',key:'OPENROUTER_API_KEY',base:'https://openrouter.ai/api/v1',args:['--provider','openrouter']},
  claude:{name:'Claude',key:'ANTHROPIC_API_KEY',args:['--provider','anthropic']},
  gemini:{name:'Gemini',key:'GOOGLE_API_KEY',args:['--provider','gemini']},
  nous:{name:'Nous Portal',args:['--provider','nous']},
  local:{name:'Model lokal',base:'http://127.0.0.1:11434/v1',args:['--provider','custom','--base-url','http://127.0.0.1:11434/v1'],needsModel:true}
}
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,158}$/.test(id)
function route(modelProvider,hermesProvider){
  if(Object.hasOwn(sources,modelProvider))return [...sources[modelProvider].args]
  if(modelProvider==='copilot')throw Error('GitHub Copilot belum didukung di sini. Pilih model lain di Pengaturan.')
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
    res=await request(source.base+'/models',{headers:key?{authorization:'Bearer '+key}:{},redirect:'error',signal:AbortSignal.timeout(provider==='local'?1500:12000)})
  }catch{throw Error(provider==='local'?'Ollama belum berjalan. Buka aplikasi Ollama, lalu coba lagi.':source.name+' tidak dapat dihubungi. Periksa koneksi internet.')}
  if([401,403].includes(res.status))throw Error('API key '+source.name+' ditolak. Periksa atau ganti kunci.')
  if(!res.ok)throw Error(source.name+' belum dapat memberi daftar model (kode '+res.status+').')
  const body=await res.json().catch(()=>null)
  return [...new Set((Array.isArray(body?.data)?body.data:[]).map(m=>m?.id).filter(id=>validId(id)&&chat(id)))].sort().slice(0,400)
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
module.exports={sources,route,list,createCatalog,validId}
