import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {Terminal} from '@xterm/xterm'
import {FitAddon} from '@xterm/addon-fit'
import {ArrowLeft,ChevronDown,Folder,Plus,SquareTerminal,Trash2,RotateCw,Eraser,X,Maximize2,Minimize2} from 'lucide-react'
import type { PanelRequest } from './WorkspacePanel'
import '@xterm/xterm/css/xterm.css'
import './terminal.css'

type Shell='powershell'|'cmd'
const titles={powershell:'PowerShell',cmd:'CMD'}
type Session={id:string;folder:string;shell:Shell;term:Terminal;fit:FitAddon;host:HTMLDivElement;started:boolean;pid?:number;exit?:number;error?:string}
const sessions=new Map<string,Session>()
const selected=new Map<string,string>()
const listeners=new Set<()=>void>()
const update=()=>listeners.forEach(fn=>fn())
const send=window.hermes.terminal
const items=(folder:string)=>Array.from(sessions.values()).filter(s=>s.folder===folder)
function current(folder:string){
  const tab=sessions.get(selected.get(folder)||'')
  return tab?.folder===folder?tab:items(folder)[0]
}
window.hermes.onTerminal(e=>{
  const tab=sessions.get(e.id)
  if(!tab)return
  if(e.type==='data'){
    tab.term.write(e.text,()=>{if(tab.exit===undefined)void send('ack',tab.id,e.text.length)})
    return
  }
  if(e.type==='ready')tab.pid=e.pid
  else {tab.exit=e.code;tab.error=e.error;tab.term.options.disableStdin=true}
  update()
})
function newTab(folder:string,shell:Shell){
  if(sessions.size>=8)return
  const id=crypto.randomUUID()
  const term=new Terminal({
    fontFamily:'"Cascadia Mono", Consolas, monospace',fontSize:13,lineHeight:1.23,
    cursorStyle:'bar',cursorWidth:2,cursorBlink:true,scrollback:4500,allowProposedApi:false,
    theme:{background:'#14161a',foreground:'#d6dbe4',cursor:'#a9c9ff',selectionBackground:'#3d526e',
      black:'#242730',red:'#fa929b',green:'#90d7ae',yellow:'#e6c38c',blue:'#8ebafa',magenta:'#c5a6ef',cyan:'#82ced9',white:'#d3d9e2',brightBlack:'#929bad'},
    linkHandler:{activate:()=>{}},windowOptions:{},
  })
  const fit=new FitAddon()
  term.loadAddon(fit)
  const host=document.createElement('div')
  host.className='terminal-surface'
  const tab:Session={term,fit,id,host,folder,shell,started:false}
  sessions.set(id,tab)
  selected.set(folder,id)
  term.onData(text=>{
    if(!tab.started||tab.exit!==undefined)return
    for(let i=0;i<text.length;i+=32768)void send('input',id,text.slice(i,i+32768))
  })
  term.onResize(size=>{
    if(tab.started&&tab.exit===undefined)void send('resize',id,size)
    update()
  })
  term.attachCustomKeyEventHandler(e=>{
    if(e.ctrlKey&&e.code==='Backquote')return false
    if(e.ctrlKey&&e.key.toLowerCase()==='c'&&term.hasSelection()){
      if(e.type==='keydown'){e.preventDefault();void navigator.clipboard.writeText(term.getSelection()).catch(()=>{})}
      return false
    }
    if(e.ctrlKey&&e.key.toLowerCase()==='v')return false
    return true
  })
  update()
  return tab
}
function start(tab:Session){
  if(tab.started)return
  tab.started=true
  const {id,folder,shell,term}=tab
  void send('open',id,{folder,shell,cols:term.cols,rows:term.rows}).catch(error=>{
    tab.exit=-1;tab.error=String(error).split('Error: ').at(-1);term.options.disableStdin=true;update()
  })
}
function dispose(tab:Session){
  sessions.delete(tab.id)
  if(tab.started&&tab.exit===undefined)void send('close',tab.id)
  tab.term.dispose()
  tab.host.remove()
  if(selected.get(tab.folder)===tab.id)selected.delete(tab.folder)
  update()
}

