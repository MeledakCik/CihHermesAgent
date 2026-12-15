// The person's own Google account: sign-in in the normal browser, tokens kept encrypted on this laptop. Follows
// Google's flow for desktop apps: a loopback address, PKCE and a state value. Requests only go to Google.
const http=require('node:http')
const {createHash,randomBytes}=require('node:crypto')

const SCOPES={calendar:'https://www.googleapis.com/auth/calendar.events',mail:'https://www.googleapis.com/auth/gmail.readonly',send:'https://www.googleapis.com/auth/gmail.send'}
const AUTH='https://accounts.google.com/o/oauth2/v2/auth',TOKEN='https://oauth2.googleapis.com/token',REVOKE='https://oauth2.googleapis.com/revoke'
const APIS=/^https:\/\/(?:www\.googleapis\.com\/calendar\/v3|gmail\.googleapis\.com\/gmail\/v1)\//
const page=text=>'<!doctype html><meta charset="utf-8"><title>Cik Hermes</title><body style="font:16px system-ui;display:grid;place-items:center;height:90vh;text-align:center"><p>'+text+'</p>'
// The file Google Cloud offers for a “Desktop app” client.
function parseClient(text){
  let data
  try{data=JSON.parse(text)}catch{throw Error('File ini bukan JSON dari Google Cloud.')}
  if(data?.web)throw Error('Jenis client-nya “Web application”. Buat lagi dengan jenis **Desktop app**, lalu unduh filenya.')
  const {client_id:id,client_secret:secret}=data?.installed||{}
  if(!/^[\w-]{10,120}\.apps\.googleusercontent\.com$/.test(id||''))throw Error('File ini bukan client OAuth jenis Desktop app.')
  return {id,secret:typeof secret==='string'?secret.slice(0,200):''}
}
function createGoogle({read,write,open,request=globalThis.fetch,now=Date.now,wait=5*60000}){
  let store,access,flow
  const load=async()=>store??=await read().catch(()=>null)||{}
  const save=async next=>{await write(next);store=next}
  const has=name=>!!store?.refresh&&(store.scopes||[]).includes(SCOPES[name])
  async function status(){
    await load()
    return {client:!!store.client,connected:!!store.refresh,expired:!!store.expired,waiting:!!flow,calendar:has('calendar'),mail:has('mail'),send:has('send')}
  }
  async function tokens(body){
    const response=await request(TOKEN,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),body:new URLSearchParams({client_id:store.client.id,...(store.client.secret?{client_secret:store.client.secret}:{}),...body})}).catch(()=>{throw Error('Google tidak dapat dihubungi. Periksa koneksi internet.')})
    const data=await response.json().catch(()=>({}))
    if(!response.ok)throw Object.assign(Error('Google menolak login'+(data.error?' ('+String(data.error).slice(0,60)+')':'')+'.'),{code:data.error})
    return data
  }
  async function connect(){
    await load()
    if(!store.client)throw Error('Masukkan dulu file client dari Google Cloud.')
    flow?.cancel()
    const verifier=randomBytes(48).toString('base64url'),state=randomBytes(24).toString('base64url')
    const server=http.createServer()
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
    const redirect='http://127.0.0.1:'+server.address().port
    let timer
    const mine={}
    const code=new Promise((resolve,reject)=>{
      mine.cancel=()=>reject(Error('Login Google dibatalkan.'))
      timer=setTimeout(()=>reject(Error('Login Google belum selesai dalam 5 menit. Coba lagi.')),wait)
      server.on('request',(incoming,reply)=>{
        const url=new URL(incoming.url,redirect)
        if(url.pathname!=='/'||url.searchParams.get('state')!==state){reply.writeHead(404);return reply.end()}
        const ok=url.searchParams.get('code')
        reply.writeHead(200,{'content-type':'text/html; charset=utf-8',connection:'close'})
        reply.end(page(ok?'Akun Google tersambung. Kembali ke Cik Hermes, tab ini boleh ditutup.':'Login dibatalkan. Tab ini boleh ditutup.'))
        if(ok)resolve(ok);else reject(Error(url.searchParams.get('error')==='access_denied'?'Izin Google ditolak, jadi akun belum tersambung.':'Login Google gagal.'))
      })
    })
    code.catch(()=>{})
    flow=mine
    try{
      await open(AUTH+'?'+new URLSearchParams({client_id:store.client.id,redirect_uri:redirect,response_type:'code',scope:Object.values(SCOPES).join(' '),state,
        code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',access_type:'offline',prompt:'consent'}))
      const data=await tokens({grant_type:'authorization_code',code:await code,code_verifier:verifier,redirect_uri:redirect})
      if(!data.refresh_token)throw Error('Google tidak memberi izin jangka panjang. Coba sambungkan lagi.')
      access={token:data.access_token,until:now()+(Number(data.expires_in)||3600)*1000-60000}
      // The person may untick a permission, so only what Google really granted is kept.
      await save({client:store.client,refresh:data.refresh_token,scopes:String(data.scope||'').split(' ').filter(s=>Object.values(SCOPES).includes(s))})
    }finally{clearTimeout(timer);server.close();server.closeAllConnections?.();if(flow===mine)flow=null}
    return status()
  }
  async function token(){
    await load()
    if(!store.refresh)throw Object.assign(Error('Akun Google belum tersambung. Buka **Pengaturan → Akun & model → Google**.'),{setup:true})
    if(access&&access.until>now())return access.token
    const data=await tokens({grant_type:'refresh_token',refresh_token:store.refresh}).catch(async error=>{
      if(error.code!=='invalid_grant')throw error
      await save({client:store.client,expired:true})
      throw Object.assign(Error('Izin Google sudah berakhir. Sambungkan lagi di **Pengaturan → Akun & model → Google**.'),{setup:true})
    })
    access={token:data.access_token,until:now()+(Number(data.expires_in)||3600)*1000-60000}
    return access.token
  }
  async function api(need,url,{method='GET',body,signal}={}){
    if(!APIS.test(url))throw Error('Alamat Google tidak dikenal.')
    const key=await token()
    if(!has(need))throw Object.assign(Error('Izin '+({calendar:'kalender',mail:'membaca email',send:'mengirim email'})[need]+' belum diberikan. Sambungkan lagi akun Google di Pengaturan dan centang izin itu.'),{setup:true})
    const response=await request(url,{method,redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(20000)]):AbortSignal.timeout(20000),
      headers:{authorization:'Bearer '+key,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}).catch(error=>{signal?.throwIfAborted();throw Error('Google tidak dapat dihubungi. Periksa koneksi internet.',{cause:error})})
    if(response.status===401)access=null
    if(!response.ok){
      const reason=await response.text().catch(()=>'')
      if(/accessNotConfigured|SERVICE_DISABLED/.test(reason))throw Object.assign(Error((need==='calendar'?'Google Calendar API':'Gmail API')+' belum diaktifkan di proyek Google Cloud kamu.'),{setup:true})
      throw Error('Google menjawab dengan error '+response.status+'. Coba lagi sebentar.')
    }
    return response.json()
  }
  return {status,connect,api,
    cancel(){flow?.cancel()},
    async importClient(text){await load();const client=parseClient(text);access=null;await save({client});return status()},
    async disconnect(){
      await load();flow?.cancel()
      const old=store.refresh
      access=null;await save({client:store.client})
      if(old)await request(REVOKE,{method:'POST',signal:AbortSignal.timeout(10000),body:new URLSearchParams({token:old})}).catch(()=>{})
      return status()
    }}
}
module.exports={createGoogle,parseClient,SCOPES}
