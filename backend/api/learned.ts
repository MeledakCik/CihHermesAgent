import { betaUser, json } from '../lib/cloud.js'
import { validBatch } from '../lib/learned.js'
import { archive } from '../lib/training.js'

// POST {rows} saves changed lessons and answers with every lesson of this account. An empty list only reads.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(request.method!=='POST')return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request)
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    const raw=await request.text()
    if(raw.length>40000)return json({error:'too_large'},413)
    let data:unknown
    try{data=JSON.parse(raw)}catch{return json({error:'invalid_json'},400)}
    if(!validBatch(data))return json({error:'invalid_lessons'},400)
    return json({data:{rows:await db.learned(auth.user.id,data.rows)}})
  }catch{return json({error:'training_unavailable'},503)}
}
export default {fetch:handler}
