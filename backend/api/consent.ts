import { betaUser, json } from '../lib/cloud.js'
import { archive, consentVersion } from '../lib/training.js'
import { validExample } from '../lib/knowledge.js'

// GET reads the choice, POST {granted,version} changes it, PUT {examples} adds examples while consent is active.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(!['GET','POST','PUT'].includes(request.method))return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request)
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    if(request.method==='GET')return json({data:{...await db.consent(auth.user.id),current:consentVersion}})
    const raw=await request.text()
    if(raw.length>40000)return json({error:'too_large'},413)
    let data:{granted?:unknown,version?:unknown,examples?:unknown}|null
    try{data=JSON.parse(raw)}catch{return json({error:'invalid_json'},400)}
    if(request.method==='PUT'){
      const examples=data?.examples
      if(!Array.isArray(examples)||examples.length>50||!examples.every(validExample))return json({error:'invalid_examples'},400)
      if(!(await db.consent(auth.user.id)).granted)return json({error:'consent_required'},403)
      return json({data:{saved:await db.addExamples(auth.user.id,examples)}})
    }
    if(typeof data?.granted!=='boolean')return json({error:'invalid_consent'},400)
    if(data.granted&&data.version!==consentVersion)return json({error:'policy_changed'},409)
    await db.setConsent(auth.user.id,data.granted)
    return json({data:{...await db.consent(auth.user.id),current:consentVersion}})
  }catch{return json({error:'training_unavailable'},503)}
}
export default {fetch:handler}
