import {useEffect,useRef,useState} from 'react'
import {Check, CircleAlert, CircleDashed, ChevronDown, Pause, Play, Square, FolderSearch, PanelsTopLeft, Globe2, Search, BellRing, MessageSquareText, Laptop} from 'lucide-react'
import './planner.css'

const presets=[
  {label:'Cek kesiapan proyek',icon:FolderSearch,value:'Cek kesiapan proyek'},
  {label:'Ringkas tab Chrome',icon:Globe2,value:'Ringkas tab aktif di Chrome'},
  {label:'Ingatkan minum air',icon:BellRing,value:'ingetin aku minum air 30 menit lagi'},
  {label:'Draf balasan WA',icon:MessageSquareText,value:'bikin draf balasan WA buat bos, jangan dikirim'},
  {label:'Buat contoh toko',icon:PanelsTopLeft,value:'Buatkan website toko sepatu modern sampai bisa dijalankan'},
  {label:'Riset cepat',icon:Search,value:'Cari penjelasan tentang '},
]
// The first idea is for people who code; the simple view starts with one that suits everybody.
const everyday=[{label:'Cek kondisi laptop',icon:Laptop,value:'cek komputer'},...presets.slice(1)]
export function Launchpad({advanced,disabled,onPick}:{advanced:boolean;disabled:boolean;onPick:(text:string)=>void}){
  return <div className="launchpad" aria-label="Contoh perintah">
    {(advanced?presets:everyday).map(({label,value,icon:Icon})=><button type="button" key={label} title={value} disabled={disabled} onClick={()=>onPick(value)}>
      <Icon size={16} strokeWidth={1.7}/><span>{label}</span>
    </button>)}
  </div>
}
const states={pending:'Menunggu',active:'Berjalan',done:'Selesai',failed:'Gagal',stopped:'Dihentikan'}
export function PlanView({rows,id,running,paused,hint}:{rows:PlanRow[];id?:string;running:boolean;paused?:boolean;hint?:string}){
  const [folded,fold]=useState<boolean>()
  const [note,notice]=useState('')
  const list=useRef<HTMLOListElement>(null)
  // The newest step stays in view while the work goes on.
  useEffect(()=>{if(running&&list.current)list.current.scrollTop=list.current.scrollHeight},[rows.length,running])
  const done=rows.filter(row=>row.state==='done').length
  const open=!(folded??(!!id&&!running&&done===rows.length))
  const computer=rows.every(row=>row.key.startsWith('komputer'))
  const phone=rows.every(row=>row.key.startsWith('hp'))
  const device=phone?'HP':'komputer'
  const title=computer||phone?running?'Sedang bekerja di '+device:rows.some(r=>r.state==='stopped')?'Dihentikan':rows.at(-1)?.state==='failed'?'Berhenti di tengah':'Selesai di '+device:running?paused?'Jeda sebelum langkah berikutnya':'Rencana kerja':done===rows.length?'Rencana selesai':rows.every(r=>r.state==='pending')?'Rencana siap':'Rencana terhenti'
  async function toggle(){
    if(!id)return
    try{if(!await window.hermes.pausePlan(id,!paused))notice('Rencana sudah berakhir.')}
    catch{notice('Status jeda belum dapat diubah.')}
  }
  return <div className="task-plan">
    <div className="plan-title">
      <button type="button" aria-expanded={open} onClick={()=>fold(open)}><ChevronDown size={14}/>{title}<small>{computer||phone?rows.length+' langkah':done+'/'+rows.length}</small></button>
      {id&&running&&(paused||rows.slice(1).some(row=>row.state==='pending'))&&<button className="pause-plan" type="button" onClick={()=>void toggle()} title="Jeda berlaku di antara langkah">{paused?<Play size={13}/>:<Pause size={13}/>}{paused?'Lanjut':'Jeda'}</button>}
    </div>
    {open&&<ol ref={list} className={computer||phone?'computer-steps':undefined}>{rows.map(({key,state,label},i)=>{
      const shown=state==='active'&&!running?'stopped':state
      const Icon={done:Check,active:CircleDashed,pending:CircleDashed,failed:CircleAlert,stopped:Square}[shown]
      return <li key={i+key} data-state={shown}><Icon aria-label={states[shown]} size={14}/><span>{label}</span></li>
    })}</ol>}
    {(note||open&&hint)&&<p>{note||hint}</p>}
  </div>
}
