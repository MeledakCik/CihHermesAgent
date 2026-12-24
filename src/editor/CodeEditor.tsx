import {useEffect,useLayoutEffect,useMemo,useReducer,useRef,useState} from 'react'
import {goToNextChunk,goToPreviousChunk} from '@codemirror/merge'
import {ensureSyntaxTree} from '@codemirror/language'
import {ArrowDown,ArrowUp,ChevronDown,ChevronRight,CircleAlert,File,FilePlus2,FolderPlus,GitCompare,Loader2,MessageSquare,PanelRight,Pencil,RotateCw,Save,Search,Sparkles,Square,Terminal,Trash2,X} from 'lucide-react'
import {askConfirm} from '../ConfirmDialog'
import {activate,activeTab,closeTab,currentView,endReview,goTo,message,mount,moved,onChange,openFile,projectFor,replaceText,restore,save,setActions,setFolders,show,startReview,sync,takeDisk,track,undoReview,untrack,type Project,type Tab} from './store'
import './editor.css'

export type EditorRequest={path:string;line?:number;at:number}
type Props={folder:string;name:string;request?:EditorRequest;busy:boolean;chat:boolean;onChat:()=>void;onTerminal:()=>void;onDraft:(text:string)=>void}
type Naming={kind:'file'|'folder'|'rename';value:string;from?:string}
type Asking={from:number;to:number;whole:boolean;text:string;id?:string;error?:string;chat?:boolean}
const base=(path:string)=>path.split('/').at(-1)||path
const parent=(path:string)=>path.includes('/')?path.slice(0,path.lastIndexOf('/')+1):''
const maxAsk=16000

// "apptsx" finds src/App.tsx. A match in the file's own name comes before one in its folder.
function score(path:string,query:string){
  const text=path.toLowerCase(),name=base(text)
  if(name.startsWith(query))return 4000-path.length
  if(name.includes(query))return 3000-path.length
  if(text.includes(query))return 2000-path.length
  let at=0
  for(const letter of query){at=text.indexOf(letter,at)+1;if(!at)return 0}
  return 1000-path.length
}

function Tree({project,marks,onOpen,onMenu,tick}:{project:Project;marks:Record<string,string>;onOpen:(path:string)=>void;onMenu:(row:EditorEntry,x:number,y:number)=>void;tick:number}){
  const [rows,setRows]=useState<Record<string,EditorEntry[]>>({})
  const [open,setOpen]=useState(()=>new Set(project.open))
  const [error,setError]=useState('')
  useEffect(()=>{
    let live=true
    void Promise.all(['',...open].map(async path=>[path,await window.hermes.editor('list',project.folder,path).catch(problem=>{if(!path)setError(message(problem));return []})] as const))
      .then(all=>{if(live)setRows(Object.fromEntries(all))})
    return ()=>{live=false}
  },[project,open,tick])
  const toggle=(path:string)=>{
    const next=new Set(open)
    if(!next.delete(path))next.add(path)
    setFolders(project,next);setOpen(next)
  }
  const dirty=(path:string)=>Object.keys(marks).some(name=>name.startsWith(path+'/'))
  const level=(path:string,depth:number):React.ReactNode=>rows[path]?.map(row=><div key={row.path} role="none">
    <button type="button" role="treeitem" aria-expanded={row.dir?open.has(row.path):undefined} aria-selected={project.active===row.path} className={'code-row'+(project.active===row.path?' current':'')} data-mark={row.dir?dirty(row.path)?'M':undefined:marks[row.path]}
      style={{paddingLeft:8+depth*13}} title={row.path} onClick={()=>row.dir?toggle(row.path):onOpen(row.path)} onContextMenu={e=>{e.preventDefault();onMenu(row,e.clientX,e.clientY)}}>
      {row.dir?open.has(row.path)?<ChevronDown size={13}/>:<ChevronRight size={13}/>:<File size={13}/>}<span>{row.name}</span>{!row.dir&&marks[row.path]&&<i title={marks[row.path]==='A'?'File baru':'Berubah sejak commit terakhir'}>{marks[row.path]==='A'?'B':'U'}</i>}
    </button>
    {row.dir&&open.has(row.path)&&level(row.path,depth+1)}
  </div>)
  return <div className="code-tree" role="tree" aria-label="File proyek">{error&&<p className="code-hint">{error}</p>}{level('',0)}{rows['']&&!rows[''].length&&!error&&<p className="code-hint">Folder ini masih kosong. Buat file pertamamu dengan tombol di atas.</p>}</div>
}

