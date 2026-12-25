// Discord through the official bot gateway. Only direct messages to the bot are requested, so no privileged intent is
// needed. https://docs.discord.com/developers/events/gateway
const {split}=require('./connect-telegram.cjs')
const API='https://discord.com/api/v10',GATEWAY='wss://gateway.discord.gg'
const QUERY='/?v=10&encoding=json',DIRECT_MESSAGES=1<<12
const refused=text=>Object.assign(Error(text),{refused:true})
const TOKEN='Token ditolak Discord. Klik Reset Token di halaman Bot, lalu sambungkan lagi.'

function clean(value){
  const token=String(value||'').trim().replace(/^Bot\s+/i,'')
  if(!/^[\w-]{20,40}\.[\w-]{5,10}\.[\w-]{25,60}$/.test(token))throw Error('Token Discord tidak lengkap. Salin token dari halaman Bot di Discord Developer Portal.')
  return token
}
async function call(token,method,path,body,{request=globalThis.fetch,signal}={}){
  let response
  try{
    response=await request(API+path,{method,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000),
      headers:{authorization:'Bot '+token,'user-agent':'DiscordBot (https://depupstudio.com, 1.0)',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})
  }catch{signal?.throwIfAborted();throw Error('Discord tidak dapat dihubungi. Periksa koneksi internet.')}
  if(response.status===401)throw refused(TOKEN)
  const data=response.status===204?null:await response.json().catch(()=>null)
  if(response.status===429)throw Object.assign(Error('Discord meminta jeda sebentar.'),{retry:Math.min(120,Number(data?.retry_after)||5)})
  if(!response.ok)throw Error('Discord menjawab dengan error '+response.status+'.')
  return data
}
async function check(token,options){
  const app=await call(token,'GET','/applications/@me',null,options)
  return {name:String(app.bot?.username||app.name).slice(0,60),link:'https://discord.com/oauth2/authorize?client_id='+encodeURIComponent(app.id)+'&scope=bot&permissions=0'}
}
function open({token,onMessage,onPress,onState,request=globalThis.fetch,Socket=globalThis.WebSocket,later=setTimeout}){
  const stop=new AbortController(),{signal}=stop
  let socket,beat,retry,seq=null,session=null,resumeAt='',failures=0
  const api=(method,path,body)=>call(token,method,path,body,{request,signal})
  async function send(chat,text,{buttons=[]}={}){
    let last
    const parts=split(text,1900)
    for(const [i,part] of parts.entries()){
      const body={content:part,allowed_mentions:{parse:[]},
        ...(buttons.length&&i===parts.length-1?{components:[{type:1,components:buttons.map((b,n)=>({type:2,style:n?2:1,label:b.text.slice(0,80),custom_id:b.data}))}]}:{})}
      last=await api('POST','/channels/'+encodeURIComponent(chat)+'/messages',body).catch(async error=>{
        if(!error.retry)throw error
        await new Promise(resolve=>later(resolve,error.retry*1000));return api('POST','/channels/'+encodeURIComponent(chat)+'/messages',body)
      })
    }
    return String(last?.id||'')
  }
  function dispatch(type,d){
    if(type==='READY'){session=d.session_id;resumeAt=/^wss:\/\/[\w.-]+\.discord\.gg\/?$/.test(d.resume_gateway_url||'')?d.resume_gateway_url.replace(/\/$/,''):''}
    if(type==='READY'||type==='RESUMED'){failures=0;onState('on')}
    if(type==='MESSAGE_CREATE'&&!d.guild_id&&!d.author?.bot)onMessage({from:String(d.author.id),name:String(d.author.global_name||d.author.username||'Tanpa nama').slice(0,60),chat:String(d.channel_id),
      text:String(d.content||''),at:Date.parse(d.timestamp)||Date.now(),replyTo:String(d.message_reference?.message_id||'')})
    if(type==='INTERACTION_CREATE'&&d.type===3&&!d.guild_id&&d.user){
      void api('POST','/interactions/'+encodeURIComponent(d.id)+'/'+encodeURIComponent(d.token)+'/callback',{type:6}).catch(()=>{})
      onPress({from:String(d.user.id),chat:String(d.channel_id),data:String(d.data?.custom_id||'')})
    }
  }
  function connect(){
    if(signal.aborted)return
    const mine=socket=new Socket((session&&resumeAt||GATEWAY)+QUERY)
    let answered=true,over=false
    const say=(op,d)=>{if(mine.readyState===1)mine.send(JSON.stringify({op,d}))}
    const pulse=()=>{
      // No answer to the last heartbeat means a dead line, which Discord wants closed and resumed.
      if(!answered)return end(4000)
      answered=false;say(1,seq)
    }
    const end=(code,reason='')=>{
      if(over)return
      over=true;clearInterval(beat);clearTimeout(beat)
      try{mine.close(4000)}catch{/* already closed */}
      if(signal.aborted)return
      if(code===4004)return onState('refused',TOKEN)
      if([4010,4011,4012,4013,4014].includes(code))return onState('refused','Discord menolak sambungan ini (kode '+code+').')
      if([4007,4009].includes(code)){session=null;seq=null}
      onState('retry',reason||'Sambungan Discord terputus.')
      retry=later(connect,Math.min(60000,1000*2**failures++))
    }
    mine.addEventListener('message',event=>{
      if(over)return
      let row
      try{row=JSON.parse(event.data)}catch{return}
      if(typeof row.s==='number')seq=row.s
      if(row.op===10){
        const every=Math.max(5000,Number(row.d?.heartbeat_interval)||41250)
        beat=setTimeout(()=>{pulse();if(!over)beat=setInterval(pulse,every)},every*Math.random())
        if(session)say(6,{token,session_id:session,seq})
        else say(2,{token,intents:DIRECT_MESSAGES,properties:{os:'windows',browser:'cik-hermes',device:'cik-hermes'}})
      }
      else if(row.op===11)answered=true
      else if(row.op===1)say(1,seq)
      else if(row.op===7)end(4000)
      else if(row.op===9){if(!row.d){session=null;seq=null}end(4000)}
      else if(row.op===0)dispatch(row.t,row.d||{})
    })
    mine.addEventListener('close',event=>end(event.code))
    mine.addEventListener('error',()=>end(0,'Discord tidak dapat dihubungi. Periksa koneksi internet.'))
  }
  connect()
  return {send,close(){stop.abort();clearTimeout(retry);clearTimeout(beat);clearInterval(beat);try{socket?.close(1000)}catch{/* already closed */}}}
}
module.exports={id:'discord',name:'Discord',clean,check,open}
