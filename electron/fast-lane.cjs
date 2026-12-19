// Short questions go straight to a connected provider and the answer appears as it is written. This skips the
// start of a full agent runtime, which takes several seconds. Tasks that need tools still use the runtime.
const {sources,list}=require('./model-sources.cjs')
const lanes=['groq','gemini','openai','deepseek','mistral','xai','openrouter','local']
const needsTools=/\b(?:file|folder|berkas|proyek|project|repo|kode|script|skrip|terminal|perintah|jalankan|buka|klik|ketik|install|pasang|edit|ubah|perbaiki|hapus|simpan|(?:buat|bikin)(?:kan|in)? (?:(?:sebuah|satu) )?(?:app|aplikasi|web|website|situs|landing ?page|halaman)|commit|deploy|build|tes|uji|screenshot|layar|browser|tab|mcp)\b/i
// An analysis that only needs a written answer also goes straight to the provider. The agent runtime adds about
// 10,000 tokens to every request, more than free plans such as Groq's accept.
const work=/\b(?:migrasi|arsitektur|implementasi|refactor|debug|aplikasi|riset|audit|bangun)\b/i
const fits=({provider,kind,text,isolated,servers=0,interaction=false})=>
  lanes.includes(provider)&&!interaction&&!servers&&(isolated||((['light','normal'].includes(kind)||kind==='deep'&&text.length<=900&&!work.test(text))&&!needsTools.test(text)))
const version=id=>Number(/(\d+(?:\.\d+)?)/.exec(id)?.[1]||0)
const groqModels={
  flash:['openai/gpt-oss-20b','llama-3.1-8b-instant','openai/gpt-oss-120b','llama-3.3-70b-versatile'],
  pro:['openai/gpt-oss-120b','llama-3.3-70b-versatile','openai/gpt-oss-20b'],
}
// Only these models are known to accept the setting. Others would refuse the whole request.
// Thinking is paid for as output, so pro only thinks long about questions that need it.
const effortFor=(provider,model,mode,kind='deep')=>provider==='groq'&&/^openai\/gpt-oss-/.test(model)?({flash:'low',pro:kind==='deep'?'high':'medium'})[mode]||'':''
// Asks for the real token count at the end of a stream. Mistral sends it by itself and refuses the setting.
const counted=provider=>provider==='mistral'?{}:{stream_options:{include_usage:true}}
const usageOf=row=>row.usage||row.x_groq?.usage
// A sensible fast model when the user has not picked one. Other providers need the user's own choice.
function pick(provider,ids,mode=''){
  if(provider==='gemini'){
    const strong=mode==='pro'?ids.filter(id=>/^gemini-\d+(?:\.\d+)?-pro(?:-preview)?$/.test(id)):[]
    if(strong.length)return strong.sort((a,b)=>/preview/.test(a)-/preview/.test(b)||version(b)-version(a))[0]
    const flash=ids.filter(id=>/^gemini-\d+(?:\.\d+)?-flash(?:-preview)?$/.test(id))
    return flash.sort((a,b)=>/preview/.test(a)-/preview/.test(b)||version(b)-version(a))[0]||''
  }
  if(provider==='groq')return (groqModels[mode]||groqModels.pro).find(id=>ids.includes(id))||''
  if(provider==='local')return ids[0]||''
  return ''
}
// Groq counts its limits per model, so the other model can still answer when one is used up.
const spare=(provider,model,error)=>provider==='groq'&&!error.text&&!error.count&&/\b(?:RPD|TPD|RPM|TPM)\b|per (?:day|minute)/i.test(String(error.message))&&!/too large/i.test(String(error.message))?
  ({'openai/gpt-oss-120b':'openai/gpt-oss-20b','openai/gpt-oss-20b':'openai/gpt-oss-120b'})[model]||'':''
const picked=new Map()
async function modelFor(provider,key,{load=list,now=Date.now,mode=''}={}){
  const slot=provider+'|'+mode
  const old=picked.get(slot)
  if(old&&now()-old.at<3600000)return old.id
  const id=pick(provider,await load(provider,{key}),mode)
  if(id)picked.set(slot,{id,at:now()})
  return id
}
async function* events(body){
  const decoder=new TextDecoder()
  let buffer=''
  for await(const part of body){
    buffer+=decoder.decode(part,{stream:true})
    const lines=buffer.split(/\r?\n/)
    buffer=lines.pop()
    for(const line of lines){
      if(!line.startsWith('data:'))continue
      const data=line.slice(5).trim()
      if(data==='[DONE]')return
      let row
      try{row=JSON.parse(data)}catch{continue}
      yield row
    }
  }
}
// Streams one answer. When the provider stops at its length limit, the same answer is continued.
async function ask({provider,key,model,prompt,format,effort='',signal,onText=()=>{},meter,base,request=fetch,idle=45000}){
  const source=base?{base}:sources[provider]
  let text=''
  for(let round=0;round<3;round++){
    const stop=new AbortController()
    let timer
    const alive=()=>{clearTimeout(timer);timer=setTimeout(()=>stop.abort(Error('timed out')),idle)}
    const messages=[{role:'user',content:prompt}]
    if(round)messages.push({role:'assistant',content:text},{role:'user',content:'Lanjutkan tepat dari kata terakhir. Jangan mengulang dan jangan memberi pengantar.'})
    let finish,usage
    const before=text.length
    alive()
    try{
      const response=await request(source.base+'/chat/completions',{method:'POST',redirect:'error',signal:AbortSignal.any([signal,stop.signal]),
        headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},body:JSON.stringify({model,messages,stream:true,...(provider==='local'&&format?{response_format:format}:{}),...counted(provider),...(effort?{reasoning_effort:effort}:{})})})
      if(!response.ok)throw Error('HTTP '+response.status+' '+(await response.text().catch(()=>'')).slice(0,600))
      for await(const row of events(response.body)){
        alive()
        if(row.error)throw Error('error '+(row.error.code||'')+' '+String(row.error.message||'').slice(0,600))
        usage=usageOf(row)||usage
        const choice=row.choices?.[0]
        const part=choice?.delta?.content
        if(typeof part==='string'&&part){text+=part;onText(part)}
        if(choice?.finish_reason)finish=choice.finish_reason
      }
    }catch(error){
      signal.throwIfAborted()
      throw Object.assign(Error(stop.signal.aborted?'timed out':/^(?:HTTP|error) /.test(error.message)?error.message:'network error '+error.message),{text})
    }finally{
      clearTimeout(timer)
      if(meter&&!meter.exact(usage)&&text.length>before)meter.guess(messages.reduce((n,m)=>n+m.content.length,0)+text.length-before)
    }
    if(!finish)throw Object.assign(Error('stream disconnected'),{text})
    if(finish!=='length'||text.length===before||meter?.over)return {text,finish}
  }
  return {text,finish:'length'}
}
module.exports={ask,spare,events,counted,usageOf,fits,pick,modelFor,effortFor,lanes}
