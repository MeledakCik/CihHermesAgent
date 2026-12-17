import { betaUser, json } from '../lib/cloud.js'
import { archive } from '../lib/training.js'

type Row={id:string,title:string,keys:string[],answer:string,enabled:boolean}
// Supabase holds the text to edit and Turso a second copy. An answer switched off in either one is off.
export const merge=(here:Row[],there:Row[])=>[...new Map([...there,...here].map(r=>[r.id,r])).values()].map(r=>({...r,enabled:![...here,...there].some(x=>x.id===r.id&&x.enabled===false)}))
// What Cik Hermes knows about itself, for every signed-in app. Read only, and the same for everyone.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json(null,204)
  if(request.method!=='GET')return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request)
    if(auth instanceof Response)return auth
    const second=async()=>{
      const db=archive()
      if(!db)return []
      const rows=await db.listBase()
      if(rows.length)return rows
      await db.seedBase()
      return db.listBase()
    }
    const [here,there]=await Promise.all([
      Promise.resolve(auth.supabase.from('base_knowledge').select('id, title, keys, answer, enabled').limit(200)).then(({data,error})=>error?[]:(data||[]) as Row[],()=>[] as Row[]),
      second().catch(()=>[] as Row[]),
    ])
    if(!here.length&&!there.length)return json({error:'base_unavailable'},503)
    return json({data:merge(here,there)})
  }catch{
    return json({error:'base_unavailable'},503)
  }
}
export default {fetch:handler}
