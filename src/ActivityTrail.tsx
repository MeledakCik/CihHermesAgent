import {useEffect, useRef, useState} from 'react'
import {Check, ChevronDown, CircleAlert, CircleStop, Copy, Database, Globe2, Loader2, Monitor, Pencil, SquareTerminal, Wrench} from 'lucide-react'
import './activity.css'

const icons={terminal:SquareTerminal,file:Pencil,tool:Wrench,browser:Globe2,desktop:Monitor,training:Database}
const states={running:'Berjalan',ok:'Sukses',failed:'Gagal',stopped:'Terhenti'}
const marks={running:Loader2,ok:Check,failed:CircleAlert,stopped:CircleStop}
function duration(ms:number){
  if(ms<1000)return '<1 dtk'
  const sec=Math.floor(ms/1000)
  return (sec>=60?Math.floor(sec/60)+' mnt ':'')+sec%60+' dtk'
}
function Time({row}:{row:ActivityRow}){
  const [now,set]=useState(()=>Date.now())
  useEffect(()=>{
    if(row.state!=='running')return
    const id=setInterval(()=>set(Date.now()),1000)
    return ()=>clearInterval(id)
  },[row.state])
  return <small>{row.state==='running'&&row.started?duration(now-row.started):row.ms==null?'':duration(row.ms)}</small>
}
function Counts({row}:{row:ActivityRow}){
  return row.added==null?null:<span className="trace-count"><span>+{row.added}</span> <span>−{row.removed}</span></span>
}
function TraceBody({row,latest}:{row:ActivityRow;latest:boolean}){
  const [copied,set]=useState('')
  const output=useRef<HTMLPreElement>(null)
  const follow=useRef(true)
  const file=row.kind==='file'
  const Mark=marks[row.state]
  useEffect(()=>{
    if(output.current&&follow.current)output.current.scrollTop=output.current.scrollHeight
  },[row.log])
  useEffect(()=>{
    if(!copied)return
    const timer=setTimeout(()=>set(''),2000)
    return ()=>clearTimeout(timer)
  },[copied])
  async function copy(){
    try{
      const text=row.lines?.map(l=>l.mark+l.text).join('\n')??[row.label,row.log].filter(Boolean).join('\n')
      await navigator.clipboard.writeText(text)
      set('Disalin')
    }catch{set('Gagal menyalin')}
  }
  return <div className="trace-panel">
    <div className="trace-bar"><span title={file?row.label:undefined}>{file?row.label:'Shell'}</span><Counts row={row}/>
      <button type="button" onClick={copy} aria-label={file?'Salin perubahan':'Salin perintah dan hasil'} title="Salin"><span role="status">{copied}</span>{copied==='Disalin'?<Check size={14}/>:<Copy size={14}/>}</button>
    </div>
    {file?<div className="trace-code" tabIndex={0} aria-label="Perubahan baris">
      {row.lines?.map((l,i)=><div key={i} data-mark={l.mark}><span>{l.n}</span><i>{l.mark}</i><code>{l.text}</code></div>)}
    </div>:<pre ref={output} tabIndex={0} className={'trace-console'+(latest?' agent-output':'')} onScroll={e=>{
      const el=e.currentTarget
      follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<15
    }}><b>$ {row.label}</b>{row.log?'\n'+row.log.trimEnd():row.state==='running'?'\nMenunggu keluaran…':'\nTanpa keluaran.'}</pre>}
    <div className="trace-foot"><span>{file?(row.clipped?'Cuplikan dipotong':'Perubahan baris'):row.code!=null?'Kode keluar '+row.code:''}</span>
      <Mark size={13}/>{states[row.state]}
    </div>
  </div>
}
function Entry({row,latest,single,onTraining}:{row:ActivityRow;latest:boolean;single:boolean;onTraining:()=>void}){
  const [choice,setChoice]=useState<boolean>()
  const file=row.kind==='file'&&row.label!=='Operasi file'
  const expand=!!(row.lines?.length||row.kind==='terminal'&&!row.archived)
  const open=expand&&(choice??(latest&&single&&!file))
  const Icon=icons[row.kind]
  const Mark=marks[row.state]
  const body=<>
    <Icon size={15} strokeWidth={1.7}/>
    <span className="trace-label" title={row.label}>{file&&row.label!=='Perubahan file'?'Diedit ':row.kind==='terminal'&&!row.archived?'Menjalankan ':''}<span>{row.label}</span></span>
    <Counts row={row}/>
    {row.kind==='training'?<small>Buka ↗</small>:<Time row={row}/>}
    <span className="trace-state" title={states[row.state]} aria-label={states[row.state]}><Mark size={14}/>{row.state==='failed'&&'Gagal'}</span>
    {expand&&<ChevronDown size={13} className="trace-fold"/>}
  </>
  return <li data-state={row.state}>
    {row.kind==='training'?<button type="button" className="trace-entry" onClick={onTraining}>{body}</button>:
      expand?<button className="trace-entry" type="button" aria-expanded={open} onClick={()=>setChoice(!open)}>{body}</button>:<div className="trace-entry">{body}</div>}
    {open&&<TraceBody row={row} latest={latest}/>}
  </li>
}
export function ActivityTrail({rows:all,advanced,latest,onTraining}:{rows:ActivityRow[];advanced:boolean;latest:boolean;onTraining:()=>void}){
  const [choice,setChoice]=useState<boolean>()
  // Training notes open the training screen, which the simple view does not have.
  const rows=advanced?all:all.filter(r=>r.kind!=='training')
  const files=rows.filter(r=>r.kind==='file').length
  const commands=rows.filter(r=>r.kind==='terminal').length
  const failed=rows.filter(r=>r.state==='failed').length
  const running=rows.some(r=>r.state==='running')
  const extra=rows.length-files-commands
  const title=[files&&'Mengedit '+files+' file',commands&&'menjalankan '+commands+' perintah',extra&&extra+' langkah lain'].filter(Boolean).join(', ').replace(/^./,c=>c.toUpperCase())
  const open=choice??(running||(!rows[0]?.archived&&rows.length<=5))
  const single=rows.length===1
  if(!rows.length)return null
  return <section className="trace" aria-label="Aktivitas tugas">
    {!single&&<button type="button" className="trace-summary" aria-expanded={open} onClick={()=>setChoice(!open)}>
      {files?<Pencil size={15}/>:commands?<SquareTerminal size={15}/>:<Wrench size={15}/>}
      {title}{!!failed&&<span>{failed} gagal</span>}<ChevronDown className="trace-fold" size={14}/>
    </button>}
    {(open||single)&&<><ol className={single?'trace-single':''}>
      {rows.map((row,i)=><Entry key={row.id} row={row} latest={latest&&i===rows.length-1} single={single} onTraining={onTraining}/>)}
    </ol>{rows.some(r=>r.archived&&['file','terminal'].includes(r.kind))&&<small>Pratinjau hanya tersedia saat sesi berlangsung.</small>}</>}
  </section>
}
