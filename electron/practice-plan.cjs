// The practice runner only accepts these local exercises. No model-provided code or URLs.
const exercises=[
  {id:'note',title:'Isi formulir',detail:'Pilih dokumen, ketik, lalu periksa hasil simpan.'},
  {id:'tabs',title:'Pilih tab',detail:'Temukan dashboard di antara alamat yang mirip.'},
  {id:'timeline',title:'Baca linimasa',detail:'Tunggu data muncul dan abaikan tugas tersembunyi.'},
  {id:'retry',title:'Pulihkan halaman',detail:'Coba lagi saat gagal dan verifikasi kondisi kosong.'}
]
const reasons={control:'Kontrol tidak ditemukan',state:'Hasil belum sesuai',timeout:'Halaman belum siap',window:'Jendela latihan bermasalah'}
const validId=id=>exercises.some(x=>x.id===id)
const limit=20
function record(prior,results,at){
  if(!Array.isArray(results)||!results.length||results.length>exercises.length||new Set(results.map(r=>r.id)).size!==results.length)throw Error('Hasil latihan tidak valid.')
  const entries=results.map(({id,ok,ms,reason})=>{
    if(!validId(id)||typeof ok!=='boolean'||!Number.isFinite(ms)||ms<0)throw Error('Hasil latihan tidak valid.')
    return {id,ok,ms:Math.min(60000,Math.round(ms)),...(!ok?{reason:Object.hasOwn(reasons,reason)?reason:'state'}:{})}
  })
  return [{at,entries},...(prior||[])].slice(0,limit)
}
function overview(history=[]){
  const cases=exercises.map(item=>{
    const runs=history.flatMap(h=>h.entries.filter(e=>e.id===item.id))
    const last=runs[0]
    return {...item,attempts:runs.length,passed:runs.filter(r=>r.ok).length,last:last?.ok??null,ms:last?.ms??null,issue:reasons[last?.reason]||''}
  })
  return {cases,total:history.length,limit,at:history[0]?.at||0}
}
function plan(history,mode){
  const cases=overview(history).cases
  if(!['all','weak'].includes(mode))throw Error('Mode latihan tidak tersedia.')
  // Prioritize recent failures, then unseen tasks, then the lowest pass rate.
  const priority=x=>x.last===false?-2:x.last===null?-1:x.passed/x.attempts
  return cases.filter(x=>mode==='all'||x.last===false).sort((a,b)=>priority(a)-priority(b)).map(x=>x.id)
}
function describe(results,saved){
  const passed=results.filter(r=>r.ok).length
  const rows=results.map(r=>'- '+exercises.find(x=>x.id===r.id).title+' · '+(r.ok?'Lulus':reasons[r.reason]||reasons.state))
  return (passed===results.length?'Latihan komputer lulus':'Latihan komputer perlu diulang')+' · **'+passed+'/'+results.length+'**\n\n'+rows.join('\n')+
    '\n\nSimulasi lokal tanpa akun atau situs asli. '+(saved?'Hasil tersimpan di Pengaturan → Training.':'Hasil tidak disimpan.')
}
module.exports={exercises,overview,plan,record,describe}
