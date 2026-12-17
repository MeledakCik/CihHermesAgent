import {useEffect, useMemo, useRef, useState} from 'react'
import {FileText, Folder, Loader2, MoreHorizontal, Search, SquarePen, Trash2} from 'lucide-react'
import './library.css'

type Props={
  conversations:HermesConversation[]
  folder:string
  currentChat:string
  running:string[]
  onOpen:(chat:HermesConversation)=>void
  onDelete:(id:string)=>void
  onNewChat:()=>void
}
type Tab='semua'|'proyek'|'file'

const label=(folder:string)=>folder.split(/[\\/]/).filter(Boolean).at(-1)||folder
const same=(a:string,b:string)=>a?.replace(/[\\/]+$/,'').toLowerCase()===b?.replace(/[\\/]+$/,'').toLowerCase()

// "Diperbarui 5 jam lalu", like the library in Claude.
export function updated(time:number,now=Date.now()){
  const min=Math.max(0,Math.round((now-time)/60000))
  if(min<1)return 'Diperbarui baru saja'
  if(min<60)return 'Diperbarui '+min+' menit lalu'
  if(min<1440)return 'Diperbarui '+Math.round(min/60)+' jam lalu'
  if(min<2880)return 'Diperbarui kemarin'
  if(min<10080)return 'Diperbarui '+Math.round(min/1440)+' hari lalu'
  const date=new Date(time)
  return 'Diperbarui '+date.toLocaleDateString('id-ID',{day:'numeric',month:'short',...(date.getFullYear()!==new Date(now).getFullYear()?{year:'numeric'}:{})})
}

// Every chat on this device, newest first, with search and a few filters.
export function ChatLibrary(p:Props){
  const [tab,setTab]=useState<Tab>('semua')
  const [query,setQuery]=useState('')
  const [menu,setMenu]=useState('')
  const [shown,setShown]=useState(60)
  const search=useRef<HTMLInputElement>(null)
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='f'){e.preventDefault();search.current?.focus()}
      if(e.key==='Escape')setMenu('')
    }
    const away=(e:MouseEvent)=>{if(!(e.target as HTMLElement).closest?.('.lib-menu,.lib-more'))setMenu('')}
    document.addEventListener('keydown',key);document.addEventListener('mousedown',away)
    return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('mousedown',away)}
  },[])
  const list=useMemo(()=>{
    const words=query.toLowerCase().split(/\s+/).filter(Boolean)
    return [...p.conversations].sort((a,b)=>b.updatedAt-a.updatedAt)
      .filter(c=>tab==='semua'||tab==='proyek'?(tab==='semua'||same(c.workspacePath,p.folder)):(c.files||0)>0)
      .filter(c=>words.every(w=>(c.title+' '+label(c.workspacePath)).toLowerCase().includes(w)))
  },[p.conversations,p.folder,query,tab])
  useEffect(()=>setShown(60),[query,tab])
  const tabs:[Tab,string][]=[['semua','Semua'],['proyek','Proyek ini'],['file','Ada file']]

  return <section className="lib" aria-label="Semua chat">
    <header className="lib-top">
      <h1>Semua chat</h1>
      <label className="lib-search"><Search size={16}/><input ref={search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari chat" aria-label="Cari chat"/><kbd>Ctrl F</kbd></label>
    </header>
    <div className="lib-bar">
      <div className="lib-tabs" role="tablist">{tabs.map(([id,name])=><button key={id} type="button" role="tab" aria-selected={tab===id} className={tab===id?'on':''} onClick={()=>setTab(id)}>{name}</button>)}</div>
      <span className="lib-count">{list.length} chat</span>
      <button type="button" className="lib-new" onClick={p.onNewChat}><SquarePen size={14}/>Chat baru</button>
    </div>
    {!list.length&&<p className="lib-empty">{query?'Tidak ada chat yang cocok dengan “'+query+'”.':tab==='file'?'Belum ada chat yang membuat atau mengubah file.':'Belum ada chat.'}</p>}
    <ul className="lib-list">
      {list.slice(0,shown).map(chat=>{
        const running=p.running.includes(chat.id)
        return <li key={chat.id} className={'lib-row'+(chat.id===p.currentChat?' current':'')}>
          <button type="button" className="lib-open" onClick={()=>p.onOpen(chat)} title={chat.title}>
            <b>{chat.title}</b>
            <span>{running?<><Loader2 size={12} className="sb-spin"/>Sedang berjalan</>:updated(chat.updatedAt)}{!same(chat.workspacePath,p.folder)&&<> · <Folder size={12}/>{label(chat.workspacePath)}</>}</span>
          </button>
          {(chat.files||0)>0&&<span className="lib-files" title={chat.files+' file dibuat atau diubah'}><FileText size={15}/>{chat.files}</span>}
          <button type="button" className="lib-more" aria-label={'Pilihan untuk '+chat.title} aria-haspopup="menu" aria-expanded={menu===chat.id} onClick={()=>setMenu(menu===chat.id?'':chat.id)}><MoreHorizontal size={16}/></button>
          {menu===chat.id&&<div className="lib-menu" role="menu">
            <button type="button" role="menuitem" onClick={()=>{setMenu('');p.onOpen(chat)}}>Buka</button>
            <button type="button" role="menuitem" className="danger" disabled={running} onClick={()=>{setMenu('');p.onDelete(chat.id)}}><Trash2 size={14}/>Hapus</button>
          </div>}
        </li>
      })}
    </ul>
    {list.length>shown&&<button type="button" className="lib-more-rows" onClick={()=>setShown(n=>n+60)}>Tampilkan {Math.min(60,list.length-shown)} lagi</button>}
  </section>
}
