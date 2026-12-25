import { archive } from './training.js'

// Counters live in Turso so every server instance sees the same number. Owners are stored as a keyed hash.
export const limits={
  api:{max:600,window:600_000},
  remove:{max:20,window:3_600_000},
  errors:{max:24,window:86_400_000},
  // Saving a whole project or lesson list. The app does this every few minutes at most.
  heavy:{max:240,window:600_000},
} as const
export type Bucket=keyof typeof limits

type Row={started:number,hits:number}
function counter(size:number){
  const rows=new Map<string,Row>()
  return (key:string,max:number,window:number,now=Date.now())=>{
    let row=rows.get(key)
    if(!row||row.started<=now-window){
      rows.delete(key)
      if(rows.size>=size)rows.delete(rows.keys().next().value!)
      rows.set(key,row={started:now,hits:0})
    }
    row.hits++
    return row.hits>max?Math.max(1,Math.ceil((row.started+window-now)/1000)):0
  }
}
const local=counter(5000)
const addresses=counter(5000)

// Runs before the token is checked. The address stays in memory only and is never stored.
export function addressWait(request:Request,now?:number){
  const ip=request.headers.get('x-real-ip')
  return ip?addresses(ip.slice(0,64),300,60_000,now):0
}
// Seconds to wait, or 0 when the request may continue.
export async function userWait(user:string,bucket:Bucket){
  const {max,window}=limits[bucket]
  const quick=local(bucket+'/'+user,max,window)
  if(quick)return quick
  // A storage outage must not lock people out. The in-memory counter still applies.
  return await archive()?.hit(user,bucket,max,window).catch(()=>0)??0
}