function Finder({project,onOpen,onClose}:{project:Project;onOpen:(path:string)=>void;onClose:()=>void}){
  const [names,setNames]=useState<string[]>()
  const [query,setQuery]=useState('')
  const [at,setAt]=useState(0)
  useEffect(()=>{let live=true;void window.hermes.editor('names',project.folder).then(found=>{if(live)setNames(found.names)},()=>{if(live)setNames([])});return ()=>{live=false}},[project])
  const rows=useMemo(()=>{
    const want=query.trim().toLowerCase().replace(/\\/g,'/').replace(/\s+/g,'')
    if(!want)return [...new Set([...project.tabs.map(tab=>tab.path),...(names||[])])].slice(0,50)
    return (names||[]).map(path=>({path,n:score(path,want)})).filter(row=>row.n>0).sort((a,b)=>b.n-a.n).slice(0,50).map(row=>row.path)
  },[names,query,project])
  const pick=(path?:string)=>{if(path){onClose();onOpen(path)}}
  return <div className="code-finder-back" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className="code-finder" role="dialog" aria-label="Buka file">
    <input autoFocus aria-label="Nama file" placeholder="Ketik nama file" value={query} spellCheck={false} onChange={e=>{setQuery(e.target.value);setAt(0)}} onKeyDown={e=>{
      if(e.key==='Escape'){e.stopPropagation();onClose()}
      if(e.key==='Enter')pick(rows[at])
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setAt(n=>Math.max(0,Math.min(rows.length-1,n+(e.key==='ArrowDown'?1:-1))))}
    }}/>
    <div role="listbox" aria-label="Hasil">{rows.map((path,i)=><button type="button" role="option" aria-selected={i===at} key={path} ref={el=>{if(i===at)el?.scrollIntoView({block:'nearest'})}} onClick={()=>pick(path)}><File size={13}/><b>{base(path)}</b><span>{parent(path)}</span></button>)}
      {!rows.length&&<p className="code-hint">{names?'Tidak ada file yang cocok.':'Membaca daftar file…'}</p>}</div>
  </div></div>
}

// The search reads the disk. Files with unsaved text are searched as they look in the editor, so line numbers fit.
function withUnsaved(project:Project,found:EditorSearch,text:string,exact:boolean):EditorSearch{
  const open=project.tabs.filter(tab=>tab.dirty)
  if(!open.length)return found
  const fold=(value:string)=>exact?value:value.toLowerCase(),rows=found.rows.filter(row=>!open.some(tab=>tab.path===row.path))
  for(const tab of open)for(const [i,line] of tab.state.doc.toString().split('\n').entries()){
    const col=fold(line).indexOf(fold(text)),from=Math.max(0,col-40)
    if(col>=0&&rows.length<600)rows.push({path:tab.path,line:i+1,col,text:line.slice(from,from+200),at:col-from})
  }
  return {rows,files:new Set(rows.map(row=>row.path)).size,partial:found.partial}
}

