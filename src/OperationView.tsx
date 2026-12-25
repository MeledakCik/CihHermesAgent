import {useEffect,useRef,useState} from 'react'
import {Globe2,Monitor,Smartphone,Terminal,RotateCw,X,CalendarDays,Mail,TextCursorInput,MousePointer2,ChevronRight,ShieldQuestion} from 'lucide-react'
import './operation.css'

export type LocalOperation=Operation & {id:string}
const icons:Record<Operation['kind'],typeof Monitor>={browser:Globe2,desktop:Monitor,phone:Smartphone,terminal:Terminal,model:RotateCw,calendar:CalendarDays,mail:Mail}
export function OperationView({task,onClose,onPick}:{task:LocalOperation;onClose:()=>void;onPick?:(draft:string)=>void}){
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const view=useRef<HTMLPreElement>(null)
  const pinned=useRef(true)
  const Icon=Object.prototype.hasOwnProperty.call(icons,task.kind)?icons[task.kind]:ShieldQuestion
  useEffect(()=>{
    const el=view.current
    if(el&&pinned.current)el.scrollTop=el.scrollHeight
  },[task.log])
  async function answer(allow:boolean){
    if(!task.token||busy)return
    setBusy(true)
    try{
      if(!await window.hermes.decideOperation(task.id,task.token,allow))setNotice('Permintaan sudah berakhir.')
    }catch{setNotice('Tidak dapat meneruskan keputusan. Hentikan tugas dan coba kembali.')}
    finally{setBusy(false)}
  }
  return <section className="operation" aria-label={task.title}>
    <header><Icon size={15}/><strong>{task.title}</strong>
      {!task.token&&<button type="button" onClick={onClose} aria-label="Tutup pratinjau"><X size={15}/></button>}
    </header>
    <p>{task.info}</p>
    {task.image&&<img alt="Pratinjau lokal" src={task.image}/>}
    {task.detail&&<pre>{task.detail}</pre>}
    {task.controls&&<div className="native-controls">
      {task.controls.map(({kind,label,draft},index)=><button key={index} type="button" disabled={!draft||!onPick}
        title={!draft?'Nama kontrol tidak unik atau tidak dapat dipilih':!onPick?'Kosongkan draf terlebih dahulu':'Siapkan perintah'}
        onClick={()=>onPick?.(draft)}>
        {kind==='type'?<TextCursorInput size={15}/>:<MousePointer2 size={15}/>}
        <small>{kind==='type'?'Kolom':'Tombol'}</small><span>{label}</span><ChevronRight size={14}/>
      </button>)}
    </div>}
    {task.log!==undefined&&<pre className="agent-output" ref={view} onScroll={e=>{
      const el=e.currentTarget
      pinned.current=el.scrollHeight-el.scrollTop-el.clientHeight<30
    }}>{task.log||(task.info.startsWith('Menjalankan')||task.info.startsWith('Berjalan')?'Menunggu keluaran…':'Tidak ada keluaran teks.')}</pre>}
    {notice&&<p role="alert">{notice}</p>}
    {task.token&&<footer><button type="button" disabled={busy} onClick={()=>void answer(false)}>Batal</button>
      <button className="accept-operation" type="button" disabled={busy} onClick={()=>void answer(true)}>{task.button}</button></footer>}
  </section>
}
