import { betaUser, json } from '../lib/cloud.js'
import { archive } from '../lib/training.js'
import { validReport } from '../lib/reports.js'

// The session proves that a real user sends this. The account itself is not stored with the report.
async function handler(request:Request){
  if(request.method==='OPTIONS')return json({},204)
  if(request.method!=='POST')return json({error:'method_not_allowed'},405)
  try{
    const auth=await betaUser(request,'errors')
    if(auth instanceof Response)return auth
    const db=archive()
    if(!db)return json({error:'training_not_configured'},503)
    const raw=await request.text()
    if(raw.length>10000)return json({error:'too_large'},413)
    let data:{reports?:unknown}|null
    try{data=JSON.parse(raw)}catch{return json({error:'invalid_json'},400)}
    const reports=data?.reports
    if(!Array.isArray(reports)||!reports.length||reports.length>10||!reports.every(validReport))return json({error:'invalid_reports'},400)
    await db.saveReports(reports)
    return json({data:{saved:reports.length}})
  }catch{return json({error:'reports_unavailable'},503)}
}
export default {fetch:handler}
