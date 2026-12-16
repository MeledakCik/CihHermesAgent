// The person's own Depup account (depup.cloud). Sign-in happens in their normal browser with OAuth, PKCE and a loopback
// address. The tokens stay encrypted on this laptop, go only to depup.cloud, and are never shown to a model.
const http=require('node:http')
const {createHash,randomBytes}=require('node:crypto')
const {setTimeout:sleep}=require('node:timers/promises')

const ORIGIN='https://depup.cloud',RESOURCE=ORIGIN+'/api/mcp'
const page=text=>'<!doctype html><meta charset="utf-8"><title>Cik Hermes</title><body style="font:16px system-ui;display:grid;place-items:center;height:90vh;text-align:center"><p>'+text+'</p>'
const plain=(text,max=300)=>String(text??'').replace(/[`*_<>[\]|]/g,'').replace(/\s+/g,' ').trim().slice(0,max)
const offline=error=>Error('Depup tidak dapat dihubungi. Periksa koneksi internet.',{cause:error})
const signIn=text=>Object.assign(Error(text),{setup:true})

function createDepup({read,write,open,request=globalThis.fetch,now=Date.now,wait=5*60000,pause=sleep}){
  let store,access,flow,refreshing
  const load=async()=>store??=await read().catch(()=>null)||{}
  const save=async next=>{await write(next);store=next}
  async function status(){
    await load()
    return {connected:!!store.refresh,expired:!!store.expired,waiting:!!flow}
  }
  async function post(path,body,json){
    const response=await request(ORIGIN+path,{method:'POST',redirect:'error',signal:AbortSignal.timeout(20000),
      ...(json?{headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{body:new URLSearchParams(body)})}).catch(error=>{throw offline(error)})
    const data=await response.json().catch(()=>({}))
    if(!response.ok)throw Object.assign(Error('Depup menolak login'+(data.error_description?': '+plain(data.error_description,160):' (kode '+response.status+').')),{code:data.error})
    return data
  }
  const keep=data=>{access={token:data.access_token,until:now()+(Number(data.expires_in)||3600)*1000-60000}}
  async function connect({signal}={}){
    await load();signal?.throwIfAborted()
    flow?.cancel()
    const verifier=randomBytes(48).toString('base64url'),state=randomBytes(24).toString('base64url')
    const server=http.createServer(),mine={}
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)})
    const redirect='http://127.0.0.1:'+server.address().port+'/depup'
    let timer
    const code=new Promise((resolve,reject)=>{
      mine.cancel=()=>reject(Error('Login Depup dibatalkan.'))
      timer=setTimeout(()=>reject(Error('Login Depup belum selesai dalam 5 menit. Coba lagi.')),wait)
      server.on('request',(incoming,reply)=>{
        const url=new URL(incoming.url,redirect),query=url.searchParams
        // The issuer is checked too, so an answer from another server is never used here.
        if(url.pathname!=='/depup'||query.get('state')!==state||query.has('iss')&&query.get('iss')!==ORIGIN){reply.writeHead(404);return reply.end()}
        const ok=query.get('code')
        reply.writeHead(200,{'content-type':'text/html; charset=utf-8',connection:'close'})
        reply.end(page(ok?'Akun Depup tersambung. Kembali ke Cik Hermes, tab ini boleh ditutup.':'Login dibatalkan. Tab ini boleh ditutup.'))
        if(ok)resolve(ok);else reject(Error('Izin Depup ditolak, jadi akun belum tersambung.'))
      })
    })
    code.catch(()=>{})
    flow=mine
    signal?.addEventListener('abort',mine.cancel,{once:true})
    try{
      // Depup wants the exact return address, so each sign-in registers the port it uses.
      const {client_id:client}=await post('/api/mcp/oauth/register',{client_name:'Cik Hermes',redirect_uris:[redirect],token_endpoint_auth_method:'none'},true)
      if(typeof client!=='string'||!client)throw Error('Depup tidak memberi ID aplikasi. Coba lagi.')
      await open(ORIGIN+'/connect/authorize?'+new URLSearchParams({client_id:client,redirect_uri:redirect,response_type:'code',scope:'sites',state,resource:RESOURCE,
        code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256'}))
      const data=await post('/api/mcp/oauth/token',{grant_type:'authorization_code',code:await code,redirect_uri:redirect,code_verifier:verifier,client_id:client,resource:RESOURCE})
      if(!data.refresh_token||!data.access_token)throw Error('Depup tidak memberi izin lengkap. Coba sambungkan lagi.')
      keep(data)
      await save({client,refresh:data.refresh_token})
    }finally{
      clearTimeout(timer);server.close();server.closeAllConnections?.();signal?.removeEventListener('abort',mine.cancel)
      if(flow===mine)flow=null
    }
    return status()
  }
  async function renew(){
    const {client,refresh}=store
    const data=await post('/api/mcp/oauth/token',{grant_type:'refresh_token',refresh_token:refresh,client_id:client}).catch(async error=>{
      if(!['invalid_grant','invalid_client'].includes(error.code))throw error
      access=null
      // A sign-in that finished meanwhile is not thrown away.
      if(store.refresh===refresh)await save({expired:true})
      throw signIn('Izin Depup sudah berakhir atau dicabut. Sambungkan lagi akunnya.')
    })
    // Disconnected while waiting: the new token is not kept.
    if(store.refresh!==refresh)throw signIn('Akun Depup sudah diputuskan.')
    keep(data)
    if(data.refresh_token)await save({client,refresh:data.refresh_token})
  }
  async function token(){
    await load()
    if(!store.refresh)throw signIn('Akun Depup belum tersambung.')
    if(!access||access.until<=now())await (refreshing??=renew().finally(()=>{refreshing=null}))
    return access.token
  }
  // One call to Depup's own connector. Returns its structured result.
  async function call(name,args={},{signal,timeout=60000}={}){
    for(let attempt=0,renewed=false;;attempt++){
      const key=await token()
      signal?.throwIfAborted()
      const response=await request(RESOURCE,{method:'POST',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(timeout)]):AbortSignal.timeout(timeout),
        headers:{authorization:'Bearer '+key,'content-type':'application/json',accept:'application/json, text/event-stream'},
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}).catch(error=>{signal?.throwIfAborted();throw Object.assign(offline(error),{unsure:true})})
      if(response.status===401&&!renewed){renewed=true;access=null;continue}
      if(response.status===413)throw Error('Kiriman terlalu besar untuk Depup.')
      if(response.status===429)throw Error('Depup sedang membatasi permintaan. Coba lagi beberapa menit lagi.')
      const data=await response.json().catch(()=>null)
      if(!response.ok||!data)throw Object.assign(Error('Depup menjawab dengan error '+response.status+(data?.error_description?': '+plain(data.error_description,160):'')+'.'),{unsure:response.status>=500})
      const result=data.result,text=(result?.content||[]).map(part=>part?.text||'').join('\n')
      if(data.error||!result||result.isError){
        // Depup handles one upload at a time per account. Nothing was changed, so trying again is safe.
        if(/masih (?:diproses|berjalan)/i.test(text)&&attempt<9){await pause(2000,undefined,{signal});continue}
        throw Error(plain(data.error?.message||text||'Depup tidak dapat menjalankan langkah ini.',400))
      }
      return result.structuredContent||{}
    }
  }
  return {status,connect,call,
    cancel(){flow?.cancel()},
    async disconnect(){await load();flow?.cancel();access=null;await save({});return status()}}
}
module.exports={createDepup,ORIGIN,plain}
