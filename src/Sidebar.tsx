import {useEffect, useRef, useState, type ReactNode} from 'react'
import {BookOpen, BrainCircuit, CodeXml, ChevronRight, Library, CircleAlert, CircleUserRound, Folder, FolderOpen, Globe2, Loader2, LogIn, LogOut, MessageSquare, Network, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal, SquarePen, Terminal, Trash2} from 'lucide-react'
import {supabase} from './supabase'
import {UsageSummary} from './UsagePage'
import './sidebar.css'

type Page='editor'|'chat'|'library'|'usage'|'brain'|'skills'|'mcp'|'settings'
type Props={
  mark:ReactNode
  page:Page
  onPage:(page:Page)=>void
  onNewChat:()=>Promise<unknown>|void
  onSearch:()=>void
  onBrowser:()=>void
  onTerminal:()=>void
  onEditor:()=>void
  onPrivate:()=>void
  onAddProject:()=>void
  onSwitchProject:(folder:string)=>Promise<boolean>
  onOpenChat:(id:string)=>Promise<void>|void
  onDeleteChat:(id:string)=>void
  projects:string[]
  folder:string
  conversations:HermesConversation[]
  currentChat:string
  busy:boolean
  running:string[]
  waiting:string[]
  locked:boolean
  advanced:boolean
  onAdvanced:(next:boolean)=>void
  skills:number
  servers:number
  model:{name:string;line:string;online:boolean}
  children?:ReactNode
}

const same=(a:string,b:string)=>a?.replace(/[\\/]+$/,'').toLowerCase()===b?.replace(/[\\/]+$/,'').toLowerCase()
const label=(folder:string)=>folder.split(/[\\/]/).filter(Boolean).at(-1)||folder
function ago(time:number){
  const min=Math.max(0,Math.round((Date.now()-time)/60000))
  if(min<1)return 'baru'
  if(min<60)return min+' mnt'
  if(min<1440)return Math.round(min/60)+' j'
  if(min<10080)return Math.round(min/1440)+' h'
  return new Date(time).toLocaleDateString('id-ID',{day:'numeric',month:'short'})
}
const KEY='cikharmes.sidebar'
function useFold(){
  const [state,set]=useState<{closed:string[];open:string[]}>(()=>{
    try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return {closed:Array.isArray(v.closed)?v.closed:[],open:Array.isArray(v.open)?v.open:[]}}
    catch{return {closed:[],open:[]}}
  })
  useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(state))}catch{/* private window */}},[state])
  return {
    section:(name:string)=>!state.closed.includes(name),
    toggleSection:(name:string)=>set(s=>({...s,closed:s.closed.includes(name)?s.closed.filter(x=>x!==name):[...s.closed,name]})),
    project:(folder:string,current:boolean)=>current?!state.closed.includes('p:'+folder):state.open.includes(folder),
    toggleProject:(folder:string,current:boolean)=>set(s=>current
      ?{...s,closed:s.closed.includes('p:'+folder)?s.closed.filter(x=>x!=='p:'+folder):[...s.closed,'p:'+folder]}
      :{...s,open:s.open.includes(folder)?s.open.filter(x=>x!==folder):[...s.open,folder]}),
  }
}

function useAccount(){
  const [user,set]=useState<{email:string;name:string}>()
  useEffect(()=>{
    if(!supabase)return
    const read=(u?:{email?:string;user_metadata?:Record<string,unknown>}|null)=>set(u?.email?{email:u.email,name:String(u.user_metadata?.full_name||u.user_metadata?.name||u.email.split('@')[0])}:undefined)
    void supabase.auth.getSession().then(({data})=>read(data.session?.user)).catch(()=>{})
    const {data}=supabase.auth.onAuthStateChange((_event,session)=>read(session?.user))
    return ()=>data.subscription.unsubscribe()
  },[])
  return user
}

function ChatRow({chat,current,running,waiting,locked,onOpen,onDelete}:{chat:HermesConversation;current:boolean;running:boolean;waiting:boolean;locked:boolean;onOpen:()=>void;onDelete:()=>void}){
  return <div className={'sb-chat'+(current?' current':'')}>
    <button type="button" className="recent-chat" title={chat.title} aria-current={current?'page':undefined} onClick={onOpen}><span>{chat.title}</span></button>
    {waiting?<CircleAlert className="sb-wait" size={13} aria-label="Menunggu persetujuanmu"/>:running?<Loader2 className="sb-spin" size={13} aria-label="Sedang berjalan"/>:<small>{ago(chat.updatedAt)}</small>}
    {!running&&<button type="button" className="sb-delete" disabled={locked&&current} aria-label={'Hapus '+chat.title} title="Hapus chat" onClick={onDelete}><Trash2 size={13}/></button>}
  </div>
}

