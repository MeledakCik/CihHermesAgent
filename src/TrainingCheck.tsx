import {useState} from 'react'
import {CircleAlert,CircleCheck,Cloud,Play,RefreshCw} from 'lucide-react'

const stores:Record<TrainingData['toolSync']['store'],string>={
  ready:'Tool utama tersimpan di Turso',syncing:'Menyimpan ke cloud…',pending:'Belum terkirim, dicoba lagi otomatis',
  missing:'Tersimpan di laptop. Server belum diperbarui untuk menerima tool',local:'Tersimpan di laptop ini saja',unknown:'Tersimpan di laptop, menunggu sinkronisasi pertama'
}
const backup:Record<TrainingData['toolSync']['mirror'],string>={ready:'Cadangan Supabase siap',pending:'Cadangan Supabase tertunda · dicoba lagi otomatis',missing:'Cadangan Supabase belum dibuat',local:'Cadangan cloud nonaktif',unknown:'Status cadangan Supabase belum diverifikasi'}
const memoryStatus={off:'Nonaktif',unknown:'Belum terverifikasi',empty:'Belum tersimpan',verified:'Sesuai laptop',different:'Versi berbeda'}
const when=(at:number)=>new Date(at).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})

export function TrainingCheck({data,busy,onData}:{data:TrainingData;busy:boolean;onData:(data:TrainingData)=>void}){
  const [working,setWorking]=useState('')
  const [error,setError]=useState('')
  const [report,setReport]=useState('')
  const [cloud,setCloud]=useState<{scope:string;project:string;value:NonNullable<TrainingData['cloudCheck']>}>()
  const [all,showAll]=useState(false)
  const {toolSync}=data
  const tools=all?toolSync.tools:toolSync.tools.slice(0,6)
  const found=data.enabled&&data.cloud&&data.consent.signedIn&&cloud?.scope===data.scope&&cloud.project===data.key?cloud.value:undefined
  async function run(op:'cloudCheck'|'practiceTools'){
    setCloud(undefined);setWorking(op);setError('');setReport('')
    try{
      const next=await window.hermes.trainingPanel(op,data.scope)
      if(next.cloudCheck)setCloud({scope:next.scope,project:next.key,value:next.cloudCheck})
      if(op==='practiceTools')setReport(next.feedback)
      onData(next)
    }catch(e){setError(String(e).split('Error: ').at(-1)||'Coba lagi.')}
    finally{setWorking('')}
  }
  return <section className="settings-card training-check" aria-label="Cek hasil training">
    <div className="learn-heading"><b>Cek hasil training</b><span role="status">{stores[toolSync.store]}{toolSync.store==='ready'&&toolSync.at?' · '+when(toolSync.at):''}</span></div>
    <p className="tool-backup-status" role="status">{backup[toolSync.mirror]}</p>
    <p>Hasil latihan dan tool disimpan otomatis. Tidak ada yang perlu ditekan untuk menyimpan.</p>
    <div className="check-actions">
      <button type="button" className="check-primary" disabled={busy||!!working} onClick={()=>void run('practiceTools')}><Play size={13}/>{working==='practiceTools'?'Menguji tool…':'Uji tool bawaan'}</button>
      <button type="button" className="secondary-button" disabled={busy||!!working||!data.consent.signedIn||!data.cloud||!data.enabled} onClick={()=>void run('cloudCheck')}>{working==='cloudCheck'?<RefreshCw size={13}/>:<Cloud size={13}/>}{working==='cloudCheck'?'Membaca cloud…':'Cek isi cloud'}</button>
      {!data.consent.signedIn?<small>Masuk untuk menyimpan ke cloud.</small>:(!data.cloud||!data.enabled)&&<small>Aktifkan Training dan Sinkronisasi akun untuk menyimpan ke cloud.</small>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {found&&<dl className="check-cloud" role="status">
      <div><dt>Tool di Turso</dt><dd>{found.tools}</dd></div>
      <div><dt>Cadangan tool di Supabase</dt><dd>{backup[found.mirror]}</dd></div>
      <div><dt>Tool yang punya hasil</dt><dd>{found.results}</dd></div>
      <div><dt>Riwayat latihan</dt><dd>{found.runs}</dd></div>
      <div><dt>Memori proyek di Turso</dt><dd>{data.shareMemory&&data.useMemory?memoryStatus[found.memory]:'Nonaktif'}</dd>
        {data.shareMemory&&data.useMemory&&found.memoryAt>0&&<small>Revisi {when(found.memoryAt)}</small>}</div>
      <div><dt>Diperiksa</dt><dd>{when(found.at)}</dd></div>
      <div><dt>Katalog Turso / Supabase</dt><dd>{found.catalog.turso} / {found.catalog.supabase}</dd></div>
    </dl>}
    {report&&<div className="native-result" role="status"><strong>{report.split('\n')[0]}</strong>
      {report.split('\n').slice(1).filter(Boolean).map(line=><span key={line}>{line.endsWith('· Gagal')?<CircleAlert size={14}/>:<CircleCheck size={14}/>}{line.replace(/^- /,'')}</span>)}</div>}
    <h3>Latihan terakhir</h3>
    {toolSync.runs.length?<ul className="check-list">{toolSync.runs.slice(0,5).map(row=><li key={row.kind+row.at}><b>{row.title}</b><span>{when(row.at)}</span><span className={row.passed===row.total?'passed':'failed'}>{row.passed} dari {row.total} lulus</span></li>)}</ul>
      :<p>Belum ada. Tekan Uji tool bawaan untuk hasil pertama.</p>}
    <h3>Tool tersimpan <span>{toolSync.tools.length}</span></h3>
    {tools.length?<ul className="check-list">{tools.map(row=><li key={row.id} title={row.summary}><b>{row.name}</b><span>{row.source} · v{row.version} · {row.active?row.uses+' kali dipakai':'perlu ditinjau'}</span>
        <span>{row.local?'Laptop saja':toolSync.store==='ready'?'Di cloud':'Di laptop'}</span></li>)}</ul>
      :<p>Belum ada. Coba ketik “buat tool total js untuk hitung file .js” di chat.</p>}
    {toolSync.tools.length>6&&<button type="button" className="text-button" onClick={()=>showAll(!all)}>{all?'Ringkas':'Tampilkan semua'}</button>}
    {toolSync.tools.some(row=>row.local)&&<p>“Laptop saja” berarti aturan atau namanya bisa memuat kata pribadi, jadi tidak dikirim ke cloud.</p>}
    {!!toolSync.off.length&&<p>Dimatikan dari katalog: {toolSync.off.join(', ')}</p>}
  </section>
}
