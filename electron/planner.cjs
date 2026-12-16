const jobs=require('./jobs.cjs')
const tools=require('./workspace-tools.cjs')
const {nativeIntent,stepIn}=require('./native-control.cjs')
const {quickIntent}=require('./quick-actions.cjs')
const {terminalIntent}=require('./agent-terminal.cjs')
const {parseRemote}=require('./remote-actions.cjs')
const {split,quoteError}=require('./command-parts.cjs')
const labels={
  ...Object.fromEntries(Object.entries(tools.tasks).map(([key,[label]])=>[key,label])),
  test:'Uji proyek',check:'Periksa kode',build:'Build proyek',lint:'Periksa lint',typecheck:'Periksa tipe',
  'test:all':'Jalankan semua tes','test:unit':'Jalankan tes unit',
  openApp:'Buka aplikasi',apps:'Daftar jendela',focus:'Fokuskan aplikasi',activity:'Periksa jendela aktif',
  list:'Daftar tab kerja',select:'Pilih tab kerja',scroll:'Gulir Browser kerja',
  windowsType:'Isi kolom Windows',windowsClick:'Klik di Windows',windowsList:'Baca kontrol Windows',
  chromeType:'Isi kolom Chrome',chromeClick:'Klik di Chrome',chromeList:'Baca kontrol Chrome',
  chromeScroll:'Gulir halaman Chrome',windowsScroll:'Gulir jendela Windows',chromeTab:'Pilih tab Chrome',
  komputerBuka:'Buka aplikasi',komputerLihat:'Lihat jendela',komputerKlik:'Klik',komputerKetik:'Isi kolom',komputerGulir:'Gulir',
  shopCreate:'Buat proyek toko sepatu',shopLaunch:'Jalankan pratinjau lokal',shopCheck:'Uji katalog dan keranjang'
}
const modes=new Set(['pending','active','done','stopped','failed'])
function cleanRows(rows,closed=false){
  const computer=Array.isArray(rows)&&rows.length>0&&rows.every(row=>/^komputer/.test(row?.key))
  if(!Array.isArray(rows)||!computer&&(rows.length<2||rows.length>6)||rows.length>40||rows.some(row=>!Object.hasOwn(labels,row?.key)||!modes.has(row.state)))return []
  return rows.map(({key,state,explicit})=>({key,label:labels[key],state:closed&&state==='active'?'stopped':state,...(explicit===true?{explicit:true}:{})}))
}
function local(key){return {kind:'local',key}}
function step(text,app='',opening=false){
  const open=quickIntent(text)
  if(open?.op==='open')return {kind:'open',key:'openApp',open}
  const native=stepIn(text,app)
  if(native&&opening)native.opening=true
  if(native){
    if(native.error)return {error:native.error}
    return {kind:'native',key:(native.app==='chrome'?'chrome':'windows')+native.action[0].toUpperCase()+native.action.slice(1),native}
  }
  const command=terminalIntent(text)
  if(command)return {kind:'script',key:command.name,command}
  const remote=parseRemote(text)
  if(remote&&['apps','focus','activity','select','list','scroll'].includes(remote.op))return {kind:'remote',key:remote.op,remote}
  const ids=tools.parseSteps(text)
  if(ids?.length===1)return local(ids[0])
}
const malformed='Ada langkah yang belum dikenali. Gunakan dua hingga enam perintah lengkap dan pisahkan dengan “lalu”.'
function planIntent(value){
  const text=String(value||'').trim().replace(/^(?:(?:tolong|coba|silakan)\s+)+/i,'')
  const explicit=/^(?:rencana|jalankan langkah|planner)\s*:\s*/i
  const privateInput=/(?:^|[\s;,→])(?:ketik(?:kan|in)?\b|tulisin\b|isi(?:kan)? (?:kolom|kotak|field)|tulis(?:kan)?\s+["“])/i.test(text)
  if(text.length>6000)return explicit.test(text)||privateInput?{error:malformed,masked:privateInput}:null
  const body=text.replace(explicit,'').replace(/[.!?]$/,'')
  if(/^(?:cek|analisis|periksa|lihat|tinjau) (?:kesiapan|kondisi|struktur) (?:proyek|project)(?: ini)?$/i.test(body))
    return {steps:['project.files','project.scripts','cli.versions'].map(local)}
  if(/^(?:cek|tinjau|ringkas) perubahan (?:proyek|kode|git)(?: ini)?$/i.test(body))
    return {steps:['git.status','git.diff','git.log'].map(local)}
  if(/^(?:cek|audit|tinjau) (?:desain|tampilan) (?:halaman|web)(?: ini| aktif)?$/i.test(body))
    return {steps:['browser.summary','design.audit'].map(local)}
  if(/^(?:uji|tes|siapkan) (?:proyek|project)(?: ini)? (?:sebelum rilis|untuk rilis|sampai build)$/i.test(body))
    return {steps:['periksa proyek','uji proyek','build proyek'].map(text=>step(text))}
  if(/^(?:buat(?:kan)?|bikin(?:kan)?) (?:contoh |demo )?(?:web(?:site)?|situs) toko sepatu(?: modern)?(?: (?:sampai|hingga) (?:bisa )?(?:dijalankan|jalan|running|di-?preview|preview|dipratinjau))?$/i.test(body))
    return {steps:['shopCreate','shopLaunch','shopCheck','design.audit'].map(key=>key==='design.audit'?local(key):{key,kind:'shop'})}
  if(!explicit.test(text)&&!/(?:\b(?:lalu|kemudian|terus|setelah itu|dan lanjutkan dengan)\b|;|→)/i.test(body))return null
  if(/^(?:buat(?:kan)?|simpan)\s+tool\b/i.test(body))return null
  const parts=split(body)
  if(!parts)return explicit.test(text)||privateInput||/^(?:lihat kontrol|klik|tekan|cek cli|jalankan|npm|daftar file)\b/i.test(body)?{error:quoteError,masked:privateInput}:null
  if(parts.length===1&&!explicit.test(text))return null
  const opens=parts.map(part=>{const open=quickIntent(part);return open?.op==='open'?open.name:''})
  const named=parts.map((part,i)=>{
    const before=opens.slice(0,i+1).filter(Boolean).pop()
    if(before)return before
    // The app may be named once, at the end: “klik tujuh lalu klik kali di kalkulator”.
    const own=parts.slice(i).map(p=>/\b(?:di|pada)\s+(?:(?:aplikasi|jendela|app)\s+)?(?!(?:kolom|kotak|field|tombol)\b)([\p{L}\d _.-]{2,40})$/iu.exec(p.replace(/[.?!]$/,''))?.[1]).find(Boolean)
    return own||''
  })
  const first=step(parts[0],named[0])
  if(!first&&!explicit.test(text)&&!privateInput&&!parts.slice(1).some(p=>nativeIntent(p)?.action==='type'))return null
  if(parts.length<2||parts.length>6)return {error:malformed,masked:privateInput}
  const steps=parts.map((part,i)=>step(part,named[i],!!opens[i-1]))
  const masked=privateInput||steps.some(s=>s?.native?.action==='type')
  if(steps.some(s=>!s||s.error||!Object.hasOwn(labels,s.key)))return {error:steps.find(s=>s?.error)?.error||malformed,masked}
  if(steps.some((s,i)=>s.native?.action==='tab'&&steps.slice(i+1).some(next=>next.native?.app==='chrome'&&['type','click'].includes(next.native.action))))
    return {error:'Pilih tab terlebih dahulu, lalu periksa kontrol di tab aktif.',masked}
  return {steps,masked}
}
// Only fixed operation keys enter learning. Never serialize arguments, addresses, text or program names.
function history(rows=[]){
  const known=rows.filter(row=>Array.isArray(row?.keys)&&row.keys.length>=2&&row.keys.length<=6&&row.keys.every(key=>Object.hasOwn(labels,key))&&Number.isInteger(row.failed)&&row.failed>=-1&&row.failed<row.keys.length).slice(-30)
  const items=new Map()
  for(const {keys,failed} of known){
    const name=keys.join('|')
    const old=items.get(name)||{keys,attempts:0,passed:0}
    items.delete(name)
    items.set(name,{...old,attempts:old.attempts+1,passed:old.passed+Number(failed===-1),failed,labels:keys.map(k=>labels[k])})
  }
  return {total:known.length,passed:known.filter(x=>x.failed===-1).length,items:[...items.values()].reverse()}
}
const pending=new Map()
function pause(id,value){
  const control=pending.get(id)
  if(!control||typeof value!=='boolean')return false
  control.set(value)
  return true
}
async function runPlan(plan,ctx){
  if(plan.error)throw Error(plan.error)
  const {steps}=plan
  const {id,signal,emit,learning,valid}=ctx
  const rows=cleanRows(steps.map(s=>({key:s.key,state:'pending',explicit:s.command?.explicit})))
  if(!rows.length)throw Error(malformed)
  const keys=rows.map(r=>r.key)
  const past=ctx.smart?await learning.planHistory(keys):null
  const hint=past?(past.failed<0?'Pernah berhasil '+past.passed+' kali':'Cek ulang · '+labels[keys[past.failed]]):''
  let paused=false,resume,index=plan.resume||0
  for(let i=0;i<index;i++)rows[i].state='done'
  const persist=async(running=false)=>{
    if(!ctx.persist)return
    const job=jobs.pack(plan,index,ctx.shopName?.(),running)
    if(job)await ctx.persist(job)
    check()
  }
  const results=plan.resume?['Melanjutkan dari langkah '+(index+1)+'. Hasil sebelumnya tetap di chat asal.']:[]
  const render=()=>emit({rows:cleanRows(rows),paused,hint,partial:results.join('\n\n')})
  const check=()=>{
    signal.throwIfAborted()
    if(!valid())throw Error('Proyek, akun, atau mode berubah. Rencana dihentikan.')
  }
  check()
  if(!ctx.agent){
    render()
    return 'Rencana siap. Pilih mode Agent dan kirim kembali untuk menjalankannya.'
  }
  const release=()=>{resume?.();resume=null}
  async function boundary(){
    check()
    while(paused){
      await new Promise(resolve=>{resume=resolve})
      check()
    }
  }
  pending.set(id,{set(value){paused=value;if(!value)release();render()}})
  signal.addEventListener('abort',release,{once:true})
  let record=false,failed=-1
  try{
    render()
    if(!('resume' in plan)&&past&&past.failed>=0&&steps[past.failed].kind==='script'){
      index=past.failed
      await ctx.preflight?.(steps[index])
      index=0
    }
    await persist()
    for(;index<steps.length;index++){
      await boundary()
      
      rows[index].state='active';render()
      const step=steps[index]
      const answer=await ctx.execute(step,boundary,()=>persist(true))
      check()
      if(answer.stop){
        rows[index].state='stopped'
        return [...results,answer.text,index+1<steps.length?'Langkah selanjutnya tidak dijalankan.':''].filter(Boolean).join('\n\n')
      }
      if(answer.text)results.push(answer.text)
      rows[index].state='done';render()
      if(index+1<steps.length){
        const next=jobs.pack(plan,index+1,ctx.shopName?.())
        if(next)await ctx.persist?.(next)
      }else await ctx.finished?.()
    }
    record=true
    if(tools.validSteps(keys))await learning.observe(keys).catch(()=>{})
    return results.join('\n\n')||'Semua langkah selesai.'
  }catch(error){
    if(index<rows.length){
      const stopped=signal.aborted||!valid()
      rows[index].state=stopped?'stopped':'failed'
      if(!stopped){record=true;failed=index}
    }
    throw error
  }finally{
    pending.delete(id)
    signal.removeEventListener('abort',release)
    paused=false;render()
    if(record&&!signal.aborted)await learning.recordPlan(keys,failed).catch(()=>{})
    ctx.dispose?.()
  }
}
module.exports={canPause:id=>pending.has(id),planIntent,cleanRows,runPlan,history,pause,split}
