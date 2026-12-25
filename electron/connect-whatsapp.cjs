// WhatsApp through Meta's official Cloud API, for customers only: orders never come in this way.
// Meta delivers messages to a public HTTPS address of the owner, which passes them on to this port on this computer.
const http=require('node:http')
const {createHmac,randomBytes,timingSafeEqual}=require('node:crypto')
const {split}=require('./connect-telegram.cjs')
const API='https://graph.facebook.com/v27.0/',PORT=8788,PATH='/whatsapp',BODY=3_000_000,DAY=86400000
const refused=text=>Object.assign(Error(text),{refused:true})
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y)}

function clean(value,old){
  const [token,phoneId,secret]=['token','phoneId','secret'].map(k=>String(value?.[k]||'').trim())
  if(!/^[A-Za-z0-9_-]{40,600}$/.test(token))throw Error('Token akses WhatsApp tidak lengkap. Salin token system user dari Meta Business Settings.')
  if(!/^\d{6,25}$/.test(phoneId))throw Error('Phone number ID hanya berisi angka. Ini bukan nomor WhatsApp-mu, lihat di halaman API Setup.')
  if(!/^[a-f0-9]{32}$/i.test(secret))throw Error('App secret terdiri dari 32 huruf dan angka. Lihat di App settings → Basic.')
  return {token,phoneId,secret,verify:old?.phoneId===phoneId&&old.verify||randomBytes(18).toString('hex')}
}
async function call({token},path,body,{request=globalThis.fetch,signal}={}){
  let response
  try{
    response=await request(API+path,{method:body?'POST':'GET',redirect:'error',headers:{authorization:'Bearer '+token,...(body?{'content-type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000)})
  }catch{signal?.throwIfAborted();throw Error('WhatsApp tidak dapat dihubungi. Periksa koneksi internet.')}
  const data=await response.json().catch(()=>({}))
  if(response.ok&&!data.error)return data
  const code=Number(data.error?.code)
  if(response.status===401||[0,190].includes(code))throw refused('Token WhatsApp ditolak atau sudah kedaluwarsa. Buat token baru, lalu sambungkan lagi.')
  if(code===131047)throw Error('Sudah lewat 24 jam sejak pesan terakhir pelanggan, jadi WhatsApp tidak mengizinkan balasan biasa.')
  if(code===131030)throw Error('Nomor uji Meta hanya bisa mengirim ke nomor yang sudah didaftarkan.')
  if([130429,131056].includes(code))throw Object.assign(Error('WhatsApp meminta jeda sebentar.'),{retry:6})
  throw Error('WhatsApp menjawab dengan error '+(code||response.status)+'.')
}
async function check(config,options){
  const data=await call(config,config.phoneId+'?fields=display_phone_number,verified_name',null,options)
  return {name:[data.verified_name,data.display_phone_number].filter(Boolean).join(' · ').slice(0,80)||config.phoneId,link:''}
}
// Only text messages to this business number. The account id is used when Meta leaves the phone number out.
function messagesOf(data,phoneId){
  const rows=[]
  for(const entry of Array.isArray(data?.entry)?data.entry:[])for(const {field,value} of Array.isArray(entry?.changes)?entry.changes:[]){
    if(field!=='messages'||String(value?.metadata?.phone_number_id)!==phoneId)continue
    for(const m of Array.isArray(value.messages)?value.messages:[]){
      const from=String(m.from||m.from_user_id||'')
      if(!/^[\w.]{5,160}$/.test(from)||m.group_id||m.type==='reaction')continue
      const who=(value.contacts||[]).find(c=>[c.wa_id,c.user_id].includes(from))
      rows.push({key:String(m.id||''),from,chat:from,name:String(who?.profile?.name||'Tanpa nama').slice(0,60),text:m.type==='text'?String(m.text?.body||''):'',at:Number(m.timestamp)*1000||Date.now(),replyTo:''})
    }
  }
  return rows
}
function open({token:config,port=PORT,onMessage,onState,request=globalThis.fetch,now=Date.now,later=setTimeout}){
  const stop=new AbortController(),{signal}=stop,seen=new Set()
  let server,retry
  async function send(chat,text){
    let last=''
    for(const part of split(text,4000)){
      const body={messaging_product:'whatsapp',recipient_type:'individual',...(/^\d+$/.test(chat)?{to:chat}:{recipient:chat}),type:'text',text:{preview_url:false,body:part}}
      const go=()=>call(config,config.phoneId+'/messages',body,{request,signal})
      const result=await go().catch(async error=>{
        if(error.refused)onState('refused',error.message)
        if(!error.retry)throw error
        await new Promise(resolve=>later(resolve,error.retry*1000));return go()
      })
      last=String(result.messages?.[0]?.id||'')
    }
    return last
  }
  const reply=(res,status,text='')=>{res.writeHead(status,{'content-type':'text/plain; charset=utf-8','x-content-type-options':'nosniff',connection:'close'});res.end(text)}
  function handle(req,res){
    const url=new URL(req.url,'http://localhost')
    if(url.pathname!==PATH)return reply(res,404)
    if(req.method==='GET'){
      const challenge=url.searchParams.get('hub.challenge')||''
      return url.searchParams.get('hub.mode')==='subscribe'&&same(url.searchParams.get('hub.verify_token')||'',config.verify)&&/^[\w-]{1,200}$/.test(challenge)?reply(res,200,challenge):reply(res,403)
    }
    if(req.method!=='POST')return reply(res,405)
    const parts=[]
    let size=0
    req.on('data',part=>{size+=part.length;if(size>BODY)req.destroy();else parts.push(part)})
    req.on('error',()=>{})
    req.on('end',()=>{
      const raw=Buffer.concat(parts)
      // Anybody can find the address. Only Meta can sign with the app secret.
      if(!same(req.headers['x-hub-signature-256']||'','sha256='+createHmac('sha256',config.secret).update(raw).digest('hex')))return reply(res,403)
      let data
      try{data=JSON.parse(raw)}catch{return reply(res,400)}
      reply(res,200)
      for(const m of messagesOf(data,config.phoneId)){
        // Meta repeats a delivery that it is unsure about, for up to seven days.
        if(!m.key||seen.has(m.key)||now()-m.at>DAY)continue
        seen.add(m.key);if(seen.size>5000)seen.delete(seen.keys().next().value)
        onMessage(m)
      }
    })
  }
  function listen(){
    if(signal.aborted)return
    server=http.createServer((req,res)=>{try{handle(req,res)}catch{reply(res,400)}})
    server.requestTimeout=15000;server.maxConnections=100
    server.once('error',()=>{onState('retry','Port '+port+' sedang dipakai program lain.');retry=later(listen,30000)})
    server.listen(port,'127.0.0.1',()=>onState('on'))
  }
  listen()
  return {send,close(){stop.abort();clearTimeout(retry);server?.close();server?.closeAllConnections?.()}}
}
module.exports={id:'whatsapp',name:'WhatsApp Business',customersOnly:true,clean,check,open,messagesOf,PORT,PATH,hook:config=>({port:PORT,path:PATH,verify:config.verify})}
