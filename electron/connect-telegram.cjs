// Telegram through the official Bot API with long polling, so the laptop needs no public address.
// The token is part of every address. Errors are therefore written here and never carry the address.
const {setTimeout:sleep}=require('node:timers/promises')
const HOST='https://api.telegram.org/bot'
const refused=text=>Object.assign(Error(text),{refused:true})

function clean(value){
  const token=String(value||'').trim()
  if(!/^\d{6,12}:[\w-]{30,60}$/.test(token))throw Error('Token Telegram tidak lengkap. Salin seluruh baris token dari @BotFather.')
  return token
}
async function call(token,method,body,{request=globalThis.fetch,signal,wait=20000}={}){
  let response
  try{
    response=await request(HOST+token+'/'+method,{method:'POST',redirect:'error',headers:{'content-type':'application/json'},body:JSON.stringify(body||{}),
      signal:signal?AbortSignal.any([signal,AbortSignal.timeout(wait)]):AbortSignal.timeout(wait)})
  }catch{signal?.throwIfAborted();throw Error('Telegram tidak dapat dihubungi. Periksa koneksi internet.')}
  const data=await response.json().catch(()=>({}))
  if(data.ok)return data.result
  if([401,404].includes(response.status))throw refused('Token ditolak Telegram. Buat token baru di @BotFather, lalu sambungkan lagi.')
  if(response.status===409)throw refused('Bot ini sedang dipakai program lain. Buat bot khusus untuk Cik Hermes di @BotFather.')
  if(response.status===429)throw Object.assign(Error('Telegram meminta jeda sebentar.'),{retry:Math.min(120,Number(data.parameters?.retry_after)||5)})
  throw Error('Telegram menjawab dengan error '+response.status+'.')
}
async function check(token,options){
  const me=await call(token,'getMe',{},options)
  return {name:'@'+me.username,link:'https://t.me/'+me.username}
}
const person=from=>[from?.first_name,from?.last_name].filter(Boolean).join(' ').slice(0,60)||'Tanpa nama'

function open({token,cursor=0,saveCursor,onMessage,onPress,onState,request=globalThis.fetch,pause=sleep}){
  const stop=new AbortController(),{signal}=stop
  const api=(method,body,more)=>call(token,method,body,{request,signal,...more})
  async function send(chat,text,{buttons=[]}={}){
    let last
    const parts=split(text,4000)
    for(const [i,part] of parts.entries()){
      const body={chat_id:chat,text:part,link_preview_options:{is_disabled:true},
        ...(buttons.length&&i===parts.length-1?{reply_markup:{inline_keyboard:[buttons.map(b=>({text:b.text,callback_data:b.data}))]}}:{})}
      last=await api('sendMessage',body).catch(async error=>{
        if(!error.retry)throw error
        await pause(error.retry*1000,undefined,{signal});return api('sendMessage',body)
      })
    }
    return String(last?.message_id||'')
  }
  async function take(update){
    if(update.callback_query){
      const q=update.callback_query
      await api('answerCallbackQuery',{callback_query_id:q.id}).catch(()=>{})
      if(q.message?.chat?.type==='private')onPress({from:String(q.from.id),chat:String(q.message.chat.id),data:String(q.data||'')})
      return
    }
    const m=update.message
    if(!m||m.from?.is_bot||m.chat?.type!=='private')return
    onMessage({from:String(m.from.id),name:person(m.from),chat:String(m.chat.id),text:typeof m.text==='string'?m.text:'',at:m.date*1000,replyTo:m.reply_to_message?String(m.reply_to_message.message_id):''})
  }
  void (async()=>{
    // The first look returns at once, so the page can say “Tersambung” without waiting for a message.
    let failures=0,timeout=0
    while(!signal.aborted){
      try{
        const updates=await api('getUpdates',{offset:cursor,timeout,allowed_updates:['message','callback_query']},{wait:65000})
        failures=0;timeout=50;onState('on')
        if(!updates.length)continue
        // Marked as read before anything runs, so a crash can never carry out the same message twice.
        cursor=updates.at(-1).update_id+1
        await saveCursor(cursor)
        for(const update of updates)await take(update)
      }catch(error){
        if(signal.aborted)return
        if(error.refused){onState('refused',error.message);return}
        onState('retry',error.message)
        await pause(error.retry?error.retry*1000:Math.min(60000,1000*2**failures++),undefined,{signal}).catch(()=>{})
      }
    }
  })()
  return {send,close:()=>stop.abort()}
}
// Long text is cut at a line or a space.
function split(text,size){
  let rest=String(text||'').trim()||'(kosong)'
  const parts=[]
  while(rest.length>size){
    let at=rest.lastIndexOf('\n',size)
    if(at<size/2)at=rest.lastIndexOf(' ',size)
    if(at<size/2)at=size
    parts.push(rest.slice(0,at));rest=rest.slice(at).trim()
  }
  return [...parts,rest].filter(Boolean)
}
module.exports={id:'telegram',name:'Telegram',clean,check,open,split}
