import {useEffect,useState} from 'react'
import {Cloud,RefreshCw} from 'lucide-react'

export function ProjectSync(){
  const [data,setData]=useState<TrainingData>()
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)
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
    data.status==='offline'||data.archiveStatus==='pending'?'Tertunda · akan dicoba lagi':data.status==='syncing'||data.archiveStatus==='syncing'||busy?'Menyinkronkan…':
    data.lastSync?'Sinkron terakhir '+new Date(data.lastSync).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Menunggu koneksi'
  return <section className="settings-card simple-sync">
    <div className="sync-heading"><Cloud size={18}/><b>Data proyek</b><span role="status">{failed?'Belum bisa menyimpan pengaturan':state}</span>
      {data?.cloud&&data.status!=='local'&&<button className="icon-button" disabled={busy||data.status==='syncing'} aria-label="Sinkronkan sekarang" onClick={()=>void update('sync')}><RefreshCw size={15}/></button>}</div>
    {data&&<>
      <div><div><b>Simpan ke akun</b><p>Otomatis aktif setelah masuk. Pintasan, topik riset, statistik alat dan skor latihan ikut tersimpan. API key, sandi, chat, catatan pribadi dan isi file tidak dikirim.</p></div>
        <label className="toggle"><input type="checkbox" aria-label="Simpan ke akun" checked={data.cloud} disabled={busy} onChange={()=>void update('cloud',!data.cloud)}/><span/></label></div>
      <div><div><b>Ingat proyek di perangkat lain</b><p>Otomatis aktif. Hanya jenis proyek dan 30 urutan pemeriksaan terakhir, untuk akun yang sama. Bisa dimatikan kapan saja.</p></div>
        <label className="toggle"><input type="checkbox" aria-label="Ingat proyek di perangkat lain" checked={data.shareMemory} disabled={busy||(!data.shareMemory&&(!data.cloud||!data.useMemory||!data.enabled))} onChange={()=>void update('shareMemory',!data.shareMemory)}/><span/></label></div>
    </>}
  </section>
}
