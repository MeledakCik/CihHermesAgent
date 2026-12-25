import {useEffect,useState} from 'react'
import {Cloud,RefreshCw} from 'lucide-react'
import {PrivacyPolicy} from './Privacy'

export function ProjectSync(){
  const [data,setData]=useState<TrainingData>()
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
  const [policy,setPolicy]=useState(false)
  useEffect(()=>{
    let mounted=true
    const refresh=async()=>{
      try{
        const next=await window.hermes.trainingPanel()
        if(mounted){setData(next);setFailed(false)}
      }catch{if(mounted)setFailed(true)}
    }
    if(!busy)void refresh()
    const timer=setInterval(()=>{if(!busy)void refresh()},7000)
    return ()=>{mounted=false;clearInterval(timer)}
  },[busy])
  async function update(op:string,value?:boolean){
    setBusy(true)
    try{setData(await window.hermes.trainingPanel(op,value));setFailed(false)}
    catch{setFailed(true)}finally{setBusy(false)}
  }
  const state=!data?'Memeriksa…':!data.cloud?'Hanya di perangkat ini':data.status==='local'?'Masuk untuk menyinkronkan':
    data.status==='waitlist'?'Menunggu akses akun':data.status==='suspended'?'Akses ditangguhkan':data.status==='expired'?'Silakan masuk kembali':
    data.status==='offline'||data.archiveStatus==='pending'||data.toolSync.store==='pending'||data.toolSync.store==='missing'?'Tertunda · akan dicoba lagi':data.status==='syncing'||data.archiveStatus==='syncing'||data.toolSync.store==='syncing'||busy?'Menyinkronkan…':
    data.lastSync?'Sinkron terakhir '+new Date(data.lastSync).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Menunggu koneksi'
  return <section className="settings-card simple-sync">
    <div className="sync-heading"><Cloud size={18}/><b>Data proyek</b><span role="status">{failed?'Belum bisa menyimpan pengaturan':state}</span>
      {data?.cloud&&data.status!=='local'&&<button className="icon-button" disabled={busy||data.status==='syncing'} aria-label="Sinkronkan sekarang" onClick={()=>void update('sync')}><RefreshCw size={15}/></button>}</div>
    {data&&<>
      <div><div><b>Simpan ke akun</b><p>Aktif otomatis setelah masuk. Tool, skor latihan dan statistik ikut tersimpan. Sandi, API key, isi chat dan isi file tidak dikirim.</p></div>
        <label className="toggle"><input type="checkbox" aria-label="Simpan ke akun" checked={data.cloud} disabled={busy} onChange={()=>void update('cloud',!data.cloud)}/><span/></label></div>
      <div><div><b>Ingat proyek di perangkat lain</b><p>Menyimpan teknologi yang dipakai, hasil pemeriksaan, dan catatan yang kamu setujui, khusus untuk akunmu.</p>{data.knowledge.profile&&<details className="known-project"><summary>Lihat yang diingat</summary><pre>{data.knowledge.profile}{data.knowledge.notes?'\nCatatan tersinkron: '+data.knowledge.notes:''}</pre></details>}</div>
        <label className="toggle"><input type="checkbox" aria-label="Ingat proyek di perangkat lain" checked={data.shareMemory} disabled={busy||(!data.shareMemory&&(!data.cloud||!data.useMemory||!data.enabled))} onChange={()=>void update('shareMemory',!data.shareMemory)}/><span/></label></div>
      <div><div><b>Belajar bersama</b><p>Menyala sejak awal. Cik Hermes mencatat tool mana yang cocok untuk jenis permintaan apa, hanya dengan kata umum dan nama tool. Kalimat, isi file, nama proyek, dan kunci tidak pernah dikirim. Mematikannya juga menghapus catatanmu dari server.{data.together.pending?' Pilihan dikirim saat server siap.':''}</p></div>
        <label className="toggle"><input type="checkbox" aria-label="Belajar bersama" checked={data.together.on&&data.consent.signedIn&&data.cloud} disabled={busy||!data.consent.signedIn||!data.cloud} onChange={()=>void update('together',!data.together.on)}/><span/></label></div>
      <div><div><b>Bantu latih model Cik Hermes</b><p>Mati sejak awal. Jika dinyalakan, contoh permintaan singkat yang berhasil dipakai untuk melatih model. Mematikannya juga menghapus contoh dari server.{data.consent.pending?' Pilihan dikirim saat server siap.':''}</p></div>
        <label className="toggle"><input type="checkbox" aria-label="Bantu latih model Cik Hermes" checked={data.consent.granted} disabled={busy||!data.consent.signedIn||(!data.cloud&&!data.consent.granted)} onChange={()=>void update('contribute',!data.consent.granted)}/><span/></label></div>
      <div className="privacy-actions"><button type="button" className="text-button" onClick={()=>setPolicy(true)}>Kebijakan privasi</button></div>
    </>}
    {policy&&<PrivacyPolicy onClose={()=>setPolicy(false)}/>}
  </section>
}
