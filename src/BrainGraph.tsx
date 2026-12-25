import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,CircleDashed,Expand,Hourglass,Loader2,Map as MapIcon,Maximize,Minus,Pause,Play,Plus,RefreshCw,Route,Search,Sun,Tornado,TreeDeciduous,TreePalm,X} from 'lucide-react'
import {BrainFlat,type Drawing} from './BrainFlat'
import {BrainSpace} from './BrainSpace'
import {palette} from './brain-gl'
import {hasStages,ringRadius,type Shape} from './brain-shapes'
import {orbitClock} from './brain-light'
import {BrainStudy} from './BrainStudy'
import './brain.css'

const light=['#257de0','#f47230','#00b894','#f2a600','#ee7fac','#008a17','#6a4ce2']
const dark=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef']
const isLight=()=>document.documentElement.dataset.theme==='light'
const relation=(kind:BrainLink['kind'],out:boolean)=>kind==='alur'?(out?'Langkah berikutnya':'Langkah sebelumnya'):kind==='simpan'?(out?'Menyimpan di':'Diisi oleh'):
  kind==='isi'?(out?'Berisi':'Bagian dari'):out?'Memakai':'Dipakai oleh'
const views=[['hitam','Lubang hitam',CircleDashed,'Cahaya dibelokkan menurut persamaan Schwarzschild. Setiap kelompok mengorbit di lingkarannya sendiri.'],
  ['putih','Lubang putih',Sun,'Kebalikan lubang hitam: semuanya mengalir keluar.'],
  ['singularitas','Singularitas',Hourglass,'Bentuk ruang yang melengkung, dari lubang hitam di atas ke lubang putih di bawah.'],
  ['pusaran','Pusaran',Tornado,'Setiap kelompok jadi satu lengan pusaran. Makin dalam, makin banyak hubungannya.'],['kepulauan','Kepulauan',TreePalm,'Setiap kelompok jadi satu pulau, dengan Cik Hermes sebagai mercusuar.'],
  ['beringin','Beringin',TreeDeciduous,'Alur sistem jadi batang, data jadi akar, dan kelompok lain jadi tajuk.'],['alur','Alur pesan',Route,'Ikuti satu pesan melewati setiap tahap, lengkap dengan bagian yang dipakai.'],
  ['peta','Peta ringan',MapIcon,'Gambar datar tanpa gerak, paling ringan untuk laptop.']] as const
type ViewName=Shape|'peta'
// What is worked out and what is only an idea, said on the picture itself.
const truths:Partial<Record<ViewName,string>>={
  hitam:'Lengkung cahaya, warna, dan terang cakram dihitung dari rumus relativitas untuk lubang hitam yang tidak berputar.',
  putih:'Pembelokan cahayanya dihitung. Lubang putih sendiri baru teori, jadi pancarannya tafsiran.',
  singularitas:'Lengkung ruangnya dihitung (paraboloid Flamm). Aliran yang menembus ke bawah tafsiran.',
}
const clockText=new Intl.NumberFormat('id-ID',{maximumFractionDigits:3})
const saved=(key:string)=>{try{return localStorage.getItem(key)}catch{return null}}
const keep=(key:string,value:string)=>{try{localStorage.setItem(key,value)}catch{/* The choice then lasts until the page closes. */}}

