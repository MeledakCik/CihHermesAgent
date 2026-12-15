// node scripts/exercise-choose-live.cjs [--fresh] [--only=1,4] [--out=file]
// Asks the Groq model connected in the app for its first tool call. Tools never run. The key stays in memory:
// the encrypted settings are copied to a temporary profile so the open app is left alone, and the copy is deleted.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
if(!process.versions.electron){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cikharmes-choose-'))
  try{process.exitCode=require('node:child_process').spawnSync(require('electron'),[__filename,...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,CIKHARMES_CHOOSE:tmp}}).status??1}
  finally{fs.rmSync(tmp,{force:true,recursive:true,maxRetries:8,retryDelay:250})}
  return
}
const {app,safeStorage}=require('electron')
const toolLane=require('../electron/tool-lane.cjs')
const fastLane=require('../electron/fast-lane.cjs')
const toolkit=require('../electron/toolkit.cjs')
const {cases,route,right}=require('./exercise-choose.cjs')
const flag=name=>process.argv.find(arg=>arg.startsWith('--'+name+'='))?.slice(name.length+3)
const from=path.join(app.getPath('appData'),'cikharmes-agent')
const tmp=process.env.CIKHARMES_CHOOSE
for(const name of ['settings.secure','Local State'])fs.copyFileSync(path.join(from,name),path.join(tmp,name))
app.setPath('userData',tmp)
app.on('window-all-closed',()=>{})
app.whenReady().then(async()=>{
  await safeStorage.isAsyncEncryptionAvailable()
  const settings=JSON.parse((await safeStorage.decryptStringAsync(fs.readFileSync(path.join(tmp,'settings.secure')))).result)
  fs.rmSync(path.join(tmp,'settings.secure'))
  const key=settings.apiKeys?.groq
  if(!key)throw Error('Groq belum tersambung di aplikasi.')
  const model=flag('model')||await fastLane.modelFor('groq',key,{mode:'pro'})
  console.log('Model:',model)
  const only=flag('only')?.split(',').map(Number),rows=[]
  for(const [i,[text,want]] of cases.entries()){
    if(only&&!only.includes(i+1))continue
    const r=route(text)
    if(!r.offered){rows.push({n:i+1,text,want,got:r.got,by:r.by,ok:right(want,r.got)});continue}
    const row={n:i+1,text,want,by:'model',got:'tanpa tool'}
    const prompt='Anda adalah asisten desktop Cik Hermes.\n\nWaktu di laptop pengguna sekarang: '+new Date().toLocaleString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})+'.\n\nPermintaan pengguna:\n'+text
    try{
      await toolLane.run({provider:'groq',key,model,prompt,asked:text,agent:true,signal:AbortSignal.timeout(400000),
        use:async(id,args)=>{
          row.got=id;row.args=args
          if(toolkit.tools.has(id)&&!toolkit.validArgs(id,args))row.bad=true
          throw Object.assign(Error('cukup'),{fatal:true})
        }})
    }catch(error){if(error.message!=='cukup')row.got='galat: '+(/\((TP[MD]|RP[MD])\)[^"]*/.exec(error.message)?.[0]||error.message).slice(0,200)}
    row.ok=right(want,row.got)&&!row.bad||want==='pengingat'&&row.got==='pengingat.buat'
    rows.push(row)
    console.log((row.ok?'ok   ':'SALAH')+' '+String(row.n).padStart(2)+' '+want+' -> '+row.got+(row.args?' '+JSON.stringify(row.args).slice(0,160):'')+(row.bad?' ARGUMEN SALAH':'')+' | '+text)
    if(/per day|TPD/i.test(row.got))break
  }
  console.log(rows.filter(r=>r.ok).length+' benar dari '+rows.length+' ('+rows.filter(r=>r.by==='model').length+' lewat model)')
  if(flag('out'))fs.writeFileSync(flag('out'),JSON.stringify(rows,null,1))
}).catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>app.exit(process.exitCode||0))
