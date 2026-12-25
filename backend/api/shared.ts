import { betaUser, json, readJson, serve } from '../lib/cloud.js'
import { validChoice, validVotes } from '../lib/shared.js'
import { archive } from '../lib/training.js'

// GET reads what enough accounts agree on, and this account's own choice. POST {on} sets that choice; off deletes its
// counts. POST {votes} adds its counts, only while the choice is on.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request,request.method==='POST'?'heavy':'api')
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    if(request.method==='GET')return json({data:{routes:await db.sharedRoutes(),on:await db.sharing(auth.user.id)}})
    const sent=await readJson(request,20000)
    if(sent instanceof Response)return sent
    const data=sent.value
    if(validChoice(data)){
      await db.setSharing(auth.user.id,data.on)
      return json({data:{on:data.on}})
    }
    if(!validVotes(data))return json({error:'invalid_votes'},400)
    if(!await db.sharing(auth.user.id))return json({error:'sharing_off'},403)
    return json({data:{saved:await db.saveVotes(auth.user.id,data.votes)}})
  }catch{return json({error:'training_unavailable'},503)}
}
export default {fetch:serve(handler)}
