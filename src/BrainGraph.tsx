import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,Loader2,Maximize,Minus,Plus,RefreshCw,Search} from 'lucide-react'
import {layout} from './brain-layout'
import './brain.css'

const light=['#257de0','#f47230','#00b894','#f2a600','#ee7fac','#008a17','#6a4ce2']
const dark=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef']
const isLight=()=>document.documentElement.dataset.theme==='light'
const relation=(kind:BrainLink['kind'],out:boolean)=>kind==='alur'?(out?'Langkah berikutnya':'Langkah sebelumnya'):kind==='simpan'?(out?'Menyimpan di':'Diisi oleh'):
  kind==='isi'?(out?'Berisi':'Bagian dari'):out?'Memakai':'Dipakai oleh'
type View={x:number;y:number;k:number}

export function BrainGraphPage({folder}:{folder:string}){
  const [scope,setScope]=useState<'otak'|'proyek'>('otak')
  const [round,setRound]=useState(0)
  const [loaded,setLoaded]=useState<{key:string;graph?:BrainGraph;error?:string}>()
  const [picked,setPicked]=useState('')
  const [hidden,setHidden]=useState<string[]>([])
  const [query,setQuery]=useState('')
  const [hover,setHover]=useState<{id:string;x:number;y:number}>()
  const [theme,setTheme]=useState(isLight)
  const canvas=useRef<HTMLCanvasElement>(null),view=useRef<View>({x:0,y:0,k:0}),drag=useRef<{x:number;y:number;moved:boolean}|undefined>(undefined)
  const key=scope+'|'+folder+'|'+round
  useEffect(()=>{
    let live=true
    window.hermes.brainGraph(scope).then(graph=>{if(live)setLoaded({key,graph})},e=>{if(live)setLoaded({key,error:String(e).split('Error: ').at(-1)||'Graph belum bisa dibaca.'})})
    return ()=>{live=false}
  },[key,scope])
  useEffect(()=>{
    const watch=new MutationObserver(()=>setTheme(isLight()))
    watch.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return ()=>watch.disconnect()
  },[])
  const graph=loaded?.key===key?loaded.graph:undefined,error=loaded?.key===key?loaded.error:undefined
  const placed=useMemo(()=>graph&&layout(graph),[graph])
  const byId=useMemo(()=>new Map(graph?.nodes.map(n=>[n.id,n])),[graph])
  const near=useMemo(()=>{
    const map=new Map<string,{id:string;kind:BrainLink['kind'];out:boolean}[]>()
    const add=(a:string,b:string,kind:BrainLink['kind'],out:boolean)=>{const list=map.get(a);if(list)list.push({id:b,kind,out});else map.set(a,[{id:b,kind,out}])}
    for(const l of graph?.links||[]){add(l.from,l.to,l.kind,true);add(l.to,l.from,l.kind,false)}
    return map
  },[graph])
  const colors=theme?light:dark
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
  const shown=useCallback((id:string)=>{const n=byId.get(id);return !!n&&!hidden.includes(n.group)},[byId,hidden])

  const draw=useCallback(()=>{
    const el=canvas.current
    if(!el||!graph||!placed)return
    const w=el.clientWidth,h=el.clientHeight,dpr=window.devicePixelRatio||1
    if(!w||!h)return
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
    if(!view.current.k)view.current={x:placed.home.x,y:placed.home.y,k:Math.min(2,w/placed.home.w,h/placed.home.h)}
    const c=el.getContext('2d')!,{x,y,k}=view.current,css=getComputedStyle(document.documentElement)
    const ink=css.getPropertyValue('--ink').trim(),dim=css.getPropertyValue('--dim').trim(),paper=css.getPropertyValue('--paper').trim()
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
    const at=(id:string)=>{const s=placed.spots.get(id);return s&&{x:w/2+(s.x+x)*k,y:h/2+(s.y+y)*k,r:Math.max(1.6,s.r*Math.min(1.5,Math.max(.55,k)))}}
    const focus=hover?.id||picked
    const lit=focus?new Set([focus,...(near.get(focus)||[]).map(n=>n.id)]):found?new Set(found.map(n=>n.id)):undefined
    for(const g of placed.clusters){
      if(hidden.includes(g.id))continue
      c.beginPath();c.arc(w/2+(g.x+x)*k,h/2+(g.y+y)*k,g.r*k,0,7);c.globalAlpha=.07;c.fillStyle=color(g.id);c.fill()
    }
    // Lines bend towards the core, so the bundles between clusters stay readable.
    const line=(l:BrainLink,strong:boolean)=>{
      const a=at(l.from),b=at(l.to)
      if(!a||!b)return
      const mx=(a.x+b.x)/2,my=(a.y+b.y)/2,cx=w/2+x*k,cy=h/2+y*k,bend=l.kind==='pakai'||l.kind==='simpan'?.35:0
      c.beginPath();c.moveTo(a.x,a.y);c.quadraticCurveTo(mx+(cx-mx)*bend,my+(cy-my)*bend,b.x,b.y)
      c.strokeStyle=strong||l.kind==='alur'?color(byId.get(l.from)!.group):dim
      c.globalAlpha=strong?.8:lit?.04:l.kind==='alur'?.8:l.kind==='isi'?(l.from==='inti'?.35:.07):.13
      c.lineWidth=strong||l.kind==='alur'?1.6:.8;c.stroke()
    }
    const visible=graph.links.filter(l=>shown(l.from)&&shown(l.to)),strong=(l:BrainLink)=>!!focus&&(l.from===focus||l.to===focus)
    for(const l of visible)if(!strong(l))line(l,false)
    for(const l of visible)if(strong(l))line(l,true)
    const names:{text:string;x:number;y:number;r:number;rank:number}[]=[]
    for(const n of graph.nodes){
      const p=at(n.id)
      if(!p||!shown(n.id)||p.x<-20||p.y<-20||p.x>w+20||p.y>h+20)continue
      const on=!lit||lit.has(n.id)||n.id==='inti'
      c.globalAlpha=on?1:.16;c.beginPath();c.arc(p.x,p.y,p.r,0,7)
      c.fillStyle=n.id==='inti'?ink:color(n.group);c.fill()
      if(n.hub){c.lineWidth=3;c.strokeStyle=paper;c.stroke();c.lineWidth=1.5;c.strokeStyle=color(n.group);c.beginPath();c.arc(p.x,p.y,p.r+3,0,7);c.stroke()}
      if(n.id===picked){c.lineWidth=2;c.strokeStyle=ink;c.beginPath();c.arc(p.x,p.y,p.r+3,0,7);c.stroke()}
      const rank=n.id===focus?0:n.id==='inti'?1:n.hub?2:lit?.has(n.id)?3:k>1.15&&!lit?4:9
      if(rank<9)names.push({text:n.title,x:p.x,y:p.y,r:p.r,rank})
    }
    // Names only where there is room, the most important first.
    const taken:number[][]=[]
    c.textBaseline='middle';c.textAlign='center'
    for(const n of names.sort((a,b)=>a.rank-b.rank)){
      const text=n.text.length>34?n.text.slice(0,33)+'…':n.text
      c.font=(n.rank<3?'600 13px':'11.5px')+' "Segoe UI Variable","Segoe UI",sans-serif'
      const half=c.measureText(text).width/2+3,ty=n.y+n.r+11,box=[n.x-half,ty-8,n.x+half,ty+8]
      if(n.rank&&taken.some(t=>box[0]<t[2]&&box[2]>t[0]&&box[1]<t[3]&&box[3]>t[1]))continue
      taken.push(box)
      c.globalAlpha=1;c.lineWidth=4;c.strokeStyle=paper;c.lineJoin='round';c.strokeText(text,n.x,ty);c.fillStyle=n.rank===4?dim:ink;c.fillText(text,n.x,ty)
    }
    c.globalAlpha=1
  },[graph,placed,near,byId,color,hidden,hover,picked,found,shown])
  useEffect(()=>{draw()},[draw,theme])
  useEffect(()=>{
    const el=canvas.current
    if(!el)return
    const size=new ResizeObserver(()=>draw())
    size.observe(el)
    // React listens to the wheel passively, and the page must not scroll while zooming.
    const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)}
    const zoom=(by:number,px:number,py:number)=>{
      const v=view.current,k=Math.min(6,Math.max(.15,v.k*by))
      view.current={k,x:v.x+px/k-px/v.k,y:v.y+py/k-py/v.k};draw()
    }
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{size.disconnect();el.removeEventListener('wheel',wheel)}
  },[draw])
  useEffect(()=>{
    const press=(e:KeyboardEvent)=>{if(e.key==='Escape')setPicked('')}
    document.addEventListener('keydown',press)
    return ()=>document.removeEventListener('keydown',press)
  },[])
  const step=(by:number)=>{const v=view.current;view.current={...v,k:Math.min(6,Math.max(.15,v.k*by))};draw()}
  const fit=()=>{view.current={x:0,y:0,k:0};draw()}
  const open=(id:string)=>{
    setPicked(id);setHover(undefined)
    const n=byId.get(id),s=placed?.spots.get(id)
    if(n&&hidden.includes(n.group))setHidden(list=>list.filter(g=>g!==n.group))
    const el=canvas.current,v=view.current
    // Move only when the part is outside the drawing.
    if(s&&el&&(Math.abs(s.x+v.x)*v.k>el.clientWidth/2-30||Math.abs(s.y+v.y)*v.k>el.clientHeight/2-30))view.current={x:-s.x,y:-s.y,k:v.k}
  }
  const hit=(e:React.PointerEvent)=>{
    const el=canvas.current
    if(!el||!graph||!placed)return undefined
    const r=el.getBoundingClientRect(),{x,y,k}=view.current,px=e.clientX-r.left,py=e.clientY-r.top
    let best='',far=14
    for(const n of graph.nodes){
      const s=placed.spots.get(n.id)
      if(!s||!shown(n.id))continue
      const d=Math.hypot(r.width/2+(s.x+x)*k-px,r.height/2+(s.y+y)*k-py)-s.r*k
      if(d<far){far=d;best=n.id}
    }
    return {id:best,x:px,y:py,w:r.width}
  }
  const switchTo=(next:typeof scope)=>{if(next===scope)return;setScope(next);setPicked('');setHidden([]);setQuery('');setHover(undefined);view.current={x:0,y:0,k:0}}
  const ties=node?(near.get(node.id)||[]):[]
  const kinds=[...new Set(ties.map(t=>relation(t.kind,t.out)))].sort((a,b)=>Number(a==='Bagian dari')-Number(b==='Bagian dari'))
  const tip=hover&&byId.get(hover.id)
  const item=(n:BrainNode)=><li key={n.id}><button type="button" onClick={()=>open(n.id)}><i style={{background:color(n.group)}}/><span>{n.title}</span></button></li>

  return <section className="brain" aria-label="Otak Cik Hermes">
    <header className="brain-top">
      <div className="lib-tabs" role="tablist">{([['otak','Otak Cik Hermes'],['proyek','Kode proyek ini']] as const).map(([id,name])=>
        <button key={id} type="button" role="tab" aria-selected={scope===id} className={scope===id?'on':''} onClick={()=>switchTo(id)}>{name}</button>)}</div>
      {graph&&<span className="brain-count">{graph.nodes.filter(n=>!n.hub&&n.id!=='inti').length} bagian · {graph.links.filter(l=>l.kind!=='isi').length} hubungan · {graph.functions.toLocaleString('id-ID')} fungsi
        {graph.found?' · '+graph.found.toLocaleString('id-ID')+' file, yang paling terhubung ditampilkan':graph.partial?' · sebagian file tidak dibaca':''}</span>}
      <button type="button" className="icon-button" aria-label="Baca ulang graph" title="Baca ulang" onClick={()=>setRound(n=>n+1)}><RefreshCw size={15}/></button>
    </header>
    <div className="brain-body">
      <div className="brain-stage">
        <canvas ref={canvas} role="img" aria-label="Graph hubungan antarbagian. Semua isinya juga ada di daftar sebelah kanan."
          onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}}
          onPointerMove={e=>{
            const d=drag.current
            if(d){
              const dx=e.clientX-d.x,dy=e.clientY-d.y
              if(!d.moved&&Math.hypot(dx,dy)<4)return
              const v=view.current;view.current={...v,x:v.x+dx/v.k,y:v.y+dy/v.k};drag.current={x:e.clientX,y:e.clientY,moved:true}
              if(hover)setHover(undefined);else draw()
              return
            }
            const h=hit(e)
            if((h?.id||'')!==(hover?.id||''))setHover(h?.id?{id:h.id,x:Math.min(h.x,h.w-250),y:h.y}:undefined)
          }}
          onPointerUp={e=>{const d=drag.current;drag.current=undefined;if(d&&!d.moved)setPicked(hit(e)?.id||'')}}
          onPointerCancel={()=>{drag.current=undefined}} onPointerLeave={()=>setHover(undefined)}/>
        {!graph&&<p className="brain-wait" role="status">{error||<><Loader2 size={15} className="sb-spin"/>Membaca isi {scope==='otak'?'Cik Hermes':'proyek'}…</>}</p>}
        {tip&&hover&&<div className="brain-tip" style={{left:hover.x+14,top:hover.y+14}}><b>{tip.title}</b>{tip.sub&&<span>{tip.sub}</span>}</div>}
        <div className="brain-zoom"><button type="button" aria-label="Perbesar" title="Perbesar" onClick={()=>step(1.3)}><Plus size={15}/></button>
          <button type="button" aria-label="Perkecil" title="Perkecil" onClick={()=>step(1/1.3)}><Minus size={15}/></button>
          <button type="button" aria-label="Tampilkan semua" title="Tampilkan semua" onClick={fit}><Maximize size={14}/></button></div>
      </div>
      <aside className="brain-side">
        <label className="lib-search"><Search size={15}/><input value={query} onChange={e=>{setQuery(e.target.value);setPicked('')}} placeholder={scope==='otak'?'Cari tool, data, fungsi':'Cari file atau fungsi'} aria-label="Cari di graph"/></label>
        {node?<div className="brain-detail">
          <button type="button" className="brain-back" onClick={()=>setPicked('')}><ArrowLeft size={14}/>Semua bagian</button>
          <h2><i style={{background:node.id==='inti'?'var(--ink)':color(node.group)}}/>{node.title}</h2>
          {node.sub&&<p className="brain-sub">{node.sub}</p>}
          {node.path&&<p className="brain-sub"><code>{node.path}</code></p>}
          {node.text&&<p>{node.text}</p>}
          {node.example&&<p>Contoh di chat: “{node.example}”</p>}
          {!!node.rows?.length&&<details open={!ties.length||undefined}><summary>{node.total!==undefined?'Fungsi':node.group==='alur'?'Yang ditentukan':node.group==='skill'?'Panduan di dalamnya':'Tabel'} <small>{node.total??node.rows.length}</small></summary>
            <ul className="brain-fns">{node.rows.map(r=><li key={r.name}><code>{r.name}</code>{r.line?<small>baris {r.line}{r.by?.length?' · dipanggil '+r.by.join(', '):''}</small>:null}</li>)}</ul>
            {(node.total||0)>node.rows.length&&<p className="brain-sub">{node.rows.length} fungsi yang paling dipakai ditampilkan.</p>}</details>}
          {kinds.map(name=>{const list=ties.filter(t=>relation(t.kind,t.out)===name).flatMap(t=>byId.get(t.id)||[]);return <div key={name}><h3>{name} <small>{list.length}</small></h3><ul className="brain-list">{list.map(item)}</ul></div>})}
        </div>:found?<div className="brain-detail"><h3>Hasil <small>{found.length}</small></h3>{found.length?<ul className="brain-list">{found.slice(0,120).map(item)}</ul>:<p>Tidak ada yang cocok.</p>}</div>:
        <div className="brain-groups">{graph?.groups.map(g=>{const off=hidden.includes(g.id);return <details key={g.id}>
          <summary><i style={{background:color(g.id)}}/><span>{g.title}</span><small>{g.count}</small></summary>
          <label className="brain-show"><input type="checkbox" checked={!off} onChange={()=>setHidden(off?hidden.filter(x=>x!==g.id):[...hidden,g.id])}/>Tampilkan di graph</label>
          <ul className="brain-list">{graph.nodes.filter(n=>n.group===g.id&&!n.hub).map(item)}</ul></details>})}
          {graph&&<p className="brain-sub">Dibaca langsung dari laptop ini. Tidak ada yang dikirim ke internet, dan isi chat, ingatan, serta kunci tidak ditampilkan.</p>}</div>}
      </aside>
    </div>
  </section>
}