function SearchFiles({project,onOpen}:{project:Project;onOpen:(path:string,line:number,col:number)=>void}){
  const [text,setText]=useState('')
  const [exact,setExact]=useState(false)
  const [found,setFound]=useState<EditorSearch>()
  const [state,setState]=useState('')
  const run=useRef(0)
  useEffect(()=>{
    const mine=++run.current
    if(text.trim().length<2)return
    const timer=window.setTimeout(()=>{
      setState('Mencari…')
      void window.hermes.editor('search',project.folder,{text,exact}).then(rows=>{if(mine===run.current){setFound(withUnsaved(project,rows,text,exact));setState('')}},error=>{if(mine===run.current)setState(message(error))})
    },300)
    return ()=>window.clearTimeout(timer)
  },[text,exact,project])
  const shown=text.trim().length<2?undefined:found
  const groups=[...Map.groupBy(shown?.rows||[],row=>row.path)]
  return <div className="code-search">
    <input autoFocus aria-label="Cari di semua file" placeholder="Cari di semua file" value={text} spellCheck={false} onChange={e=>setText(e.target.value)}/>
    <label><input type="checkbox" checked={exact} onChange={e=>setExact(e.target.checked)}/>Bedakan huruf besar dan kecil</label>
    <p className="code-hint" role="status">{state||(shown?shown.rows.length?shown.rows.length+(shown.partial?'+':'')+' hasil di '+shown.files+' file':'Tidak ditemukan.'+(shown.partial?' Sebagian file belum diperiksa.':''):'Minimal dua huruf. node_modules, hasil build, dan file rahasia tidak ikut dicari.')}</p>
    <div>{groups.map(([path,rows])=><section key={path}><b title={path}>{base(path)}<span>{parent(path)}</span></b>
      {rows.map(row=><button type="button" key={row.line} onClick={()=>onOpen(path,row.line,row.col)}><small>{row.line}</small><code>{row.text.slice(0,row.at).trimStart()}<mark>{row.text.slice(row.at,row.at+text.length)}</mark>{row.text.slice(row.at+text.length)}</code></button>)}</section>)}</div>
  </div>
}

