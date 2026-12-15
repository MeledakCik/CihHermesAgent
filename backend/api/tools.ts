import { betaUser, json } from '../lib/cloud.js'
import { archive, projectKey } from '../lib/training.js'
import { validToolSet } from '../lib/tools.js'
import { catalog } from '../lib/catalog.js'

type Switch={id:string,enabled:boolean}
// POST saves tool definitions, results and practice scores of one project. GET reads them back for the check in the app.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request)
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    // The catalog is public to signed-in users. A tool switched off in either database is off.
    const shared=async()=>{
      const {data,error}=await auth.supabase.from('tool_catalog').select('id, enabled')
      const here=error?[]:(data||[]) as Switch[]
      let there=await db.listCatalog()
      // The first request after an update fills the list. A tool someone switched off stays off.
      if(catalog.some(t=>!there.some(r=>r.id===t.id))){await db.seedCatalog();there=await db.listCatalog()}
      const rows=[...new Set([...here,...there].map(r=>r.id))].map(id=>({id,enabled:![...here,...there].some(r=>r.id===id&&r.enabled===false)}))
      return {catalog:rows,stores:{supabase:here.length,turso:there.length}}
    }
    if(request.method==='GET'){
      const project=new URL(request.url).searchParams.get('project')
      if(!projectKey(project))return json({error:'project_required'},400)
      return json({data:{storage:'turso',...await db.listTools(auth.user.id,project),...await shared()}})
    }
    const raw=await request.text()
    if(raw.length>250_000)return json({error:'too_large'},413)
    let data:unknown
    try{data=JSON.parse(raw)}catch{return json({error:'invalid_json'},400)}
    if(!validToolSet(data))return json({error:'invalid_tools'},400)
    await db.saveTools(auth.user.id,data)
    return json({data:{storage:'turso',...await shared()}})
  }catch(error){
    if((error as Error)?.message==='quota_exceeded')return json({error:'quota_exceeded'},409)
    return json({error:'training_unavailable'},503)
  }
}
export default {fetch:handler}
