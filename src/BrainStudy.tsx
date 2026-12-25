import {Undo2} from 'lucide-react'

const day=(at:number)=>new Date(at).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const saved=(s:SelfLearning)=>s.account==='on'?s.unsent||!s.syncedAt?'Belum tersimpan ke akun, dicoba lagi otomatis.':'Tersimpan di akunmu '+day(s.syncedAt)+'.':
  s.account==='out'?'Masuk ke akun supaya pelajaran ikut ke laptop lain.':'Hanya di laptop ini, karena “Simpan ke akun” mati di Pengaturan.'
// What Cik Hermes learned by itself: when, why, and a way back for each lesson.
export function BrainStudy({study,change,open}:{study:SelfLearning;change:(op:'enable'|'remove'|'restore',value:string|boolean)=>void;open:(id:string)=>void}){
  const active=study.rows.filter(row=>row.active),gone=study.rows.filter(row=>!row.active)
  return <section className="brain-study" aria-label="Belajar sendiri">
    <label><b>Belajar sendiri</b><input type="checkbox" role="switch" checked={study.enabled} onChange={e=>change('enable',e.target.checked)}/></label>
    <p className="brain-sub">{!study.enabled?'Dimatikan. Pelajaran yang ada tidak dipakai.':study.at?'Terakhir belajar '+day(study.at)+(study.waiting?' · '+study.waiting+' kalimat masih kupikirkan':''):'Mulai belajar dari chat saat laptop nganggur.'}</p>
    {study.enabled&&<p className="brain-sub">{saved(study)}</p>}
    {active.length>0&&<ul>{active.slice(0,30).map(row=><li key={row.id}>
      <button type="button" className="brain-lesson" title={row.why} onClick={()=>open('belajar:'+row.id)}><b>{row.kind==='gaya'?row.said:'“'+row.said+'”'}</b>{row.means&&<span>artinya “{row.means}”</span>}<small>{day(row.at)} · {row.why}</small></button>
      <button type="button" className="brain-drop" aria-label={'Batalkan pelajaran '+row.said} title="Batalkan pelajaran ini" onClick={()=>change('remove',row.id)}><Undo2 size={14}/></button></li>)}</ul>}
    {gone.length>0&&<details><summary><span>Dibatalkan</span><small>{gone.length}</small></summary><ul>{gone.slice(0,30).map(row=><li key={row.id}>
      <div className="brain-lesson"><b>{row.kind==='gaya'?row.said:'“'+row.said+'”'}</b>{row.means&&<span>artinya “{row.means}”</span>}<small>{row.why}</small></div>
      <button type="button" className="brain-again" onClick={()=>change('restore',row.id)}>Pakai lagi</button></li>)}</ul></details>}
  </section>
}
