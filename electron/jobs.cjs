const {safeRead}=require('./work-intent.cjs')
const {terminalIntent}=require('./agent-terminal.cjs')
const {tasks}=require('./workspace-tools.cjs')
const scripts=new Set(['test','check','lint','typecheck','test:unit','test:all','build'])
const shop=['shopCreate','shopLaunch','shopCheck','design.audit']
const shopName=/^toko-sepatu(?:-[a-f0-9]{6})?$/
const git=new Set(['git.status','git.diff','git.log'])
const isShop=keys=>keys.join()===shop.join()
function accepted(keys){
  return Array.isArray(keys)&&keys.length>=2&&keys.length<=6&&keys.every(k=>typeof k==='string')&&
    (isShop(keys)||keys.every(k=>safeRead([k])||git.has(k)||scripts.has(k)))
}
// Never store the prompt, command text, page, terminal output or a user's input.
// Only identifiers with a fixed, audited reconstruction are resumable.
function pack(plan,index,folder='',running=false){
  const keys=plan.steps.map(s=>s.key)
  if(!accepted(keys)||index<0||index>=keys.length)return null
  if(isShop(keys)&&(!index||!shopName.test(folder)))return null
  return {keys,next:index,explicit:plan.steps.map(s=>s.command?.explicit===true),running,
    ...(isShop(keys)?{folder}:{})}
}
function restore(row){
  if(!row||!accepted(row.keys)||!Number.isInteger(row.next)||row.next<0||row.next>=row.keys.length)return
  const {keys,next}=row
  if(isShop(keys)){
    if(!next||!shopName.test(row.folder))return
    // The localhost server dies with the application. Recreate the preview, never the file.
    return {resume:1,folder:row.folder,steps:keys.map(key=>({key,kind:key==='design.audit'?'local':'shop'}))}
  }
  const steps=keys.map((key,i)=>{
    if(!scripts.has(key))return {key,kind:'local'}
    return {key,kind:'script',command:{...terminalIntent('npm run '+key),explicit:row.explicit?.[i]===true}}
  })
  return {steps,resume:next,uncertain:row.running===true&&scripts.has(keys[next])}
}
function describe(row){
  const plan=restore(row)
  if(!plan)return null
  const labels=plan.steps.map(s=>tasks[s.key]?.[0]||({shopCreate:'Buat toko',shopLaunch:'Pratinjau',shopCheck:'Uji katalog'})[s.key]||'npm '+s.key)
  return {next:plan.resume,labels,uncertain:!!plan.uncertain}
}
async function projectPlan(text,folder){
  const m=/^(?:tolong |coba |bantu )?(?:kenali|pelajari|pahami|analisis|audit|tinjau|cek menyeluruh|jelajahi) (?:proyek|project|repo)(?: ini| saya)?(?: dari awal| secara menyeluruh)?[.!?]?$/i.exec(text.trim())
  if(!m)return
  const files=await require('node:fs/promises').readdir(folder,{withFileTypes:true})
  const keys=['project.files','project.structure']
  if(files.some(f=>f.name==='package.json'&&f.isFile()))keys.push('project.packages','project.scripts','project.tests')
  if(files.some(f=>f.name==='.git'&&f.isDirectory()))keys.push('git.status')
  else keys.push('cli.versions')
  return {steps:keys.map(key=>({key,kind:'local'}))}
}
function planningRequest(prompt){
  const match=/^(?:(?:tolong|coba) )?(?:susun(?:kan)?|buat(?:kan)?) rencana (?:untuk |kerja )?(.{5,1200})$/iu.exec(prompt.trim())
  if(!match||!/\b(proyek|repo|repositori|kode|git|skrip|node|berkas|file|dependensi|project)\b/i.test(match[1]))return null
  return match[1]
}
function planningPrompt(goal){
  return 'Susun rencana pemeriksaan proyek tanpa mengakses alat atau file. Jawab hanya CIK_PLAN diikuti array JSON berisi 2–5 ID berbeda sesuai tujuan. Pilih dari '+
    Object.keys(tasks).filter(key=>safeRead([key])||git.has(key)).map(key=>key+'='+tasks[key][0]).join(', ')+
    '. Jangan tambahkan langkah di luar tujuan. Jika tidak cocok, jawab SKIP.\nTujuan: '+goal
}
function proposedPlan(text){
  const m=/^CIK_PLAN\s*(\[[^\n\r]{2,200}\])$/.exec(text.trim())
  if(!m)return null
  try{
    const keys=JSON.parse(m[1])
    if(!accepted(keys)||keys.length>5||new Set(keys).size!==keys.length||keys.some(k=>!safeRead([k])&&!git.has(k)))return null
    return {steps:keys.map(key=>({kind:'local',key}))}
  }catch{return null}
}
module.exports={pack,restore,describe,projectPlan,planningRequest,planningPrompt,proposedPlan}