const handled=new WeakSet<PanelRequest>()
export default function ProjectTerminal({folder,label,onHome,request,expanded,onExpand,onClose}:{folder:string;label:string;onHome:()=>void;request:PanelRequest;expanded:boolean;onExpand:()=>void;onClose:()=>void}){
  const [,refresh]=useState(0)
  const [menu,setMenu]=useState(false)
  const [confirm,setConfirm]=useState('')
  const [paste,setPaste]=useState<{id:string;text:string}>()
  const slot=useRef<HTMLDivElement>(null)
  const popup=useRef<HTMLDivElement>(null)
  const tab=current(folder)
  useLayoutEffect(()=>{
    const redraw=()=>refresh(n=>n+1)
    listeners.add(redraw)
    const shell=request.view
    if((shell==='cmd'||shell==='powershell')&&!handled.has(request)){
      handled.add(request)
      const previous=items(folder).find(t=>t.shell===shell&&t.exit===undefined)
      if(previous){selected.set(folder,previous.id);redraw();previous.term.focus()}
      else newTab(folder,shell)
    }else if(!current(folder))newTab(folder,'powershell')
    else current(folder)?.term.focus()
    return ()=>{listeners.delete(redraw)}
  },[folder,request])
  useEffect(()=>{
    if(!menu)return
    function outside(e:PointerEvent){if(!popup.current?.contains(e.target as Node))setMenu(false)}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[menu])
  useLayoutEffect(()=>{
    const mount=slot.current
    if(!tab||!mount)return
    const {host,term,id}=tab
    mount.append(host)
    if(!term.element){
      term.open(host)
      term.textarea?.setAttribute('aria-label','Terminal '+titles[tab.shell])
    }
    const resize=()=>{if(host.isConnected&&host.clientWidth>0&&host.clientHeight>0)tab.fit.fit()}
    resize()
    start(tab)
    const observer=new ResizeObserver(resize)
    observer.observe(mount)
    function onPaste(e:ClipboardEvent){
      const text=e.clipboardData?.getData('text/plain')||''
      if(/[\r\n]/.test(text)||text.includes('\x1b')){
        e.stopImmediatePropagation();e.preventDefault()
        setPaste({id,text})
      }
    }
    mount.addEventListener('paste',onPaste,true)
    term.focus()
    return ()=>{observer.disconnect();mount.removeEventListener('paste',onPaste,true);host.remove()}
  },[tab,folder])
  function create(shell:Shell){
    setMenu(false);setConfirm('');setPaste(undefined)
    newTab(folder,shell)
  }
  function close(item:Session){
    if(item.exit===undefined&&confirm!==item.id){setConfirm(item.id);return}
    setConfirm('');setPaste(undefined)
    dispose(item)
    if(!items(folder).length)onHome()
  }
  const target=sessions.get(confirm)
  const max=sessions.size>=8
  return <section className="shell-pane" aria-label="Terminal interaktif" onKeyDown={e=>{
    if(e.key==='Escape'&&(confirm||menu||paste)){setMenu(false);setConfirm('');setPaste(undefined);tab?.term.focus()}
  }}>
    <div className="shell-bar">
      <button title="Kembali ke panel kerja" aria-label="Beranda panel" onClick={onHome}><ArrowLeft size={15}/></button>
      <div className="shell-tabs">
        {items(folder).map((s,i)=><div key={s.id} data-current={s.id===tab?.id}>
          <button onClick={()=>{selected.set(folder,s.id);setPaste(undefined);setConfirm('');update();s.term.focus()}}
            ref={el=>{if(el&&s.id===tab?.id)el.scrollIntoView({block:'nearest',inline:'nearest'})}}
            title={s.exit===undefined?'PID '+(s.pid||'…'):'Sesi berakhir'} aria-pressed={s===tab}>
            <SquareTerminal size={14}/>{titles[s.shell]}{items(folder).filter(o=>o.shell===s.shell).length>1?' '+(i+1):''}
          </button>
          <button aria-label={'Tutup '+titles[s.shell]+' '+(i+1)} onClick={()=>close(s)}><X size={12}/></button>
        </div>)}
      </div>
      <button aria-label="Terminal baru" title={max?'Maksimal 8 sesi':'Terminal baru'} disabled={max} onClick={()=>create(tab?.shell||'powershell')}><Plus size={15}/></button>
      <div className="shell-picker" ref={popup}>
        <button aria-label="Pilih shell" title="Pilih shell" aria-expanded={menu} onClick={()=>setMenu(!menu)}><ChevronDown size={13}/></button>
        {menu&&<div className="shell-menu">{(['powershell','cmd'] as const).map(shell=>
          <button disabled={max} key={shell} onClick={()=>create(shell)}><SquareTerminal size={14}/>{shell==='cmd'?'Command Prompt':'PowerShell'}</button>)}</div>}
      </div>
      <button title="Bersihkan riwayat tampilan" aria-label="Bersihkan riwayat tampilan" disabled={!tab} onClick={()=>{tab?.term.clear();tab?.term.focus()}}><Eraser size={14}/></button>
      <button aria-label={expanded?'Bagi layar':'Perbesar'} onClick={onExpand}>{expanded?<Minimize2 size={14}/>:<Maximize2 size={14}/>}</button>
      <button aria-label="Tutup panel kerja" title="Sembunyikan panel" onClick={onClose}><X size={16}/></button>
    </div>
    <div ref={slot} className="terminal-mount" onClick={()=>tab?.term.focus()}/>
    {!tab&&<div className="shell-notice">Tutup satu sesi di proyek lain. Maksimal delapan terminal aktif.</div>}
    {target&&target.folder===folder?<div className="shell-notice" role="alert">
      Tutup {titles[target.shell]} dan hentikan prosesnya?
      <button onClick={()=>{setConfirm('');tab?.term.focus()}}>Batal</button>
      <button onClick={()=>close(target)}><Trash2 size={13}/>Tutup sesi</button></div>
    :paste&&tab&&paste.id===tab.id?<div className="shell-notice" role="alert">
      Tempel teks yang bisa menjalankan perintah?
      <button onClick={()=>{setPaste(undefined);tab.term.focus()}}>Batal</button>
      <button onClick={()=>{tab.term.paste(paste.text);setPaste(undefined);tab.term.focus()}}>Tempel</button></div>
    :tab&&tab.exit!==undefined&&<div className="shell-notice" role="status">{tab.error||'Proses selesai dengan kode '+tab.exit}
      <button onClick={()=>{dispose(tab);create(tab.shell)}}><RotateCw size={13}/>Buka ulang</button></div>}
    {tab&&<footer><span title={folder}><Folder size={13}/>{label}</span><span>{tab.term.cols} × {tab.term.rows}</span>
      <span>{tab.exit!==undefined?'Selesai':tab.pid?'PID '+tab.pid:'Menghubungkan…'}</span></footer>}
  </section>
}
