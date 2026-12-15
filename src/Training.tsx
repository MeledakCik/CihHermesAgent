import { useState, useEffect, useRef } from 'react'
import { BookOpen, BrainCircuit, Check, ChevronRight, Cloud, Copy, FolderOpen, Globe2, Network, RefreshCw, X, Monitor, Play, Square, CircleCheck, CircleAlert, Circle } from 'lucide-react'

import {TrainingCheck} from './TrainingCheck'

const routeTitles={light:'Ringan',normal:'Umum',visual:'Visual',deep:'Analisis'}
const statuses:Record<string,string>={
  supabase:'Tersinkron di Supabase',turso:'Tersimpan di Turso',local:'Di perangkat ini',syncing:'Menyinkronkan…',pending:'Menunggu koneksi',
  expired:'Masuk kembali untuk sinkronisasi',offline:'Tertunda · otomatis dicoba lagi',waitlist:'Menunggu akses beta',suspended:'Akses cloud ditangguhkan'
}
const actions={workflow:'Langkah',research:'Riset Wikipedia',read:'Baca halaman aktif',timeline:'Linimasa LMS UNIKOM',catalog:'Daftar tool MCP',skill:'Skill proyek'}
const tabs={pending:'Perlu ditinjau',active:'Aktif',rejected:'Nonaktif'}
type Decision=keyof typeof tabs
export function Training({folder}:{folder:string}){
  const [data,setData]=useState<TrainingData>()
  const [filter,setFilter]=useState<Decision>()
  const [busy,setBusy]=useState(false)
  const [running,setRunning]=useState(false)
  const [result,setResult]=useState('')
  const version=useRef(0)
  const [confirmRotate,setConfirmRotate]=useState(false)
  const [clearStats,setClearStats]=useState(false)
  const [clearTools,setClearTools]=useState(false)
  const [forget,setForget]=useState(false)
  const [notice,setNotice]=useState('')
  const [key,setKey]=useState('')
  useEffect(()=>{
    let alive=true
    const refresh=()=>{
      const initial=version.current
      void window.hermes.trainingPanel().then(next=>{if(alive&&initial===version.current)setData(next)}).catch(()=>{if(alive)setNotice('Data latihan tidak dapat dibaca.')})
    }
    refresh()
    const poll=setInterval(refresh,4000)
    return ()=>{alive=false;clearInterval(poll)}
  },[folder])
  async function update(op:string,value?:string|boolean){
    setBusy(true);setNotice('')
    try {setData(await window.hermes.trainingPanel(op,value))}
    catch {setNotice('Perubahan belum disimpan. Periksa ID dan folder proyek.')}
    finally {version.current++;setBusy(false)}
  }
  async function practice(op:'practice'|'retryPractice'|'practiceNative'|'practiceAgent'){
    if(!data)return
    setRunning(true);setResult('')
    try{
      const next=await window.hermes.trainingPanel(op,data.scope)
      setData(next)
      if(op==='practiceNative'||op==='practiceAgent'||next.feedback.startsWith('Latihan terhenti'))setResult(next.feedback)
      else if(!next.enabled)setResult(next.feedback.split('\n')[0].replaceAll('**','')+' · Hasil tidak disimpan karena belajar dinonaktifkan.')
    }catch(error){
      setResult(/Tunggu/.test(String(error))?'Tunggu tugas atau sesi privat selesai.':'Latihan belum selesai. Coba lagi di proyek aktif.')
    }finally{version.current++;setRunning(false);setData(current=>current&&({...current,practicing:false}))}
  }
  async function copy(value:string){
    try{await navigator.clipboard.writeText(value);setNotice('Disalin ke papan klip.')}
    catch {setNotice('Salin teks yang terlihat secara manual.')}
  }
  if(!data)return <div role="status">{notice||'Membaca latihan proyek…'}</div>
  const current=filter || (data.rows.some(r=>r.decision==='pending')?'pending':'active')
  const visible=data.rows.filter(r=>r.decision===current).sort((a,b)=>b.changed-a.changed)
  const lab=data.practice
  const passed=lab.cases.filter(item=>item.last===true).length
  const retry=lab.cases.some(item=>item.last===false)
  const practicing=running||data.practicing
  const attempts=data.tools?.items.reduce((s,r)=>s+r.runs,0)||0
  const successes=data.tools?.items.reduce((s,r)=>s+r.passed,0)||0
  const {metrics,job}=data
  const trial=data.trials.at(-1),prior=data.trials.at(-2)
  const delta=trial&&prior&&trial.total===prior.total?trial.passed-prior.passed:undefined
  const latest=metrics.routes.slice(-5).reverse()
  return <div className="learning">
    <TrainingCheck data={data} busy={busy||practicing} onData={next=>{version.current++;setData(next)}}/>
    <section className="settings-card training-overview" aria-label="Pusat training">
      <div className="learn-heading"><b>Performa proyek</b><span>{data.rows.filter(r=>r.decision==='active').length} tool aktif</span></div>
      <dl className="training-numbers">
        <div><dt>Langkah berhasil</dt><dd>{attempts?Math.round(100*successes/attempts)+'%':'—'}</dd><small>{successes} dari {attempts} langkah</small></div>
        <div><dt>Alur dipakai ulang</dt><dd>{metrics.reused.toLocaleString('id-ID')}</dd><small>Tanpa model</small></div>
        <div><dt>Estimasi hemat</dt><dd>{metrics.saved?'≈ '+metrics.saved.toLocaleString('id-ID'):'—'}</dd><small>Token perencanaan</small></div>
        <div><dt>Perbaikan teruji</dt><dd>{metrics.repairs}</dd><small>{metrics.rollbacks} dikembalikan</small></div>
      </dl>
      <details><summary>Riwayat pilihan model</summary>
        <p>Mode pintar memakai katalog akun, jenis tugas, sisa anggaran prompt dan batas pemakaian yang terdeteksi. Sisa kuota tampil jika dilaporkan oleh penyedia. Pilihan manual diutamakan.</p>
        {latest.map((route,i)=><div className="training-route" key={i}><span>{new Date(route.at).toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})}</span><b>{route.model||route.provider}</b><span>{routeTitles[route.kind]}</span><span>{route.limited?'Batas kuota':route.ok?(route.quota===undefined?'Berhasil':'Sisa '+route.quota+'%'):'Gagal'}</span></div>)}
        {!latest.length&&<p>Belum ada permintaan ke model di proyek ini.</p>}
        <p>Estimasi hemat memakai panjang permintaan dan jawaban saat model menyusun alur pertama kali. Hanya alur dengan data tersebut yang dihitung.</p>
      </details>
      {job&&<div className="training-job"><div><b>Rencana tertunda · {job.next} dari {job.labels.length} selesai</b>
        <p>Ketik “lanjutkan rencana” di chat untuk melanjutkan dari {job.labels[job.next]}.{job.uncertain?' Status skrip sebelumnya perlu diperiksa.':''}</p></div>
        <button type="button" className="text-button" disabled={busy} onClick={()=>void update('forgetJob',data.scope)}>Lupakan</button></div>}
    </section>
    <section className="settings-card score-history" aria-label="Riwayat latihan agent">
      <div className="learn-heading"><b>Latihan agent</b><span>{trial?trial.passed+' / '+trial.total+' lulus':'Belum ada hasil'}</span></div>
      {trial?<div className="trial-line">
        <div className="trial-bars">{data.trials.map((r,i)=><i key={i} title={new Date(r.at).toLocaleString('id-ID')+' · '+r.passed+'/'+r.total}><span style={{height:100*r.passed/r.total+'%'}}/></i>)}</div>
        <span>{data.trials.length} sesi terakhir{delta!==undefined&&(delta===0?' · Skor tetap':delta>0?' · Naik '+delta:' · Turun '+(-delta))}</span>
      </div>:<p>Jalankan latihan alur kerja untuk membandingkan hingga 12 sesi.</p>}
      {data.ruleStats.length>0&&<details><summary>Tool proyek teratas</summary>{data.ruleStats.slice(0,3).map(r=><div className="tool-line" key={r.name}><b>{r.name}</b><span>{r.uses} penggunaan</span><span>v{r.version} · {r.failures} gagal</span></div>)}</details>}
    </section>
    <section className="settings-card practice-card" aria-label="Latihan komputer">
      <div className="practice-title">
        <div className="settings-icon blue"><Monitor size={17}/></div>
        <div><b>Latihan komputer</b><p>Simulasi lokal dengan data contoh. Tidak memakai kuota AI.</p></div>
        <div className="practice-actions">
          {practicing?<button type="button" className="secondary-button" onClick={()=>void window.hermes.trainingPanel('stopPractice',data.scope).catch(()=>setResult('Tutup jendela latihan untuk berhenti.'))}><Square size={12}/>Hentikan</button>:<>
            {data.enabled&&retry&&<button type="button" className="text-button" disabled={busy} onClick={()=>void practice('retryPractice')}><RefreshCw size={13}/>Ulangi yang gagal</button>}
            <button type="button" className="practice-start" disabled={busy} onClick={()=>void practice('practice')}><Play size={13}/>Mulai latihan</button>
          </>}
        </div>
      </div>
      <div className="practice-summary" role="status">
        <strong>{practicing?'Latihan berlangsung…':lab.total?passed+' dari '+lab.cases.length+' lulus':'Belum ada hasil'}</strong>
        <span>{lab.at?'Terakhir '+new Date(lab.at).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'}):lab.cases.length+' skenario'}</span>
      </div>
      <div className="practice-list">
        {lab.cases.map(item=><div key={item.id} className={item.last===true?'passed':item.last===false?'failed':''}>
          {item.last===true?<CircleCheck size={16}/>:item.last===false?<CircleAlert size={16}/>:<Circle size={16}/>}
          <div><b>{item.title}</b><p>{item.issue||item.detail}</p></div>
          <span aria-label={item.last===null?'Belum diuji':item.last?'Lulus':'Gagal'}>{item.last===null?'—':item.last?'Lulus':'Gagal'}</span>
          <small>{item.attempts?item.passed+'/'+item.attempts+' berhasil':'Belum diuji'}</small>
        </div>)}
      </div>
      <p className="practice-foot" role="status">{result&&!/^Latihan (remote|agent)/.test(result)?result:data.enabled?'Hasil '+lab.limit+' sesi terakhir disimpan di perangkat ini. Skenario yang gagal didahulukan.':'Belajar nonaktif. Latihan baru tidak disimpan.'}</p>
      <div className="practice-title practice-native">
        <div className="settings-icon blue"><Globe2 size={17}/></div>
        <div><b>Windows dan Chrome</b><p>Uji klik dan ketik di aplikasi contoh dan profil Chrome sementara.</p></div>
        <button type="button" className="secondary-button" disabled={busy||practicing} onClick={()=>void practice('practiceNative')}><Play size={13}/>Latihan remote</button>
      </div>
      {result.startsWith('Latihan remote')&&<div className="native-result" role="status">
        <strong>{result.split('\n')[0]}</strong>
        {result.split('\n').slice(1).filter(Boolean).map(line=><span key={line}>
          {line.endsWith('· Lulus')?<CircleCheck size={14}/>:<CircleAlert size={14}/>}{line.replace(/^- /,'')}
        </span>)}
      </div>}
      <div className="practice-title practice-agent">
        <div className="settings-icon blue"><BrainCircuit size={17}/></div>
        <div><b>Alur kerja agent</b><p>Uji tool, memori, pemulihan, bahasa dan pencocokan ikon dalam 16 latihan lokal.</p></div>
        <button type="button" className="secondary-button" disabled={busy||practicing} onClick={()=>void practice('practiceAgent')}><Play size={13}/>Latihan agent</button>
      </div>
      {result.startsWith('Latihan agent')?<div className="native-result" role="status">
        <strong>{result.split('\n')[0]}</strong>
        {result.split('\n').slice(1).filter(Boolean).map(line=><span key={line}>{line.endsWith('· Lulus')?<CircleCheck size={14}/>:<CircleAlert size={14}/>}{line.replace(/^- /,'')}</span>)}
      </div>:!!data.agentLab.total&&<p className="practice-foot">Latihan agent terakhir · {data.agentLab.passed}/{data.agentLab.total} lulus</p>}
    </section>
    <section className="settings-card">
      <div className="learn-line">
        <div className="settings-icon blue"><BrainCircuit size={18}/></div>
        <div><b>Belajar dari tugas</b><p>Simpan urutan langkah yang berhasil di {folder}. Usulan dari luar perangkat tetap perlu ditinjau.</p></div>
        <label className="toggle"><input aria-label="Belajar dari tugas" type="checkbox" checked={data.enabled} disabled={busy||practicing} onChange={()=>{setResult('');void update('enabled',!data.enabled)}}/><span/></label>
      </div>
      <div className="learn-line">
        <div className="settings-icon blue"><BookOpen size={18}/></div>
        <div><b>Simpan alur baca otomatis</b><p>Setelah berhasil, kombinasi pemeriksaan file, skrip, dependensi, struktur proyek dan versi CLI bisa dipakai di chat baru tanpa memanggil model. Hanya urutan pemeriksaan yang disimpan.</p></div>
        <label className="toggle"><input aria-label="Simpan alur baca otomatis" type="checkbox" checked={data.enabled&&data.autoRead} disabled={!data.enabled||busy||practicing} onChange={()=>void update('autoRead',!data.autoRead)}/><span/></label>
      </div>
      <div className="learn-line">
        <div className="settings-icon blue"><FolderOpen size={18}/></div>
        <div><b>Memori proyek</b><p>Ingat jenis proyek dan rutinitas. Catatan di Ctrl+K tetap di perangkat ini.</p></div>
        <label className="toggle"><input aria-label="Memori proyek" type="checkbox" checked={data.memory.enabled} disabled={!data.enabled||busy||practicing} onChange={()=>void update('useMemory',!data.useMemory)}/><span/></label>
      </div>
      <div className="project-recall">
        <div><span>Alur teruji</span><strong>{data.builds.passed} lulus{data.builds.failed?' · '+data.builds.failed+' gagal':''}</strong></div>
        {data.memory.enabled&&<>
          <div><span>Proyek</span><strong>{data.memory.traits.join(' · ')||'Belum dikenali'}</strong></div>
          <div><span>Terakhir</span><strong>{data.memory.last?.labels.join(' → ')||'Belum ada pemeriksaan'}</strong></div>
          <div><span>Rutinitas</span><strong>{data.memory.frequent?data.memory.frequent.labels.join(' → ')+' · '+data.memory.frequent.count+' kali':'Terbentuk setelah dua kali'}</strong></div>
          <div><span>Pemulihan</span><strong>{data.memory.attempts?data.memory.recovered+' dari '+data.memory.attempts+' berhasil':'Belum diperlukan'}</strong></div>
          {data.memory.site&&<div><span>Situs tugas</span><strong>{data.memory.site}</strong></div>}
        </>}
        <footer>
          {data.memory.last&&<button className="text-button" disabled={busy} onClick={()=>void copy('Ulangi pemeriksaan terakhir')}><Copy size={13}/>Salin perintah ulang</button>}
          <button className="text-button" disabled={busy||practicing} onClick={()=>{
            if(forget)void update('forgetMemory',data.scope)
            setForget(!forget)
          }}>{forget?'Hapus memori dan semua catatan proyek ini?':'Lupakan memori'}</button>
          {forget&&<button className="text-button" onClick={()=>setForget(false)}>Batal</button>}
        </footer>
      </div>
      {!!data.plans?.total&&<details className="adaptive-log">
        <summary>Rencana kerja <span>{data.plans.passed} / {data.plans.total} berhasil ▾</span></summary>
        <p>Ringkasan 30 rencana terakhir di proyek ini. Hanya urutan jenis langkah dan hasilnya yang disimpan. Dalam mode pintar, skrip yang pernah gagal dicek sebelum rencana diulang.</p>
        {data.plans.items.map(item=><div key={item.keys.join('|')}><strong>{item.labels.join(' → ')}{item.failed>=0&&<small> · Terhenti pada langkah {item.failed+1}</small>}</strong><span>{item.passed} / {item.attempts}</span></div>)}
      </details>}
      <details className="adaptive-log">
        <summary>Hasil tugas proyek <span>{data.adaptive.total?data.adaptive.passed+' / '+data.adaptive.total+' berhasil':'Belum ada hasil'} ▾</span></summary>
        <p>{data.enabled?'Saat Anda meminta “uji proyek” atau “periksa proyek”, agent mengutamakan skrip sejenis yang lebih sering berhasil.':'Pembelajaran dan pemilihan berdasarkan riwayat sedang nonaktif.'} Hanya jenis langkah dan hasil {data.adaptive.limit} percobaan terakhir yang disimpan lokal. Isi terminal dan gambar layar tidak disertakan.</p>
        {data.adaptive.items.map(row=><div key={row.key}><strong>{row.label}</strong><i><b style={{width:100*row.passed/row.count+'%'}}/></i><span>{row.passed} / {row.count}</span></div>)}
        {(data.adaptive.total>0||data.plans?.total>0)&&<button type="button" disabled={busy} className="text-button" onClick={()=>{
          if(clearStats)void update('resetAdaptive',data.scope)
          setClearStats(!clearStats)
        }}>{clearStats?'Hapus statistik, riwayat model dan rencana?':'Reset statistik'}</button>}
        {clearStats&&<button className="text-button" onClick={()=>setClearStats(false)}>Batal</button>}
      </details>
      <div className="learn-line">
        <Cloud size={17}/><div><b>Sinkronisasi akun</b><p>Simpan pintasan, urutan tool, topik riset, statistik penggunaan dan 12 skor latihan terakhir. Chat dan isi berkas tetap di perangkat.</p></div>
        <label className="toggle"><input aria-label="Sinkronisasi akun" type="checkbox" checked={data.cloud} disabled={busy} onChange={()=>void update('cloud',!data.cloud)}/><span/></label>
      </div>
      <div className="learn-line">
        <BrainCircuit size={17}/><div><b>Memori antarperangkat</b>
          <p>Sinkronkan penanda proyek dan 30 urutan pemeriksaan terakhir. Versi terbaru dipakai. Domain pribadi tetap lokal. Tool baru perlu ditinjau di perangkat tujuan.</p>
          {data.shareMemory&&<p>{!data.cloud||!data.useMemory||!data.enabled?'Dijeda':data.status==='local'?'Masuk untuk menyinkronkan':data.memorySynced?'Memori tersinkron':'Menunggu sinkronisasi atau rutinitas pertama'}</p>}
        </div>
        <label className="toggle"><input aria-label="Memori antarperangkat" type="checkbox" checked={data.shareMemory} disabled={busy||(!data.shareMemory&&(!data.enabled||!data.useMemory||!data.cloud))} onChange={()=>void update('shareMemory',!data.shareMemory)}/><span/></label>
      </div>
      {data.cloud&&data.archiveStatus!=='local'&&<p role="status" className="archive-status">{data.archiveStatus==='ready'?'Turso · '+data.archiveTrials+' hasil latihan tersimpan'+(data.archiveAt?' · '+new Date(data.archiveAt).toLocaleString('id-ID'):''):data.archiveStatus==='syncing'?'Menyimpan hasil latihan…':'Penyimpanan Turso tertunda. Akan dicoba lagi otomatis.'}</p>}
      <div className="learn-status"><span className={'learn-dot '+data.status}/><div role="status"><b>{statuses[data.status]}</b>
        <p>{data.queue>0?data.queue+' menunggu · ':''}{data.cloud && data.status!=='local' ? (data.backup==='ready'?'Cadangan Supabase siap':data.backup==='unavailable'?'Turso belum terjangkau':'Cadangan belum diperiksa') : data.cloud?'Masuk untuk menyinkronkan':'Sinkronisasi nonaktif'}
        {data.lastSync?' · '+new Date(data.lastSync).toLocaleString('id-ID',{dateStyle:'short',timeStyle:'short'}):''}</p></div>
        {data.cloud && data.status!=='local' && <button className="secondary-button" disabled={busy || data.status==='syncing'} onClick={()=>void update('sync')}><RefreshCw size={13}/> Sinkronkan</button>}
      </div>
    </section>
    <section className="settings-card tool-library">
      <b>Pustaka tool lokal</b>
      {!data.tools?<p>Database lokal belum tersedia. Tool standar tetap bisa digunakan.</p>:<>
        <p>{data.tools.count} tool dan pintasan bawaan · {data.tools.items.reduce((n,r)=>n+r.local,0)} langkah lokal berhasil tanpa model</p>
        <details>
          <summary>Pintasan proyek</summary>
          <p>{data.enabled?'Salin perintah ke chat untuk menjalankan pemeriksaan lokal.':'Aktifkan Training untuk memakai pintasan.'}</p>
          {data.tools.shortcuts.map(r=><div key={r.prompt}><div><strong>{r.prompt}</strong><small>{r.labels.join(' → ')}</small></div>
            <button type="button" className="text-button" disabled={!data.enabled} onClick={()=>void copy(r.prompt)} aria-label={'Salin '+r.prompt}><Copy size={14}/>Salin</button>
          </div>)}
        </details>
        {!!data.tools.items.length&&<details>
          <summary>Hasil per tool</summary>
          {data.tools.items.map(r=><div key={r.step}><strong>{r.label}</strong><span>{r.passed} / {r.runs} berhasil</span></div>)}
          <button type="button" className="text-button" disabled={busy} onClick={()=>{
            if(clearTools)void update('resetTools',data.scope)
            setClearTools(!clearTools)
          }}>{clearTools?'Hapus statistik tool proyek ini?':'Reset statistik tool'}</button>
          {clearTools&&<button type="button" className="text-button" onClick={()=>setClearTools(false)}>Batal</button>}
        </details>}
        <p>SQLite menyimpan ID langkah, status dan durasi per proyek. Perintah terminal, keluaran, serta isi file tidak masuk ke pustaka. Tinjau usulan model sebelum mengaktifkannya.</p>
      </>}
    </section>
    <section className="settings-card learn-box">
      <div className="learn-heading"><b>Pintasan proyek</b><span>{data.rows.reduce((sum,r)=>sum+r.uses,0)} kali digunakan</span></div>
      <div className="learn-tabs">{(Object.keys(tabs) as Decision[]).map(k=><button key={k} aria-pressed={current===k} onClick={()=>setFilter(k)}>{tabs[k]} <span>{data.rows.filter(r=>r.decision===k).length}</span></button>)}</div>
      {!visible.length && <div className="learn-empty"><BookOpen size={23}/><b>{current==='active'?'Belum ada pintasan aktif':current==='pending'?'Semua usulan sudah ditinjau':'Belum ada pintasan yang dinonaktifkan'}</b><p>Coba ketik <strong>cari penjelasan tentang fotosintesis</strong> di chat. Setelah berhasil, gunakan “riset fotosintesis”.</p></div>}
      {visible.map(row=><div className="learn-line" key={row.id}>
        {row.tool.action==='research'?<Globe2 size={16}/>:<BookOpen size={16}/>}
        <div><b>{row.tool.trigger}{row.tool.action==='skill'?': [tugas]':''}</b><p>{actions[row.tool.action]} {row.tool.steps?.join(' → ')||row.tool.topic||row.tool.skill} · {row.source} · {row.uses} kali{row.failures>=2?' · Ditunda setelah dua kegagalan':''}</p>
          {row.revision===2&&<button type="button" className="text-button" disabled={busy} onClick={()=>void update('rollback',row.id)}>Pemulihan v2 · Kembali ke v1</button>}
          {row.rolledBack&&<p>Versi awal dipulihkan</p>}
          {row.checked&&<p className="tool-outcomes">Lulus uji di proyek sementara</p>}
          {row.attempts>0&&<p className="tool-outcomes">{row.passed} dari {row.attempts} percobaan terakhir berhasil di perangkat ini</p>}</div>
        {current!=='active' && <button disabled={busy} className="secondary-button" onClick={()=>void update('active',row.id)}><Check size={14}/> Aktifkan</button>}
        {current!=='rejected' && <button disabled={busy} className="text-button" onClick={()=>void update('rejected',row.id)}><X size={14}/>{current==='active'?'Nonaktifkan':'Tolak'}</button>}
      </div>)}
    </section>
    <section className="settings-card learn-details">
      <details><summary><Network size={16}/>Latih lewat MCP<ChevronRight size={14}/></summary>
        <p>Salin hanya ke klien MCP tepercaya di komputer ini. Salinan menyertakan kunci akses proyek yang disembunyikan di pratinjau. Saat Cik Hermes terbuka, <code>find_tools</code> dan <code>run_tool</code> mencari dan menjalankan rangkaian aktif. <code>propose_tool</code> mengirim usulan untuk ditinjau.</p>
        <div className="learn-line">
          <div><b>Izinkan tool bawaan lewat MCP</b><p>Klien MCP bisa membaca file proyek ini, mencari, dan membuka web. Menulis file dan menjalankan perintah selalu ditanya lewat jendela Windows.</p></div>
          <label className="toggle"><input aria-label="Izinkan tool bawaan lewat MCP" type="checkbox" checked={data.mcpTools} disabled={busy} onChange={()=>void update('mcpTools',!data.mcpTools)}/><span/></label>
        </div>
        <pre>{data.mcp}</pre><button className="secondary-button" onClick={()=>void window.hermes.workspaceTools('copy').then(()=>setNotice('Konfigurasi beserta kunci proyek disalin. Jangan bagikan.')).catch(()=>setNotice('Belum dapat menyalin konfigurasi.'))}><Copy size={13}/>Salin konfigurasi</button>
        <button className="text-button" onClick={()=>{
          if(!confirmRotate){setConfirmRotate(true);return}
          setConfirmRotate(false)
          void window.hermes.workspaceTools("rotate").then(()=>setNotice("Akses pencarian dan eksekusi lama dicabut. Salin konfigurasi baru ke klien tepercaya.")).catch(()=>setNotice("Kunci belum berhasil diganti."))
        }}>{confirmRotate?"Konfirmasi ganti kunci":"Ganti kunci MCP"}</button>
        {confirmRotate&&<button className="text-button" onClick={()=>setConfirmRotate(false)}>Batal</button>}
      </details>
      <details><summary><FolderOpen size={16}/>Hubungkan perangkat lain<ChevronRight size={14}/></summary>
        <p>Masuk dengan akun yang sama. Gunakan ID ini di proyek kosong pada perangkat kedua. Tinjau kembali pintasan di sana.</p>
        <button className="secondary-button" onClick={()=>void copy(data.key)}><Copy size={13}/>{data.key}</button>
        {!data.rows.length && !data.queue && <div className="learn-input"><input placeholder="ID proyek dari perangkat lain" aria-label="ID proyek" value={key} onChange={e=>setKey(e.target.value.trim())}/><button className="secondary-button" disabled={!/^[a-f0-9]{24}$/.test(key)||busy} onClick={()=>void update('link',key)}>Hubungkan</button></div>}
      </details>
    </section>
    {notice && <p role="status">{notice}</p>}
  </div>
}
