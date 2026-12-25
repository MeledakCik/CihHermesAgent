import { archive } from './training.js'

// What is written down about an attack: a day, a kind and a keyed code that changes every day. Never an address,
// a token, an account name or the content of a request. Rows are removed after signalDays.
export const signalKinds=['token','burst','account','size','origin'] as const
export type Signal=typeof signalKinds[number]
export const signalDays=30

const uuid=/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const part=(text:string)=>{try{return JSON.parse(Buffer.from(text,'base64url').toString('utf8')) as Record<string,unknown>}catch{return null}}
// Junk is refused here, before it costs a call to the session service. This proves nothing about the signature:
// a token of the right shape is still checked by Supabase on every request.
export function tokenState(token:string,now=Date.now()):'check'|'expired'|'bad'{
  if(token.length>8000||!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token))return 'bad'
  const [head,body]=token.split('.').map(part)
  if(!head||!body||typeof head.alg!=='string'||!/^(?:[HREP]S\d{3}|EdDSA)$/.test(head.alg))return 'bad'
  if(typeof body.sub!=='string'||!uuid.test(body.sub)||typeof body.exp!=='number')return 'bad'
  return body.exp*1000<now-60_000?'expired':'check'
}

const address=(request:Request)=>(request.headers.get('x-real-ip')||'').slice(0,64)
// Forged tokens from one address, counted in memory. An expired token is normal after a laptop wakes up and is not counted.
export const strikes={max:40,window:600_000,block:900_000,size:5000}
const seen=new Map<string,{started:number,hits:number,until:number}>()
export function blockedFor(request:Request,now=Date.now()){
  const until=seen.get(address(request))?.until||0
  return until>now?Math.ceil((until-now)/1000):0
}
export async function strike(request:Request,now=Date.now()){
  const ip=address(request)
  if(!ip)return
  let row=seen.get(ip)
  if(!row||row.started<=now-strikes.window&&row.until<=now){
    seen.delete(ip)
    if(seen.size>=strikes.size)seen.delete(seen.keys().next().value!)
    seen.set(ip,row={started:now,hits:0,until:0})
  }
  if(++row.hits>=strikes.max&&!row.until){
    row.until=now+strikes.block
  }
  await signal('token',ip,now)
}

// One write per kind and source in ten minutes on each server, so an attack cannot turn this log into its own load.
const written=new Map<string,number>()
export async function signal(kind:Signal,source:string,now=Date.now()){
  if(!source)return
  const key=kind+'/'+source
  if((written.get(key)||0)>now-600_000)return
  written.delete(key)
  if(written.size>=5000)written.delete(written.keys().next().value!)
  written.set(key,now)
  await archive()?.saveSignal(kind,source,now).catch(()=>{})
}
export const signalFrom=(kind:Signal,request:Request)=>signal(kind,address(request))
