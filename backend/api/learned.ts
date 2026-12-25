import { betaUser, json, readJson, serve } from '../lib/cloud.js'
import { validBatch } from '../lib/learned.js'
import { archive } from '../lib/training.js'

// POST {rows} saves changed lessons and answers with every lesson of this account. An empty list only reads.
async function handler(request:Request){
  if(request.method!=='POST')return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request,'heavy')
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    const sent=await readJson(request,40000)
    if(sent instanceof Response)return sent
    const data=sent.value
    if(!validBatch(data))return json({error:'invalid_lessons'},400)
    return json({data:{rows:await db.learned(auth.user.id,data.rows)}})
  }catch{return json({error:'training_unavailable'},503)}
}
export default {fetch:serve(handler)}
