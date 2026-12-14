// Local specialists produce typed findings. The reviewer only combines the returned evidence.
const brain=require('./brain.cjs')
const {scan}=require('./project-scan.cjs')
const {workflow}=require('./workspace-tools.cjs')
const path=require('node:path')
const tasks=new Map([['project','Evaluasi proyek'],['inventory','Inventaris subfolder'],['readiness','Kesiapan pengujian']])
const roles=['Pemetaan','Analisis','Tinjauan']
const code=/\.(?:[cm]?[jt]sx?|py|cs|go|rs|java|kt|php|vue|rb|cpp|swift)$/i
const test=/(?:^|\/)(?:__tests__|tests?|spec)(?:\/|[_.-])|(?:\.|_|-)(?:test|spec)s?\./i
function parse(text){
  const m=/^(?:(?:tolong|coba) )?(antrekan |jadwalkan )?(evaluasi proyek|inventaris subfolder|kesiapan pengujian|tinjau pengujian)(?: ini)?( di latar belakang)?(?: (?:dalam )?(5|15|60) menit(?: lagi)?)?[.!]?$/i.exec(text.trim())
  if(!m)return
  const job=m[2].toLowerCase(),kind=job==='evaluasi proyek'?'project':job==='inventaris subfolder'?'inventory':'readiness'
  return {kind,delay:Number(m[4]||0),queued:!!(m[1]||m[3]||m[4])}
}
function brief(names){
  const groups=new Map()
  for(const name of names){
    const key=path.extname(name).toLowerCase()
    const ext=/^\.[a-z0-9]{1,10}$/.test(key)?key:'lainnya'
    groups.set(ext,(groups.get(ext)||0)+1)
  }
  return [...groups].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,6).map(([k,n])=>k+' × '+n).join(', ')||'Tidak ada file terdeteksi.'
}
function samples(names){
  const source=names.filter(n=>code.test(n))
  return {code:source.length,tests:source.filter(n=>test.test(n)).length}
}
async function readiness(scope,ctx){
  const config=scope.names.filter(n=>/^(?:vitest|jest|playwright|cypress)\.config\.[a-z]+$|^(?:pytest\.ini|tox\.ini|phpunit\.xml|go\.mod|Cargo\.toml)$/i.test(n)).length
  let scripts=0,notice=''
  if(scope.names.includes('package.json')){
    try{
      const [row]=await workflow(['project.tests'],ctx)
      if(!row.text.startsWith('Tidak ada'))scripts=row.text.split('\n').length
    }catch(error){
      if(error.code!=='CH_INVALID_MANIFEST')throw error
      notice='Periksa JSON di package.json sebelum menjalankan skrip.'
    }
  }
  return {scripts,notice,label:config+' konfigurasi pengujian atau proyek · '+scripts+(scripts>=40?'+':'')+' skrip pemeriksaan npm'}
}
function review(kind,scope,types,counts,checks){
  const {tests,code}=counts
  const details=[scope.names.length+' file · '+scope.folders+' subfolder'+(scope.partial?' · hasil sebagian':''),
    checks?.label||types,code+' file kode · '+tests+' nama cocok dengan pola tes']
  const next=scope.partial?'Batas pemindaian atau akses folder membatasi hasil.':kind==='inventory'?'Gunakan “daftar file .js termasuk subfolder” untuk melihat jalur file JavaScript.':
    checks?.notice||(checks?.scripts?'Tinjau skrip di package.json sebelum menguji proyek.':tests?'Periksa cara menjalankan tes di panduan proyek.':'Belum ditemukan nama tes yang lazim. Periksa konfigurasi pengujian.')
  return {kind,details,next,partial:scope.partial}
}
async function evaluate(ctx,previous,save=async()=>{}){
  const kind=ctx.kind||'project'
  if(!tasks.has(kind))throw Error('Tugas tidak dikenal.')
  if(kind==='project')return brain.evaluate(ctx,previous,save)
  const check=()=>{ctx.signal.throwIfAborted();if(!ctx.valid())throw Error('Sesi berubah.')}
  const phase=async i=>{
    check()
    ctx.activity?.(roles[i]+' · '+(i+1)+'/3','agent')
    if(i>0)await save({completed:i})
  }
  await phase(0)
  const scope=await scan(ctx)
  await phase(1)
  const checks=kind==='readiness'?await readiness(scope,ctx):undefined
  const types=brief(scope.names),counts=samples(scope.names)
  await phase(2)
  check()
  return review(kind,scope,types,counts,checks)
}
function render(report){
  if(!report.kind||report.kind==='project')return brain.reportText(report)
  return '**'+tasks.get(report.kind)+'**\n\n'+report.details.map((text,i)=>'**'+roles[i]+'** · '+text).join('\n\n')+'\n\n'+report.next+'\n\n'+(report.kind==='readiness'?'Pemeriksaan nama file dan konfigurasi.':'Berdasarkan nama file.')+' Tidak ada skrip yang dijalankan.'
}
module.exports={tasks,parse,evaluate,render,roles,brief,samples}