export function Sidebar(p:Props){
  const fold=useFold()
  const user=useAccount()
  const [menu,setMenu]=useState(false)
  const [more,setMore]=useState<string[]>([])
  const menuRef=useRef<HTMLDivElement>(null)
  const goto=useRef(p.onPage)
  useEffect(()=>{goto.current=p.onPage})
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if((e.ctrlKey||e.metaKey)&&e.key===','){e.preventDefault();goto.current('settings')}
      if(e.key==='Escape')setMenu(false)
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[])
  useEffect(()=>{
    if(!menu)return
    const away=(e:MouseEvent)=>{if(!menuRef.current?.contains(e.target as Node))setMenu(false)}
    document.addEventListener('mousedown',away)
    return ()=>document.removeEventListener('mousedown',away)
  },[menu])
  const sorted=[...p.conversations].sort((a,b)=>b.updatedAt-a.updatedAt)
  const open=async(chat:HermesConversation)=>{
    if(!same(chat.workspacePath,p.folder)&&!await p.onSwitchProject(chat.workspacePath))return
    await p.onOpenChat(chat.id)
  }
  const fresh=async(folder:string)=>{
    if(!same(folder,p.folder)&&!await p.onSwitchProject(folder))return
    await p.onNewChat()
  }
  const row=(chat:HermesConversation)=><ChatRow key={chat.id} chat={chat} current={chat.id===p.currentChat} running={p.running.includes(chat.id)} waiting={p.waiting.includes(chat.id)} locked={p.locked}
    onOpen={()=>void open(chat)} onDelete={()=>p.onDeleteChat(chat.id)}/>
  const initials=(user?.name||'Cik Hermes').split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()

  const [hinted,setHinted]=useState(()=>{try{return localStorage.getItem('hint-simple-view')==='1'}catch{return true}})
  const seen=()=>{setHinted(true);try{localStorage.setItem('hint-simple-view','1')}catch{/* private window */}}
  return <aside className="sidebar sb">
    <div className="sb-brand">{p.mark}<b>Cik Hermes</b></div>
    <nav className="side-nav sb-nav" aria-label="Navigasi utama">
      <button type="button" className="new-chat" onClick={()=>void p.onNewChat()}><SquarePen size={16}/><span>Chat baru</span></button>
      <button type="button" disabled={p.locked} onClick={p.onSearch} title="Cari perintah dan chat (Ctrl+K)"><Search size={16}/><span>Cari</span><kbd>Ctrl K</kbd></button>
      <button type="button" className={p.page==='chat'?'active':''} onClick={()=>p.onPage('chat')}><MessageSquare size={16}/><span>Chat</span></button>
      <button type="button" className={p.page==='library'?'active':''} onClick={()=>p.onPage('library')} title="Lihat semua chat"><Library size={16}/><span>Semua chat</span></button>
      <button type="button" onClick={p.onBrowser}><Globe2 size={16}/><span>Browser kerja</span></button>
      {p.advanced&&<>
        <button type="button" className={p.page==='editor'?'active':''} onClick={p.onEditor} disabled={p.locked} title="Buka dan ubah file proyek"><CodeXml size={16}/><span>Editor kode</span></button>
        <button type="button" onClick={p.onTerminal} disabled={p.locked} title="Terminal (Ctrl+`)"><Terminal size={16}/><span>Terminal</span><kbd>Ctrl `</kbd></button>
        <button type="button" className={p.page==='skills'?'active':''} onClick={()=>p.onPage('skills')}><BookOpen size={16}/><span>Skills</span><i>{p.skills}</i></button>
        <button type="button" className={p.page==='mcp'?'active':''} onClick={()=>p.onPage('mcp')}><Network size={16}/><span>Server MCP</span><i>{p.servers}</i></button>
      </>}
      {/* Said once, with the switch right here. It is also in the account menu and in the settings. */}
      {!p.advanced&&!hinted&&<div className="sb-hint" role="note"><span>Tampilannya dibuat simpel. Editor kode, Terminal, skill, dan Training ada di Mode lanjutan.</span>
        <div><button type="button" onClick={()=>{seen();p.onAdvanced(true)}}>Nyalakan</button><button type="button" onClick={seen}>Oke</button></div></div>}
    </nav>

    <div className="sb-scroll">
      {(p.advanced||p.projects.length>1)&&<section className="sb-section">
        <div className="sb-head">
          <button type="button" aria-expanded={fold.section('proyek')} onClick={()=>fold.toggleSection('proyek')}>Proyek<ChevronRight size={13}/></button>
          <button type="button" className="sb-icon" disabled={p.busy||p.locked} onClick={p.onAddProject} title="Tambah folder proyek" aria-label="Tambah folder proyek"><Plus size={15}/></button>
        </div>
        {fold.section('proyek')&&[...p.projects].sort((a,b)=>label(a).localeCompare(label(b),'id')).map(folder=>{
          const current=same(folder,p.folder)
          const chats=sorted.filter(c=>same(c.workspacePath,folder))
          const expanded=fold.project(folder,current)
          const all=more.includes(folder)
          const Icon=expanded?FolderOpen:Folder
          return <div className={'sb-folder'+(current?' current':'')} key={folder}>
            <div className="sb-folder-row">
              <button type="button" className="sb-project" title={folder} aria-expanded={expanded} onClick={()=>fold.toggleProject(folder,current)}><Icon size={15}/><span>{label(folder)}</span></button>
              <button type="button" className="sb-icon" disabled={p.busy||p.locked} title={'Chat baru di '+label(folder)} aria-label={'Chat baru di '+label(folder)} onClick={()=>void fresh(folder)}><SquarePen size={13}/></button>
            </div>
            {expanded&&<div className="sb-chats">
              {chats.slice(0,all?undefined:5).map(row)}
              {!chats.length&&<p className="sb-empty">Belum ada chat</p>}
              {chats.length>5&&<button type="button" className="sb-more" onClick={()=>setMore(m=>all?m.filter(x=>x!==folder):[...m,folder])}>{all?'Tampilkan lebih sedikit':'Tampilkan '+(chats.length-5)+' lagi'}</button>}
            </div>}
          </div>
        })}
      </section>}

      {sorted.length>0&&<section className="sb-section">
        <div className="sb-head"><button type="button" aria-expanded={fold.section('terbaru')} onClick={()=>fold.toggleSection('terbaru')}>Terbaru<ChevronRight size={13}/></button></div>
        {fold.section('terbaru')&&<div className="sb-chats flat">{sorted.slice(0,8).map(row)}
          {sorted.length>8&&<button type="button" className="sb-all" onClick={()=>p.onPage('library')}>Lihat semua ({sorted.length})</button>}</div>}
      </section>}
    </div>

    {p.children}
    <div className="sb-foot" ref={menuRef}>
      {menu&&<div className="sb-menu" role="menu">
        <div className="sb-menu-head">{user?<><b>{user.name}</b><span>{user.email}</span></>:<><b>Belum masuk akun</b><span>Chat tetap tersimpan di perangkat ini</span></>}</div>
        <div className="sb-model"><span className={'presence-dot'+(p.model.online?' online':'')}/><div><b>{p.model.name}</b><span>{p.model.line}</span></div></div>
        <UsageSummary conversations={p.conversations} onAll={()=>{setMenu(false);p.onPage('usage')}}/>
        <hr/>
        <button type="button" role="menuitem" onClick={()=>{setMenu(false);p.onPage('settings')}}><Settings2 size={15}/>Pengaturan<kbd>Ctrl ,</kbd></button>
        <button type="button" role="menuitem" onClick={()=>{setMenu(false);p.onPage('brain')}}><BrainCircuit size={15}/>Otak Cik Hermes</button>
        <button type="button" role="menuitem" className="sb-mode" onClick={()=>{setMenu(false);seen();p.onAdvanced(!p.advanced)}}><SlidersHorizontal size={15}/>{p.advanced?'Tampilan sederhana':'Mode lanjutan'}</button>
        <button type="button" role="menuitem" disabled={p.busy||p.locked} onClick={()=>{setMenu(false);p.onPrivate()}}><ShieldCheck size={15}/>Mulai sesi privat</button>
        <hr/>
        {user?<button type="button" role="menuitem" onClick={()=>{setMenu(false);void supabase?.auth.signOut({scope:'local'})}}><LogOut size={15}/>Keluar dari akun</button>
          :<button type="button" role="menuitem" onClick={()=>{setMenu(false);p.onPage('settings')}}><LogIn size={15}/>Masuk ke akun</button>}
      </div>}
      <button type="button" className="sb-account" aria-haspopup="menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}>
        <span className="sb-avatar">{user?initials:<CircleUserRound size={17}/>}</span>
        <span className="sb-who"><b>{user?.name||'Cik Hermes'}</b><small>{p.model.name}</small></span>
        <span className={'presence-dot'+(p.model.online?' online':'')}/>
      </button>
    </div>
  </aside>
}