export function BrainGraphPage({folder}:{folder:string}){
  const [scope,setScope]=useState<'otak'|'proyek'>('otak')
  const [round,setRound]=useState(0)
  const [loaded,setLoaded]=useState<{key:string;graph?:BrainGraph;error?:string}>()
  const [picked,setPicked]=useState('')
  const [hidden,setHidden]=useState<string[]>([])
  const [query,setQuery]=useState('')
  const [hover,setHover]=useState<{id:string;x:number;y:number}>()
  const [theme,setTheme]=useState(isLight)
  const [view,setView]=useState<ViewName>(()=>views.find(v=>v[0]===saved('brain-world'))?.[0]||'hitam')
  const [moving,setMoving]=useState(()=>saved('brain-motion')?saved('brain-motion')==='on':!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [wide,setWide]=useState(false),[stage,setStage]=useState(''),[note,setNote]=useState('')
  const drawing=useRef<Drawing>(null)
  const [study,setStudy]=useState<SelfLearning>()
  const key=scope+'|'+folder+'|'+round
  useEffect(()=>{
    let live=true
    window.hermes.brainGraph(scope).then(graph=>{if(live)setLoaded({key,graph})},e=>{if(live)setLoaded({key,error:String(e).split('Error: ').at(-1)||'Graph belum bisa dibaca.'})})
    return ()=>{live=false}
  },[key,scope])
  // A lesson learned while the page is open appears by itself.
  useEffect(()=>{
    let live=true
    const load=()=>{window.hermes.selfLearning().then(data=>{if(live)setStudy(data)},()=>{})}
    load()
    const off=window.hermes.onLearned(()=>{load();setRound(n=>n+1)})
    return ()=>{live=false;off()}
  },[])
  const teach=(op:'enable'|'remove'|'restore',value:string|boolean)=>{if(op==='remove')setPicked('');window.hermes.selfLearning(op,value).then(setStudy,()=>setNote('Pelajaran belum bisa diubah. Coba lagi.'))}
  useEffect(()=>{
    const watch=new MutationObserver(()=>setTheme(isLight()))
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return ()=>watch.disconnect()
  },[])
  const graph=loaded?.key===key?loaded.graph:undefined,error=loaded?.key===key?loaded.error:undefined
  const byId=useMemo(()=>new Map(graph?.nodes.map(n=>[n.id,n])),[graph])
  const near=useMemo(()=>{
    const map=new Map<string,{id:string;kind:BrainLink['kind'];out:boolean}[]>()
    const add=(a:string,b:string,kind:BrainLink['kind'],out:boolean)=>{const list=map.get(a);if(list)list.push({id:b,kind,out});else map.set(a,[{id:b,kind,out}])}
    for(const l of graph?.links||[]){add(l.from,l.to,l.kind,true);add(l.to,l.from,l.kind,false)}
    return map
  },[graph])
  const stages=useMemo(()=>!!graph&&hasStages(graph),[graph])
  // The message flow exists only for Cik Hermes itself, not for a project.
  const world:ViewName=view==='alur'&&graph&&!stages?'pusaran':view,flat=world==='peta'
  const colors=!flat?palette:theme?light:dark
  const color=useCallback((group:string)=>colors[graph?.groups.findIndex(g=>g.id===group)??-1]||(theme?'#56647a':'#a5afbe'),[colors,graph,theme])
  const words=query.toLowerCase().split(/\s+/).filter(Boolean)
  const wordKey=words.join(' ')
  const found=useMemo(()=>{
    const list=wordKey.split(' ').filter(Boolean)
    if(!list.length||!graph)return undefined
    // A function name finds the file it is in.
    return graph.nodes.filter(n=>!n.hub&&n.id!=='inti').filter(n=>{const hay=(n.title+' '+(n.path||n.id)+' '+(n.sub||'')+' '+(n.text||'')+' '+(n.rows||[]).map(r=>r.name).join(' ')).toLowerCase();return list.every(w=>hay.includes(w))})
  },[graph,wordKey])
  const node=byId.get(picked)
  const ringOf=(group:string)=>{const i=graph?.groups.findIndex(g=>g.id===group)??-1;return i<0?0:ringRadius(i)}
  const focus=hover?.id||picked
  const lit=useMemo(()=>focus?new Set([focus,...(near.get(focus)||[]).map(n=>n.id)]):found?new Set(found.map(n=>n.id)):undefined,[focus,near,found])

  useEffect(()=>{
    const press=(e:KeyboardEvent)=>{if(e.key==='Escape'){if(picked)setPicked('');else setWide(false)}}
    document.addEventListener('keydown',press)
    return ()=>document.removeEventListener('keydown',press)
  },[picked])
  const open=(id:string)=>{
    setPicked(id);setHover(undefined)
    const n=byId.get(id)
    if(n&&hidden.includes(n.group))setHidden(list=>list.filter(g=>g!==n.group))
  }
  const choose=(next:ViewName)=>{setView(next);keep('brain-world',next);setHover(undefined);setNote('')}
  const setMotion=(on:boolean)=>{setMoving(on);keep('brain-motion',on?'on':'off');setNote('')}
  const onHover=useCallback((id:string,x:number,y:number)=>setHover(old=>id===(old?.id||'')?old:id?{id,x,y}:undefined),[])
  const onSlow=useCallback(()=>{setMoving(false);setNote('Laptop sedang sibuk, jadi geraknya dijeda. Tekan Putar untuk melanjutkan.')},[])
  const onLost=useCallback(()=>{setView('peta');setNote('Gambar 3D tidak bisa dipakai di laptop ini sekarang, jadi peta ringan yang ditampilkan.')},[])
  const switchTo=(next:typeof scope)=>{if(next===scope)return;setScope(next);setPicked('');setHidden([]);setQuery('');setHover(undefined);setStage('')}
  const ties=node?(near.get(node.id)||[]):[]
  const kinds=[...new Set(ties.map(t=>relation(t.kind,t.out)))].sort((a,b)=>Number(a==='Bagian dari')-Number(b==='Bagian dari'))
  const tip=hover&&byId.get(hover.id),step=world==='alur'&&!picked?byId.get(stage):undefined,Play_=moving?Pause:Play
  const item=(n:BrainNode)=><li key={n.id}><button type="button" onClick={()=>open(n.id)}><i style={{background:color(n.group)}}/><span>{n.title}</span></button></li>

  return <section className={'brain'+(wide?' wide':'')} aria-label="Otak Cik Hermes">
    <header className="brain-top">
      <div className="lib-tabs" role="tablist">{([['otak','Otak Cik Hermes'],['proyek','Kode proyek ini']] as const).map(([id,name])=>
        <button key={id} type="button" role="tab" aria-selected={scope===id} className={scope===id?'on':''} onClick={()=>switchTo(id)}>{name}</button>)}</div>
      {graph&&<span className="brain-count">{graph.nodes.filter(n=>!n.hub&&n.id!=='inti').length} bagian · {graph.links.filter(l=>l.kind!=='isi').length} hubungan · {graph.functions.toLocaleString('id-ID')} fungsi
        {graph.found?' · '+graph.found.toLocaleString('id-ID')+' file, yang paling terhubung ditampilkan':graph.partial?' · sebagian file tidak dibaca':''}</span>}
      <button type="button" className="icon-button" aria-label="Baca ulang graph" title="Baca ulang" onClick={()=>setRound(n=>n+1)}><RefreshCw size={15}/></button>
    </header>
    <div className="brain-body">
      <div className={'brain-stage'+(flat?'':' deep')}>
        {graph&&(flat?<BrainFlat ref={drawing} {...{graph,hidden,focus,picked,lit,color,theme,onHover}} onPick={setPicked}/>:
          <BrainSpace ref={drawing} shape={world as Shape} moving={moving} {...{graph,hidden,focus,picked,lit,onHover,onSlow,onLost}} onStage={setStage} onPick={setPicked}/>)}
        {!graph&&<p className="brain-wait" role="status">{error||<><Loader2 size={15} className="sb-spin"/>Membaca isi {scope==='otak'?'Cik Hermes':'proyek'}…</>}</p>}
        {tip&&hover&&<div className="brain-tip" style={{left:'min('+(hover.x+14)+'px, calc(100% - 250px))',top:hover.y+14}}><b>{tip.title}</b>{tip.sub&&<span>{tip.sub}</span>}
          {world==='hitam'&&tip.id!=='inti'&&ringOf(tip.group)>0&&<span>Jam di orbit ini berjalan {clockText.format(orbitClock(ringOf(tip.group)))}× jam di tempat jauh</span>}</div>}
        {!note&&!picked&&!found&&truths[world]&&<p className="brain-truth">{truths[world]}</p>}
        {note&&<p className="brain-note" role="status">{note}</p>}
        {step&&<div className="brain-step"><b>{step.title}</b>{step.text&&<span>{step.text}</span>}</div>}
        <div className="brain-views" role="radiogroup" aria-label="Bentuk graph">{views.filter(v=>v[0]!=='alur'||stages).map(([id,name,Icon,about])=>
          <button key={id} type="button" role="radio" aria-checked={world===id} aria-label={name} title={about} className={world===id?'on':''} onClick={()=>choose(id)}><Icon size={15}/><span>{name}</span></button>)}</div>
        <div className="brain-zoom"><button type="button" aria-label="Perbesar" title="Perbesar" onClick={()=>drawing.current?.zoom(1.3)}><Plus size={15}/></button>
          <button type="button" aria-label="Perkecil" title="Perkecil" onClick={()=>drawing.current?.zoom(1/1.3)}><Minus size={15}/></button>
          <button type="button" aria-label="Tampilkan semua" title="Tampilkan semua" onClick={()=>{setPicked('');drawing.current?.home()}}><Maximize size={14}/></button></div>
        <div className="brain-zoom right">{!flat&&<button type="button" aria-label={moving?'Jeda gerak':'Putar gerak'} title={moving?'Jeda gerak, lebih ringan':'Putar gerak'} onClick={()=>setMotion(!moving)}><Play_ size={14}/></button>}
          <button type="button" aria-label={wide?'Tutup layar lebar':'Layar lebar'} title={wide?'Tutup layar lebar (Esc)':'Layar lebar'} onClick={()=>setWide(!wide)}>{wide?<X size={15}/>:<Expand size={14}/>}</button></div>
      </div>
      <aside className="brain-side">
        <label className="lib-search"><Search size={15}/><input value={query} onChange={e=>{setQuery(e.target.value);setPicked('')}} placeholder={scope==='otak'?'Cari tool, data, fungsi':'Cari file atau fungsi'} aria-label="Cari di graph"/></label>
        {node?<div className="brain-detail">
          <button type="button" className="brain-back" onClick={()=>setPicked('')}><ArrowLeft size={14}/>Semua bagian</button>
          <h2><i style={{background:node.id==='inti'?'var(--ink)':color(node.group)}}/>{node.title}</h2>
          {node.sub&&<p className="brain-sub">{node.sub}</p>}
          {node.path&&<p className="brain-sub"><code>{node.path}</code></p>}
          {node.text&&<p>{node.text}</p>}
          {node.learned&&<button type="button" className="brain-undo" onClick={()=>teach('remove',node.learned!)}>Batalkan pelajaran ini</button>}
          {node.example&&<p>Contoh di chat: “{node.example}”</p>}
          {!!node.rows?.length&&<details open={!ties.length||undefined}><summary>{node.total!==undefined?'Fungsi':node.group==='alur'?'Yang ditentukan':node.group==='skill'?'Panduan di dalamnya':'Tabel'} <small>{node.total??node.rows.length}</small></summary>
            <ul className="brain-fns">{node.rows.map(r=><li key={r.name}><code>{r.name}</code>{r.line?<small>baris {r.line}{r.by?.length?' · dipanggil '+r.by.join(', '):''}</small>:null}</li>)}</ul>
            {(node.total||0)>node.rows.length&&<p className="brain-sub">{node.rows.length} fungsi yang paling dipakai ditampilkan.</p>}</details>}
          {kinds.map(name=>{const list=ties.filter(t=>relation(t.kind,t.out)===name).flatMap(t=>byId.get(t.id)||[]);return <div key={name}><h3>{name} <small>{list.length}</small></h3><ul className="brain-list">{list.map(item)}</ul></div>})}
        </div>:found?<div className="brain-detail"><h3>Hasil <small>{found.length}</small></h3>{found.length?<ul className="brain-list">{found.slice(0,120).map(item)}</ul>:<p>Tidak ada yang cocok.</p>}</div>:
        <div className="brain-groups">{scope==='otak'&&study&&<BrainStudy study={study} change={teach} open={id=>{if(byId.has(id))open(id)}}/>}{graph?.groups.map(g=>{const off=hidden.includes(g.id);return <details key={g.id}>
          <summary><i style={{background:color(g.id)}}/><span>{g.title}</span><small>{g.count}</small></summary>
          <label className="brain-show"><input type="checkbox" checked={!off} onChange={()=>setHidden(off?hidden.filter(x=>x!==g.id):[...hidden,g.id])}/>Tampilkan di graph</label>
          <ul className="brain-list">{graph.nodes.filter(n=>n.group===g.id&&!n.hub).map(item)}</ul></details>})}
          {graph&&<p className="brain-sub">Dibaca langsung dari laptop ini. Membuka halaman ini tidak mengirim apa pun, dan isi chat, ingatan, serta kunci tidak ditampilkan. Pelajaran sendiri hanya menampilkan kalimat yang dipelajari.</p>}</div>}
      </aside>
    </div>
  </section>
}
