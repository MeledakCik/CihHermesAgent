import { betaUser, json, readJson, serve } from '../lib/cloud.js'
import { overflow } from '../lib/overflow.js'
import { archive, projectKey, validate } from '../lib/training.js'

async function handler(request:Request){
  if(!['POST','DELETE'].includes(request.method))return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request,request.method==='DELETE'?'remove':'heavy')
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    if(request.method==='DELETE'){
      const params=new URL(request.url).searchParams
      const project=params.get('project')
      if(params.get('all')==='1'){
        const {error}=await auth.supabase.from('cloud_lessons').delete().eq('user_id',auth.user.id)
        if(error)return json({error:'training_unavailable'},503)
        await overflow()?.clear(auth.user.id)
        await db.clearAll(auth.user.id)
        return json({data:{deleted:true}})
      }
      if(!projectKey(project))return json({error:'project_required'},400)
      await db.clear(auth.user.id,project)
      return json({data:{deleted:true}})
    }
    const sent=await readJson(request,60000)
    if(sent instanceof Response)return sent
    const data=sent.value
    if(!validate(data))return json({error:'invalid_training'},400)
    return json({data:await db.sync(auth.user.id,data)})
  }catch(error){
    if((error as Error)?.message==='quota_exceeded')return json({error:'quota_exceeded'},409)
    return json({error:'training_unavailable'},503)}
}
export default {fetch:serve(handler)}