export default function CodeEditor({folder,name,request,busy,chat,onChat,onTerminal,onDraft}:Props){
  const project=projectFor(folder)
  const [,redraw]=useReducer((n:number)=>n+1,0)
  const [side,setSide]=useState<'files'|'search'>('files')
  const [finder,setFinder]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [naming,setNaming]=useState<Naming>()
  const [menu,setMenu]=useState<{row:EditorEntry;x:number;y:number}>()
  const [asking,setAsking]=useState<Asking>()
  const [tick,again]=useReducer((n:number)=>n+1,0)
  const [marks,setMarks]=useState<{git:boolean;files:Record<string,string>}>({git:false,files:{}})
  const slot=useRef<HTMLDivElement>(null)
  const askRef=useRef<string>(undefined)
  const agent=useRef(false)
  const tab=activeTab(project)
  const fail=(problem:unknown)=>setError(message(problem))
  const open=(path:string,line?:number,col?:number)=>{setError('');void openFile(project,path,line,col).then(row=>{show(row,true);redraw()},fail)}

  useLayoutEffect(()=>{
    const off=onChange(redraw)
    const unmount=mount(slot.current!)
    void restore(project).then(()=>show(activeTab(project)))
    return ()=>{off();unmount();untrack();if(askRef.current)void window.hermes.editor('stop',folder,askRef.current)}
  },[project,folder])
  useLayoutEffect(()=>{show(tab)},[tab])
  useEffect(()=>{if(request)void openFile(project,request.path,request.line).then(row=>{show(row,true);redraw()},fail)},[request,project])
  // The agent's last write can land just after its answer, so it still counts as the agent's for a few seconds.
  useEffect(()=>{if(busy){agent.current=true;return}const timer=window.setTimeout(()=>{agent.current=false},5000);return ()=>window.clearTimeout(timer)},[busy])
  useEffect(()=>{
    let n=0
    const look=()=>{
      if(document.hidden)return
      void sync(project,agent.current).catch(()=>{})
      if(n%3===0)again()
      if(n%5===0)void window.hermes.editor('changes',folder).then(setMarks,()=>{})
      n++
    }
    look()
    const timer=window.setInterval(look,1500)
    return ()=>window.clearInterval(timer)
  },[project,folder])
  useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(''),4500);return ()=>window.clearTimeout(timer)},[notice])
  useEffect(()=>{if(!menu)return;const away=()=>setMenu(undefined);window.addEventListener('pointerdown',away);return ()=>window.removeEventListener('pointerdown',away)},[menu])

  const store=async(row:Tab|undefined,force=false)=>{
    if(!row)return
    setError('')
    try{await save(project,row,force);void window.hermes.editor('changes',folder).then(setMarks,()=>{})}catch(problem){fail(problem)}
  }
  const close=async(row:Tab)=>{
    if(row.dirty){
      if(!await askConfirm({title:'Tutup '+base(row.path)+' tanpa menyimpan?',text:'Perubahan yang belum disimpan di file ini akan hilang.',confirm:'Tutup tanpa simpan',danger:true}))return
    }
    if(asking&&row===tab)stopAsk()
    closeTab(project,row)
  }
  const beginAsk=()=>{
    const view=currentView()
    if(!view||!tab||askRef.current)return
    const {doc,selection:{main}}=view.state
    let from=doc.lineAt(main.from).from,to=doc.lineAt(main.to).to,whole=false
    if(main.empty){
      if(doc.length<=6000){from=0;to=doc.length;whole=true}
      else{
        // Without a selection the function or block around the cursor is meant.
        let node=ensureSyntaxTree(view.state,main.head,200)?.resolveInner(main.head,-1)
        while(node?.parent?.parent)node=node.parent
        if(node?.parent&&node.to-node.from<=maxAsk){from=doc.lineAt(node.from).from;to=doc.lineAt(node.to).to}
      }
    }
    setAsking({from,to,whole,text:''})
  }
  const stopAsk=()=>{
    if(askRef.current)void window.hermes.editor('stop',folder,askRef.current)
    askRef.current=undefined;untrack();setAsking(undefined);currentView()?.focus()
  }
  const lines=(row:Tab,from:number,to:number)=>{
    const {doc}=row.state,a=doc.lineAt(Math.min(from,doc.length)).number,b=doc.lineAt(Math.min(to,doc.length)).number
    return a===b?'baris '+a:'baris '+a+'–'+b
  }
  const sendAsk=async()=>{
    if(!asking?.text.trim()||!tab||askRef.current)return
    const row=tab,{doc}=row.state,target=doc.sliceString(asking.from,asking.to),id=crypto.randomUUID()
    const range=track(row,asking.from,asking.to)
    askRef.current=id
    setAsking({...asking,id,error:undefined,chat:false})
    try{
      const answer=await window.hermes.editor('ask',folder,{id,path:row.path,before:doc.sliceString(Math.max(0,asking.from-3000),asking.from),target,after:doc.sliceString(asking.to,asking.to+1500),instruction:asking.text})
      if(askRef.current!==id)return
      const now=row.state.doc
      if(now.sliceString(range.from,range.to)!==target)throw Error('Bagian ini kamu ubah selagi Cik Hermes bekerja. Coba minta lagi.')
      askRef.current=undefined;untrack();setAsking(undefined)
      if(answer.code===target){setNotice('Cik Hermes merasa tidak ada yang perlu diubah.');return}
      const before=now.toString()
      startReview(row,'ask','Usulan Cik Hermes · '+answer.model,before,replaceText(row,before.slice(0,range.from)+answer.code+before.slice(range.to)))
      const view=currentView()
      if(view&&activeTab(project)===row)view.focus()
    }catch(problem){
      if(askRef.current!==id)return
      askRef.current=undefined;untrack()
      const text=message(problem),chatOnly=text.includes('LEWAT_CHAT')
      setAsking(old=>old&&{...old,id:undefined,chat:true,error:chatOnly?'Model yang kamu pakai hanya bisa bekerja lewat chat. Kirim permintaan ini ke chat, hasilnya tetap bisa ditinjau di sini.':text})
    }
  }
  const toChat=(row:Tab,from:number,to:number,whole:boolean,text='')=>{
    onDraft('Di file '+row.path+(whole?'':' '+lines(row,from,to))+': '+text)
    if(asking)stopAsk()
  }
  const chatAbout=()=>{
    if(!tab)return
    const {main}=tab.state.selection
    toChat(tab,main.from,main.to,main.empty)
  }
  const compare=async()=>{
    if(!tab)return
    if(tab.review?.kind==='git'){endReview(tab);return}
    if(tab.review)return
    try{
      const row=tab,head=await window.hermes.editor('head',folder,row.path)
      if(head===row.state.doc.toString()){setNotice('File ini sama dengan commit terakhir.');return}
      startReview(row,'git','Dibandingkan dengan commit terakhir',head)
    }catch(problem){fail(problem)}
  }
  const accept=async(row:Tab)=>{endReview(row);await store(row)}
  const reject=async(row:Tab)=>{const disk=row.review?.kind==='disk';undoReview(row);if(disk)await store(row)}
  const finishName=async()=>{
    if(!naming)return
    const value=naming.value.trim().replace(/\\/g,'/').replace(/\/+$/,'')
    if(!value||value===naming.from){setNaming(undefined);return}
    try{
      if(naming.kind==='rename'){moved(project,naming.from!,await window.hermes.editor('rename',folder,{from:naming.from!,to:value}))}
      else{
        const made=await window.hermes.editor('create',folder,{path:value,dir:naming.kind==='folder'})
        const parts=made.split('/')
        const depth=parts.length-(naming.kind==='folder'?0:1)
        setFolders(project,new Set([...project.open,...Array.from({length:depth},(_,i)=>parts.slice(0,i+1).join('/'))]))
        if(naming.kind==='file')open(made)
      }
      setNaming(undefined);setError('');again()
    }catch(problem){fail(problem)}
  }
  const remove=async(row:EditorEntry)=>{
    if(!await askConfirm({title:'Hapus '+row.name+'?',text:(row.dir?'Folder ini dan semua isinya':'File ini')+' dipindahkan ke Recycle Bin, jadi masih bisa dikembalikan dari sana.',confirm:'Hapus',danger:true}))return
    try{
      await window.hermes.editor('trash',folder,row.path)
      for(const item of [...project.tabs])if(item.path===row.path||item.path.startsWith(row.path+'/'))closeTab(project,item)
      again()
    }catch(problem){fail(problem)}
  }
  // The shortcuts are the ones people know from VS Code. They work anywhere on this page, except where the chat uses the key.
  const handlers=useRef({beginAsk,store,close,tab})
  useEffect(()=>{handlers.current={beginAsk,store,close,tab};setActions({save:()=>void store(tab),ask:beginAsk})})
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(!e.ctrlKey||e.altKey||e.metaKey)return
      const letter=e.key.toLowerCase(),now=handlers.current
      if(letter==='p'&&!e.shiftKey){e.preventDefault();setFinder(true)}
      else if(letter==='f'&&e.shiftKey){e.preventDefault();setSide('search')}
      else if(letter==='w'&&!e.shiftKey){e.preventDefault();if(now.tab)void now.close(now.tab)}
      else if(letter==='s'&&!e.shiftKey&&!e.defaultPrevented){e.preventDefault();void now.store(now.tab)}
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[])

  const head=tab?.state.selection.main.head??0,line=tab?.state.doc.lineAt(head)
  const chunk=(next:boolean)=>{const view=currentView();if(view){(next?goToNextChunk:goToPreviousChunk)(view);view.focus()}}
  return <section className="code-editor" aria-label="Editor kode">
    <div className="code-side">
      <div className="code-side-head"><b title={folder}>{side==='files'?name:'Cari'}</b>
        {side==='files'&&<><button type="button" title="File baru" aria-label="File baru" onClick={()=>setNaming({kind:'file',value:tab?parent(tab.path):''})}><FilePlus2 size={15}/></button>
          <button type="button" title="Folder baru" aria-label="Folder baru" onClick={()=>setNaming({kind:'folder',value:tab?parent(tab.path):''})}><FolderPlus size={15}/></button></>}
        <button type="button" title="Cari di semua file (Ctrl+Shift+F)" aria-label="Cari di semua file" aria-pressed={side==='search'} onClick={()=>setSide(side==='search'?'files':'search')}>{side==='search'?<X size={15}/>:<Search size={15}/>}</button></div>
      {naming&&<form className="code-name" onSubmit={e=>{e.preventDefault();void finishName()}}><label>{naming.kind==='rename'?'Nama atau lokasi baru':naming.kind==='folder'?'Folder baru':'File baru'}
        <input autoFocus value={naming.value} placeholder={naming.kind==='folder'?'src/komponen':'src/halaman.tsx'} spellCheck={false} onChange={e=>setNaming({...naming,value:e.target.value})} onKeyDown={e=>{if(e.key==='Escape')setNaming(undefined)}}/></label></form>}
      {side==='files'?<Tree key={folder+[...project.open].length} project={project} marks={marks.files} tick={tick} onOpen={open} onMenu={(row,x,y)=>setMenu({row,x,y})}/>:<SearchFiles project={project} onOpen={open}/>}
    </div>
    <div className="code-main">
      <div className="code-tabs">
        <div role="tablist" aria-label="File terbuka">{project.tabs.map(row=><div key={row.path} className={'code-tab'+(row===tab?' current':'')} onAuxClick={e=>{if(e.button===1)void close(row)}}>
          <button type="button" role="tab" aria-selected={row===tab} title={row.path} ref={el=>{if(row===tab)el?.scrollIntoView({block:'nearest',inline:'nearest'})}} onClick={()=>{if(asking)stopAsk();activate(project,row);show(row,true)}}>{row.conflict?<CircleAlert size={13}/>:row.review&&row.review.kind!=='git'?<Sparkles size={13}/>:null}<span>{base(row.path)}</span></button>
          <button type="button" className={row.dirty?'unsaved':''} title={row.dirty?'Belum disimpan · tutup':'Tutup (Ctrl+W)'} aria-label={'Tutup '+row.path+(row.dirty?', belum disimpan':'')} onClick={()=>void close(row)}><X size={13}/></button>
        </div>)}</div>
        <div className="code-tools">
          {tab&&<><button type="button" className="ask" title="Minta Cik Hermes mengubah kode ini (Ctrl+I)" onClick={beginAsk}><Sparkles size={14}/>Ubah dengan AI</button>
            <button type="button" title="Tanya soal kode ini di chat" aria-label="Tanya di chat" onClick={chatAbout}><MessageSquare size={15}/></button>
            {marks.git&&<button type="button" title="Bandingkan dengan commit terakhir" aria-label="Bandingkan dengan commit terakhir" aria-pressed={tab.review?.kind==='git'} disabled={!!tab.review&&tab.review.kind!=='git'} onClick={()=>void compare()}><GitCompare size={15}/></button>}
            <button type="button" title="Simpan (Ctrl+S)" aria-label="Simpan" disabled={!tab.dirty||tab.saving} onClick={()=>void store(tab)}><Save size={15}/></button></>}
          <button type="button" title="Terminal (Ctrl+`)" aria-label="Terminal di editor" onClick={onTerminal}><Terminal size={15}/></button>
          <button type="button" title={chat?'Sembunyikan chat':'Tampilkan chat'} aria-label={chat?'Sembunyikan chat':'Tampilkan chat'} aria-pressed={chat} onClick={onChat}><PanelRight size={15}/></button>
        </div>
      </div>
      {error&&<div className="code-bar bad" role="alert"><CircleAlert size={14}/><span>{error}</span><button type="button" aria-label="Tutup pesan" onClick={()=>setError('')}><X size={13}/></button></div>}
      {tab?.conflict&&<div className="code-bar warn" role="alert"><CircleAlert size={14}/><span>{tab.conflict==='missing'?'File ini sudah tidak ada di folder proyek. Isinya masih ada di sini.':'File ini berubah di disk, dan kamu punya perubahan yang belum disimpan.'}</span>
        {tab.conflict==='missing'?<><button type="button" onClick={()=>void store(tab,true)}>Simpan lagi</button><button type="button" onClick={()=>void close(tab)}>Tutup</button></>
          :<><button type="button" onClick={()=>takeDisk(tab)}><RotateCw size={13}/>Pakai versi disk</button><button type="button" onClick={()=>void store(tab,true)}>Simpan punyaku</button></>}</div>}
      {tab?.review&&<div className="code-bar review" role="status"><Sparkles size={14}/><span>{tab.review.label} · {tab.review.count} bagian berbeda</span>
        <button type="button" title="Perubahan sebelumnya" aria-label="Perubahan sebelumnya" onClick={()=>chunk(false)}><ArrowUp size={13}/></button><button type="button" title="Perubahan berikutnya" aria-label="Perubahan berikutnya" onClick={()=>chunk(true)}><ArrowDown size={13}/></button>
        {tab.review.kind==='git'?<button type="button" onClick={()=>endReview(tab)}>Selesai</button>:<><button type="button" onClick={()=>void reject(tab)}>Kembalikan semua</button><button type="button" className="main" onClick={()=>void accept(tab)}>Terima semua</button></>}</div>}
      {notice&&<div className="code-bar" role="status"><span>{notice}</span></div>}
      {asking&&tab&&<form className="code-ask" onSubmit={e=>{e.preventDefault();void sendAsk()}}>
        <div><Sparkles size={15}/><input autoFocus aria-label="Permintaan perubahan" readOnly={!!asking.id} placeholder="Mau diubah jadi gimana?" value={asking.text} onChange={e=>setAsking({...asking,text:e.target.value})} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();stopAsk()}}}/>
          {asking.id?<button type="button" onClick={stopAsk}><Square size={11} fill="currentColor"/>Hentikan</button>:<button className="main" disabled={!asking.text.trim()||asking.to-asking.from>maxAsk}>Ubah</button>}</div>
        <small role="status">{asking.id?<><Loader2 className="spin" size={12}/>Cik Hermes sedang menulis perubahan…</>:asking.error?<em>{asking.error}</em>:asking.to-asking.from>maxAsk?<em>Bagian ini terlalu panjang. Pilih beberapa baris saja.</em>:<>Untuk {asking.whole?'seluruh file':lines(tab,asking.from,asking.to)}. Hasilnya bisa kamu tinjau dulu.</>}
          {asking.chat&&!asking.id&&<button type="button" onClick={()=>toChat(tab,asking.from,asking.to,asking.whole,asking.text)}>Kirim ke chat</button>}</small>
      </form>}
      <div className="code-slot" data-empty={!tab}>
        <div ref={slot} className="code-view"/>
        {!tab&&<div className="code-empty"><h2>Buka file untuk mulai</h2><p>Pilih file di kiri, atau tekan <kbd>Ctrl P</kbd> lalu ketik namanya. Mau dibuatkan? Minta saja lewat chat di samping.</p><button type="button" onClick={()=>setFinder(true)}><Search size={14}/>Cari file</button></div>}
      </div>
      <footer className="code-foot">{tab&&line?<><span title={tab.path}>{tab.path}</span><span role="status">{tab.saving?'Menyimpan…':tab.dirty?'Belum disimpan':'Tersimpan'}</span><button type="button" title="Ke awal file" onClick={()=>{goTo(tab,1);currentView()?.focus()}}>Baris {line.number}, kolom {head-line.from+1}</button><span>{tab.kind}</span></>:<span>{name}</span>}</footer>
    </div>
    {finder&&<Finder project={project} onOpen={open} onClose={()=>{setFinder(false);currentView()?.focus()}}/>}
    {menu&&<div className="code-menu" role="menu" style={{left:Math.min(menu.x,window.innerWidth-190),top:Math.min(menu.y,window.innerHeight-160)}} onPointerDown={e=>e.stopPropagation()}>
      <button type="button" role="menuitem" onClick={()=>{setNaming({kind:'file',value:menu.row.dir?menu.row.path+'/':parent(menu.row.path)});setMenu(undefined)}}><FilePlus2 size={14}/>File baru di sini</button>
      <button type="button" role="menuitem" onClick={()=>{setNaming({kind:'rename',value:menu.row.path,from:menu.row.path});setMenu(undefined)}}><Pencil size={14}/>Ganti nama</button>
      <button type="button" role="menuitem" onClick={()=>{const {row}=menu;setMenu(undefined);void remove(row)}}><Trash2 size={14}/>Hapus</button>
    </div>}
  </section>
}
