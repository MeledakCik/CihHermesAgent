import {lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react'
import {ArrowLeft,ArrowRight,ArrowUp,Blocks,Check,ChevronRight,ExternalLink,FileText,Folder,FolderOpen,Globe2,Maximize2,Minimize2,Monitor,Palette,Play,Plus,RotateCw,Search,Smartphone,Terminal,X} from 'lucide-react'
const ProjectTerminal=lazy(()=>import('./ProjectTerminal'))
type Page='web'|'terminal'|'files'|'tools'|'quick'
const destinations={terminal:['Terminal',Terminal],web:['Halaman',Globe2],files:['File',FolderOpen],tools:['Tool',Blocks],quick:['Perintah cepat',Blocks]} as const
const message=(err:unknown)=>String(err).split('Error: ').at(-1)||'Tindakan gagal.'
const blank:BrowserPanelState={recent:[],historyError:'',tabs:[],active:'',address:'',error:'',loading:false,forward:false,back:false}
export type PanelRequest={view:'web'|'terminal'|'cmd'|'powershell'}
export function WorkspacePanel({advanced,folder,path,reveal,onClose,onTraining,covered}:{advanced:boolean;covered?:boolean;folder:string;path:string;reveal:PanelRequest;onClose:()=>void;onTraining:()=>void}){
  const [web,setWeb]=useState(blank)
  const [page,setPage]=useState<Page>(reveal.view==='web'?'web':'terminal')
  const [expanded,expand]=useState(false)
  const [phone,setPhone]=useState(false)
  const [edit,setEdit]=useState<string|null>(null)
  const [error,setError]=useState('')
  const [catalog,setCatalog]=useState<ToolCatalog>({tasks:{},saved:[]})
  const [files,setFiles]=useState<ProjectFile[]>([])
  const [file,setFile]=useState<{name:string;body:string}>()
  const [filter,setFilter]=useState('')
  const [line,setLine]=useState('')
  const [history,setHistory]=useState<string[]>([])
  const index=useRef(0)
  const [output,setOutput]=useState<ToolResult>()
  const [busy,setBusy]=useState(false)
  const [steps,setSteps]=useState<string[]>([])
  const [name,setName]=useState('')
  const [notice,setNotice]=useState('')
  const slot=useRef<HTMLDivElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const [heading,Icon]=destinations[page]
  const visible=!covered && page==='web' && !!web.active && !web.error
  const fail=(err:unknown)=>setError(message(err))
  const refresh=()=>window.hermes.workspaceTools('catalog').then(setCatalog).catch(fail)
  useEffect(()=>{
    let alive=true
    const unsub=window.hermes.onBrowserState(state=>{if(alive)setWeb(state)})
    void window.hermes.browserPanel('attach').then(state=>{if(alive&&state)setWeb(state)}).catch(fail)
    void refresh()
    return ()=>{alive=false;unsub();void window.hermes.browserPanel('detach').catch(()=>{})}
  },[])
  const [lastReveal,setLastReveal]=useState(reveal)
  if(reveal!==lastReveal){setLastReveal(reveal);setPage(reveal.view==='web'?'web':'terminal');setEdit(null);setError('')}
  useLayoutEffect(()=>{
    const element=slot.current
    if(!element||!visible)return
    function measure(){
      if(!element?.isConnected)return
      const {x,y,width,height}=element.getBoundingClientRect()
      void window.hermes.browserPanel('bounds',{x,y,width,height}).catch(fail)
    }
    const observer=new ResizeObserver(measure)
    observer.observe(element)
    window.addEventListener('resize',measure)
    measure()
    return ()=>{observer.disconnect();window.removeEventListener('resize',measure);void window.hermes.browserPanel('hide').catch(()=>{})}
  },[visible,expanded,phone,web.active,error])
  async function nav(op:string,value?:string){
    setError('');setEdit(null)
    if(op!=='close'&&op!=='forget')setPage('web')
    try{
      const state=await window.hermes.browserPanel(op,value)
      if(state)setWeb(state)
      if(op==='new')requestAnimationFrame(()=>input.current?.focus())
    }catch(err){if(!String(err).includes('tidak terjangkau'))fail(err)}
  }
  async function browse(q=''){
    setFilter(q);setPage('files');setFile(undefined);setError('')
    try{setFiles(await window.hermes.workspaceTools('files'))}catch(err){fail(err)}
  }
  function submit(){
    const value=(edit??web.address).trim()
    if(!value){input.current?.focus();return}
    if(!web.active&&(!/^(?:https?:\/\/|localhost[:/]|127\.0\.0\.1)|^[^\s/]+\.[a-z]{2,}(?:[/?#]|$)/i.test(value)||/\.(?:md|json|txt|tsx?|js|css|py|html)$/i.test(value)&&!value.includes('/')))void browse(value)
    else void nav('go',value)
  }
  function show(next:Page){
    setError('');setNotice('');setEdit(null)
    if(next==='web'){input.current?.focus();return}
    if(next==='files'){void browse();return}
    if(next==='tools')void refresh()
    setPage(next)
  }
  async function run(command:string,id?:string){
    const text=command.trim()
    if(!text||busy)return
    setPage('quick');setLine('');setError('');setNotice('')
    if(!id){setHistory(prev=>[text,...prev].slice(0,40));index.current=0}
    setOutput(undefined)
    if(!id&&text==='clear')return
    if(!id&&text==='help'){await refresh();return}
    setBusy(true)
    try{setOutput(await window.hermes.workspaceTools('run',id?{id}:{line:text}));void refresh()}
    catch(err){fail(err)}finally{setBusy(false)}
  }
  async function save(){
    setBusy(true);setError('')
    try{
      if(!await window.hermes.workspaceTools('save',{trigger:name.trim(),steps}))throw Error('Periksa nama, duplikasi, dan apakah Training aktif.')
      void window.hermes.trainingPanel('sync').catch(()=>{})
      setNotice('Tersimpan. Ketik “'+name.trim()+'” di chat untuk menjalankannya.')
      setName('');setSteps([]);await refresh()
    }catch(err){fail(err)}finally{setBusy(false)}
  }
  const shown=files.filter(f=>f.name.toLowerCase().includes(filter.toLowerCase()))
  return <aside className={'workspace-panel'+(expanded?' expanded':'')} aria-label="Ruang kerja proyek">
    {page!=='terminal'&&<div className="work-strip">
      <div className="work-tabs">
        {web.tabs.map(t=><div className="work-tab" key={t.id} data-active={page==='web'&&t.id===web.active}>
          <button title={t.title} onClick={()=>void nav('select',t.id)}><Globe2 size={14}/><span>{t.title}</span></button>
          <button aria-label={'Tutup '+t.title} onClick={()=>void nav('close',t.id)}><X size={13}/></button>
        </div>)}
        {(!web.active||page!=='web')&&<div className="work-tab" data-active="true"><button title="Beranda panel" onClick={()=>void nav('new')}><Icon size={14}/><span>{page==='web'?'Tab baru':heading}</span></button></div>}
        <button aria-label="Tab baru" title="Tab baru" onClick={()=>void nav('new')}><Plus size={16}/></button>
      </div>
      {advanced&&<><button title="Terminal" aria-label="Terminal proyek" onClick={()=>show('terminal')}><Terminal size={15}/></button>
      <button title="Tool proyek" aria-label="Tool proyek" onClick={()=>show('tools')}><Blocks size={15}/></button></>}
      <button aria-label={expanded?'Bagi layar':'Perbesar'} onClick={()=>expand(!expanded)}>{expanded?<Minimize2 size={14}/>:<Maximize2 size={14}/>}</button>
      <button aria-label="Tutup panel kerja" onClick={onClose}><X size={16}/></button>
    </div>}
    {error&&<div className="work-error" role="alert">{error}<button aria-label="Tutup pesan" onClick={()=>setError('')}><X size={14}/></button></div>}
    {page==='web'&&<div className={web.active?'work-browser':'work-home'}>
      <div className="work-nav">
        {!!web.active&&<>
          <button title="Kembali" disabled={!web.back} onClick={()=>void nav('back')}><ArrowLeft size={15}/></button>
          <button title="Maju" disabled={!web.forward} onClick={()=>void nav('forward')}><ArrowRight size={15}/></button>
          <button title={web.loading?'Hentikan':'Muat ulang'} onClick={()=>void nav(web.loading?'stop':'reload')}>{web.loading?<X size={14}/>:<RotateCw size={14}/>}</button>
        </>}
        <form onSubmit={e=>{e.preventDefault();submit()}}><Search size={15}/><input ref={input} aria-label="Alamat halaman" value={edit??web.address}
          placeholder={web.active?'Masukkan URL':'Cari file atau masukkan URL'} spellCheck={false} onFocus={e=>e.target.select()}
          onChange={e=>setEdit(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setEdit(null);e.currentTarget.blur()}}}/>
          {edit&&<button aria-label="Buka alamat"><ArrowRight size={15}/></button>}
        </form>
        {!!web.active&&<>
          <button aria-label="Pratinjau ponsel" aria-pressed={phone} title={phone?'Lebar penuh':'Pratinjau ponsel'} onClick={()=>setPhone(!phone)}>{phone?<Monitor size={15}/>:<Smartphone size={15}/>}</button>
          {advanced&&<button aria-label="Audit desain" title="Audit desain" disabled={!!web.error||web.loading||busy} onClick={()=>void run('design.audit')}><Palette size={15}/></button>}
        </>}
      </div>
      {web.active?web.error?<div className="work-empty"><Globe2 size={24}/><b>{web.error}</b><button onClick={()=>void nav('reload')}>Coba lagi</button></div>:
        <div ref={slot} className={'web-slot'+(phone?' phone':'')}/>:
        <><div className="work-label"><span>Buka</span><span><Folder size={13}/>{folder}</span></div>
          <div className="work-launch">
            {(['terminal','web','files','tools'] as const).filter(key=>advanced||key==='web'||key==='files').map(key=>{
              const [title,Glyph]=destinations[key]
              return <button key={key} onClick={()=>show(key)}><Glyph size={18}/>{title}</button>
            })}
          </div>
          {advanced&&<div className="work-examples"><span>Jalankan langsung</span>
            {['project.files','cli.versions','computer.info'].map(id=><button key={id} onClick={()=>void run(id)}>{catalog.tasks[id]?.[0]}<ChevronRight size={13}/></button>)}
          </div>}
          {!!web.recent.length&&<div className="recent-pages"><div className="work-label"><span>Terakhir dibuka</span><span>Di perangkat ini</span></div>
            {web.recent.map(url=><div className="recent-page" key={url}>
              <button title={url} onClick={()=>void nav('open',url)}><Globe2 size={14}/><span>{url.replace(/^https?:\/\//,'').replace(/\/$/,'')}</span></button>
              <button aria-label={'Lupakan '+url} title="Hapus dari riwayat" onClick={()=>void nav('forget',url)}><X size={13}/></button>
            </div>)}
          </div>}
          {web.historyError&&<p role="status">{web.historyError}</p>}
        </>}
    </div>}
    {page==='terminal'&&<Suspense fallback={<p role="status">Membuka terminal…</p>}><ProjectTerminal folder={path} label={folder} request={reveal} onHome={()=>setPage('web')} onClose={onClose} expanded={expanded} onExpand={()=>expand(!expanded)}/></Suspense>}
    {page!=='web'&&page!=='terminal'&&<div className="work-body">
      <div className="work-heading"><button aria-label="Beranda panel" onClick={()=>void nav('new')}><ArrowLeft size={15}/></button><b>{heading}</b>
        {page==='quick'&&<button onClick={()=>show('terminal')}>Buka terminal <ExternalLink size={13}/></button>}
        {page==='tools'&&<button onClick={onTraining}>Tinjau usulan <ChevronRight size={13}/></button>}
      </div>
      {page==='quick'&&<>
        <div className="work-scroll console">
          {busy?<p role="status">Menjalankan tool…</p>:output?<>{output.results.map(item=><article key={item.id}><b>{item.label}</b><pre>{item.text}</pre></article>)}
            <button onClick={()=>{setSteps(output.steps);show('tools')}}><Plus size={14}/> Simpan sebagai tool</button></>:
            <><p>Pilih tool atau gabungkan dengan tanda +. Buka terminal untuk PowerShell dan CMD.</p>
              {Object.entries(catalog.tasks).map(([id,[label,alias]])=><button key={id} onClick={()=>void run(id)}><code>{alias}</code>{label}</button>)}</>}
        </div>
        <form className="work-command" onSubmit={e=>{e.preventDefault();void run(line)}}><ChevronRight size={15}/>
          <input aria-label="Perintah cepat" autoFocus placeholder="ls + cek cli" value={line} onChange={e=>setLine(e.target.value)}
            onKeyDown={e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();index.current=Math.max(0,Math.min(history.length,index.current+(e.key==='ArrowUp'?1:-1)));setLine(history[index.current-1]||'')}}}/>
          <button disabled={busy||!line.trim()} aria-label="Jalankan"><ArrowUp size={15}/></button></form>
      </>}
      {page==='tools'&&<div className="work-scroll">
        <button onClick={()=>show('quick')}><Terminal size={14}/>Perintah cepat<ChevronRight size={13}/></button>
        <h3>Tool tersimpan</h3>
        {!catalog.saved.length&&<p>Gabungkan hingga lima langkah, lalu panggil namanya dari chat atau MCP.</p>}
        {catalog.saved.map(row=><button className="saved-tool" key={row.id} disabled={busy} onClick={()=>void run(row.trigger,row.id)}>
          <Play size={14}/><span>{row.trigger}<small>{row.steps.map(k=>catalog.tasks[k]?.[0]).join(' → ')}</small></span><small>{row.uses}×</small>
        </button>)}
        {notice&&<p role="status">{notice}</p>}
        <h3>Buat tool</h3>
        <input aria-label="Nama tool" value={name} maxLength={64} placeholder="Contoh nama tool, cek proyek" onChange={e=>setName(e.target.value)}/>
        <div className="work-steps">{Object.entries(catalog.tasks).map(([id,[label]])=><button key={id} aria-pressed={steps.includes(id)} disabled={!steps.includes(id)&&steps.length>=5} onClick={()=>setSteps(steps.includes(id)?steps.filter(k=>k!==id):[...steps,id])}>{steps.includes(id)?steps.indexOf(id)+1:<Plus size={13}/>} {label}</button>)}</div>
        <button className="save-steps" disabled={!steps.length||!name.trim()||busy} onClick={()=>void save()}><Check size={14}/> Simpan tool</button>
      </div>}
      {page==='files'&&<div className="work-scroll">
        {file?<><button onClick={()=>setFile(undefined)}><ArrowLeft size={14}/>{file.name}</button><pre>{file.body}</pre></>:<>
          <input aria-label="Cari file" placeholder="Cari di folder proyek" value={filter} onChange={e=>setFilter(e.target.value)}/>
          <p>Pratinjau file teks di tingkat teratas folder {folder}.</p>
          {!shown.length&&<p>File tidak ditemukan.</p>}
          {shown.map(f=><button className="work-file" disabled={f.dir} key={f.name} onClick={()=>{setError('');void window.hermes.workspaceTools('file',f.name).then(body=>setFile({name:f.name,body})).catch(fail)}}>{f.dir?<Folder size={14}/>:<FileText size={14}/>}{f.name}</button>)}
        </>}
      </div>}
    </div>}
  </aside>
}
