import { betaUser, json } from '../lib/cloud.js'
import { validVotes } from '../lib/shared.js'
import { archive } from '../lib/training.js'

// GET reads what enough accounts agree on. POST {votes} adds this account's own counts while its permission is on.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request)
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    if(request.method==='GET')return json({data:{routes:await db.sharedRoutes()}})
    const raw=await request.text()
    if(raw.length>20000)return json({error:'too_large'},413)
    let data:unknown
    try{data=JSON.parse(raw)}catch{return json({error:'invalid_json'},400)}
    if(!validVotes(data))return json({error:'invalid_votes'},400)
    if(!(await db.consent(auth.user.id)).granted)return json({error:'consent_required'},403)
    return json({data:{saved:await db.saveVotes(auth.user.id,data.votes)}})
  }catch{return json({error:'training_unavailable'},503)}
}
export default {fetch:handler}
