import type {useStudio} from './useStudio'
import {useEffect,useEffectEvent,useRef,useState} from 'react'
import {BrainCircuit,Check,ChevronRight,ClipboardList,Download,Globe2,MessageSquare,Monitor,Moon,Pause,Play,Plus,RotateCcw,Search,Settings2,SquareTerminal,Sun,Trash2,Workflow,X} from 'lucide-react'

export type StudioTab='Perintah'|'Antrean'|'Tool proyek'|'Catatan'
const jobs=[['project','Evaluasi proyek'],['inventory','Inventaris subfolder'],['readiness','Kesiapan tes']] as const
const stamp=(n:number)=>new Date(n).toLocaleString('id-ID',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const states={waiting:'Menunggu',paused:'Dijeda',running:'Berjalan',failed:'Perlu diperiksa',done:'Selesai'}
const themes=[['system','Sistem',Monitor],['light','Terang',Sun],['dark','Gelap',Moon]] as const
export function Studio({ui,folder,chats,onSelect,actions}:{ui:ReturnType<typeof useStudio>;folder:string;chats:{id:string;title:string}[];onSelect:(id:string)=>void;actions:(()=>void)[]}){
  const [query,setQuery]=useState('')
  const [term,search]=useState('')
  const [job,choose]=useState<string>('project')
  const [delay,schedule]=useState(0)
  const [feedback,inform]=useState('')
  const [index,select]=useState(0)
  const [data,show]=useState<StudioData>()
  const [error,fail]=useState('')
  const [review,confirm]=useState('')
  const modal=useRef<HTMLDialogElement>(null)
  const serial=useRef(0)
  const list=useRef<HTMLDivElement>(null)
  const close=()=>ui.open(undefined)
  const tasks=[
    ['Chat baru',Plus,actions[0]],
    ...(ui.advanced?[['Evaluasi proyek di latar belakang',ClipboardList,()=>ui.open('Antrean')],['Tool proyek',Workflow,()=>ui.open('Tool proyek')],['Catatan proyek',ClipboardList,()=>ui.open('Catatan')]] as const:[]),
    ['Otak Cik Hermes',BrainCircuit,actions[5]],...(ui.advanced?[['Terminal',SquareTerminal,actions[1]]] as const:[]),['Browser kerja',Globe2,actions[2]],
    ...(ui.advanced?[['Training',Settings2,actions[3]] as const]:[]),['Tambah folder proyek',Plus,actions[4]],
    ...chats.map(c=>[c.title,MessageSquare,()=>onSelect(c.id)] as const)
  ] as const
  const matched=tasks.filter(t=>t[0].toLowerCase().includes(query.toLowerCase().trim()))
  const run=(i:number)=>{
    const item=matched[i]
    if(!item)return
    close()
    item[2]()
  }
  useEffect(()=>{
    const d=modal.current!
    d.showModal()
    if(!d.querySelector('input'))d.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus()
    return ()=>d.close()
  },[])
  useEffect(()=>{list.current?.querySelector('.selected')?.scrollIntoView({block:'nearest'})},[index])
  const pending=useRef(false)
  const update=async(op='view',id='',minutes=0)=>{
    if(pending.current)return
    pending.current=op!=='view'
    const ticket=++serial.current
    try{
      const result=await window.hermes.studio(op,id,data?.scope,minutes)
      if(ticket===serial.current){show(result);if(op!=='view'){confirm('');fail('');inform(result.feedback)}}
    }catch(e){if(ticket===serial.current){inform('');fail(String(e).split('Error: ').at(-1)||'Periksa proyek.')}}finally{if(ticket===serial.current)pending.current=false}
  }
  const refresh=useEffectEvent(()=>{void update()})
  useEffect(()=>{
    if(!ui.tab||ui.tab==='Perintah')return
    const first=setTimeout(()=>refresh(),0)
    const timer=setInterval(()=>refresh(),1600)
    return ()=>{clearInterval(timer);clearTimeout(first)}
  },[ui.tab])
  return <dialog className="studio" ref={modal} onCancel={close} aria-label="Perintah dan aktivitas" onClick={e=>{if(e.target===modal.current)close()}}>
    <div>
      <header>{(['Perintah','Antrean','Tool proyek','Catatan'] as const).filter(k=>ui.advanced||k==='Perintah'||k===ui.tab).map(k=><button key={k} aria-pressed={ui.tab===k} onClick={()=>{ui.open(k);confirm('');inform('');fail('')}}>{k}</button>)}
      <button aria-label="Tutup perintah" onClick={close}><X size={16}/></button></header>
      {ui.tab==='Perintah'?<>
        <label><Search size={18}/><input ref={el=>{if(el&&document.activeElement!==el)el.focus()}} placeholder="Cari perintah atau chat proyek" value={query} onChange={e=>{select(0);setQuery(e.target.value)}}
        onKeyDown={e=>{
          if(!matched.length)return
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault();select((index+(e.key==='ArrowUp'?-1:1)+matched.length)%matched.length)
          }else if(e.key==='Enter'){e.preventDefault();run(index)}
        }}/><kbd>Esc</kbd></label>
        <div className="studio-scroll" ref={list}>{matched.map(([name,Icon],i)=>
          <button className={i===index?'selected':''} key={name+i} onClick={()=>run(i)}><Icon size={16}/><span>{name}</span><ChevronRight size={14}/></button>)}
          {!matched.length&&<p>Tidak ada perintah atau chat yang cocok.</p>}
        </div>
        <footer>Tema {themes.map(([id,name,Icon])=><button aria-pressed={ui.theme===id} key={id} onClick={()=>ui.themeTo(id)}><Icon size={14}/>{name}</button>)}</footer>
      </>:<div className="studio-scroll">
        <section><strong>{folder}</strong>{ui.tab==='Antrean'?<>
          <p>Pemeriksaan hanya membaca proyek. Biarkan aplikasi terbuka dan proyek aktif dalam mode Agent.</p>
          <div className="segments" role="group" aria-label="Jenis pemeriksaan">
            {jobs.map(([id,label])=><button key={id} aria-pressed={id===job} onClick={()=>{choose(id);inform('')}}>{label}</button>)}
          </div>
          <div className="schedule" role="group" aria-label="Waktu mulai dari sekarang">
            {[0,5,15,60].map(n=><button key={n} aria-pressed={n===delay} onClick={()=>{schedule(n);inform('')}}>{n?n===60?'1 jam':n+' mnt':'Sekarang'}</button>)}
            <button className="studio-primary" disabled={!data} onClick={()=>void update('add',job,delay)}><Plus size={14}/>{delay?'Jadwalkan':'Antrekan'}</button>
          </div>
          {feedback&&<p role="status">{feedback}</p>}
        </>:ui.tab==='Catatan'?<>
          <p>{data&&!data.enabled?'Aktifkan Training dan memori proyek untuk membuka catatan.':'Ketik “Simpan keputusan: …” di chat. Catatan yang disetujui tersedia di proyek ini pada perangkat ini.'}</p>
          <label className="note-search"><Search size={16}/><input value={term} onChange={e=>search(e.target.value)} placeholder="Cari catatan proyek"/></label>
        </>:<p>Buat aturan di chat, misalnya “buat tool total js untuk hitung file .js termasuk subfolder”. Panggil lagi dengan “pakai tool total js”.</p>}</section>
        {ui.tab==='Antrean'?data?.rows.map(row=><section key={row.id}>
          <div><b>{row.title}</b><small>{stamp(row.finished||row.due)}</small>
            {row.state!=='done'&&(['waiting','running'].includes(row.state)?
              <button onClick={()=>void update('pause',row.id)}><Pause size={14}/>Jeda</button>:
              <button onClick={()=>void update('resume',row.id)}><Play size={14}/>{row.state==='failed'?'Ulangi':'Mulai sekarang'}</button>)}
            <button aria-label="Buang tugas" onClick={()=>review===row.id?void update('remove',row.id):confirm(row.id)}>{review===row.id?'Buang?':<Trash2 size={14}/>}</button>
          </div>
          <div className="job-progress"><progress value={row.step} max={3}/>{row.state==='waiting'&&row.due>row.created&&!row.retries?'Terjadwal':states[row.state]} · {row.step}/3{row.retries?' · Percobaan ulang':''}</div>
          {row.report?.details.map((text,i)=><p key={i}><Check size={13}/> {text}</p>)}{(row.report?.next||row.error)&&<p>{row.report?.next||row.error}</p>}
        </section>):ui.tab==='Catatan'?<>
          {data?.notes.filter(n=>n.text.toLowerCase().includes(term.toLowerCase().trim())).map(n=><section key={n.id}>
            <div><b>{stamp(n.time)}</b><small/><button aria-label="Lupakan catatan" onClick={()=>review===n.id?void update('forgetNote',n.id):confirm(n.id)}><Trash2 size={14}/>{review===n.id?'Yakin lupakan?':'Lupakan'}</button></div>
            <p className="note-text">{n.text}</p>
          </section>)}
          {data?.enabled&&!data.notes.some(n=>n.text.toLowerCase().includes(term.toLowerCase().trim()))&&<p className="note-empty">{term?'Tidak ada catatan yang cocok.':'Belum ada catatan di proyek ini.'}</p>}
        </>:data?.tools.map(t=><section key={t.id}><div><b>{t.name}</b><small>v{t.version} · {t.uses} penggunaan</small>
          {t.canRollback&&<button onClick={()=>review==='v'+t.id?void update('rollback',t.id):confirm('v'+t.id)}><RotateCcw size={14}/>{review==='v'+t.id?'Kembalikan?':'Pulihkan'}</button>}
          <button aria-label="Hapus aturan" onClick={()=>review===t.id?void update('removeTool',t.id):confirm(t.id)}>{review===t.id?'Hapus?':<Trash2 size={14}/>}</button></div><p>{t.summary}</p>
          <details><summary>Riwayat versi</summary>{t.history.map(h=><p key={h.version}><b>v{h.version}</b> · {h.summary}<br/>{h.passed} berhasil · {h.failures} gagal{h.last?' · '+stamp(h.last)+' · '+h.ms+' ms':''}</p>)}</details>
        </section>)}
      </div>}
      {error&&<p role="alert">{error}</p>}
    </div>
  </dialog>
}

export function ExportAnswer({text}:{text:string}){
  const [opened,toggle]=useState(false)
  const [status,note]=useState('')
  return <div className="answer-export">
    <button aria-label="Simpan jawaban" title="Simpan jawaban" aria-expanded={opened} onClick={()=>{toggle(!opened);note('')}}><Download size={13}/></button>
    {opened&&['pdf','docx','xlsx','pptx'].map(format=><button key={format} onClick={async()=>{
      toggle(false)
      try{if(await window.hermes.exportAnswer(format,text))note('Tersimpan')}catch(e){note(String(e).split('Error: ').at(-1)||'Gagal menyimpan')}
    }}>{format.toUpperCase()}</button>)}{status&&<small role="status">{status}</small>}
  </div>
}
