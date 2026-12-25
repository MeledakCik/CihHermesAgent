import {useCallback,useEffect,useImperativeHandle,useMemo,useRef,type Ref} from 'react'
import {layout} from './brain-layout.ts'

// What the page needs from a drawing, flat or 3D.
export type Drawing={zoom:(by:number)=>void;home:()=>void}
export type DrawingProps={graph:BrainGraph;hidden:string[];focus:string;picked:string;lit?:Set<string>;onHover:(id:string,x:number,y:number)=>void;onPick:(id:string)=>void;ref:Ref<Drawing>}
type View={x:number;y:number;k:number}

// The flat map: drawn once per change and never on its own, so it also suits a laptop that is busy.
export function BrainFlat({graph,hidden,focus,picked,lit,color,theme,onHover,onPick,ref}:DrawingProps&{color:(group:string)=>string;theme:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null),view=useRef<View>({x:0,y:0,k:0}),drag=useRef<{x:number;y:number;moved:boolean}|undefined>(undefined)
  const placed=useMemo(()=>layout(graph),[graph])
  const byId=useMemo(()=>new Map(graph.nodes.map(n=>[n.id,n])),[graph])
  const shown=useCallback((id:string)=>{const n=byId.get(id);return !!n&&!hidden.includes(n.group)},[byId,hidden])

  useEffect(()=>{view.current={x:0,y:0,k:0}},[graph])
  const draw=useCallback(()=>{
    const el=canvas.current
    if(!el)return
    const w=el.clientWidth,h=el.clientHeight,dpr=window.devicePixelRatio||1
    if(!w||!h)return
    if(el.width!==Math.round(w*dpr)||el.height!==Math.round(h*dpr)){el.width=Math.round(w*dpr);el.height=Math.round(h*dpr)}
    if(!view.current.k){const k=Math.min(2,w/placed.home.w,(h-54)/placed.home.h);view.current={x:placed.home.x,y:placed.home.y-27/k,k}}
    // Drawn by the processor. The graphics chip kept hundreds of MB for these thin lines.
    const c=el.getContext('2d',{willReadFrequently:true})!,{x,y,k}=view.current,css=getComputedStyle(document.documentElement)
    const ink=css.getPropertyValue('--ink').trim(),dim=css.getPropertyValue('--dim').trim(),paper=css.getPropertyValue('--paper').trim()
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
    const at=(id:string)=>{const s=placed.spots.get(id);return s&&{x:w/2+(s.x+x)*k,y:h/2+(s.y+y)*k,r:Math.max(1.6,s.r*Math.min(1.5,Math.max(.55,k)))}}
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
  },[graph,placed,byId,color,hidden,focus,picked,lit,shown])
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
  const step=(by:number)=>{const v=view.current;view.current={...v,k:Math.min(6,Math.max(.15,v.k*by))};draw()}
  useImperativeHandle(ref,()=>({zoom:step,home:()=>{view.current={x:0,y:0,k:0};draw()}}))
  useEffect(()=>{
    const s=placed.spots.get(picked),el=canvas.current,v=view.current
    // Move only when the part is outside the drawing.
    if(s&&el&&v.k&&(Math.abs(s.x+v.x)*v.k>el.clientWidth/2-30||Math.abs(s.y+v.y)*v.k>el.clientHeight/2-30)){view.current={x:-s.x,y:-s.y,k:v.k};draw()}
  },[picked,placed,draw])
  const hit=(e:React.PointerEvent)=>{
    const el=canvas.current
    if(!el)return undefined
    const r=el.getBoundingClientRect(),{x,y,k}=view.current,px=e.clientX-r.left,py=e.clientY-r.top
    let best='',far=14
    for(const n of graph.nodes){
      const s=placed.spots.get(n.id)
      if(!s||!shown(n.id))continue
      const d=Math.hypot(r.width/2+(s.x+x)*k-px,r.height/2+(s.y+y)*k-py)-s.r*k
      if(d<far){far=d;best=n.id}
    }
    return {id:best,x:px,y:py}
  }
  return <canvas ref={canvas} role="img" aria-label="Peta hubungan antarbagian. Semua isinya juga ada di daftar sebelah kanan."
    onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}}
    onPointerMove={e=>{
      const d=drag.current
      if(d){
        const dx=e.clientX-d.x,dy=e.clientY-d.y
        if(!d.moved&&Math.hypot(dx,dy)<4)return
        const v=view.current;view.current={...v,x:v.x+dx/v.k,y:v.y+dy/v.k};drag.current={x:e.clientX,y:e.clientY,moved:true}
        onHover('',0,0);draw()
        return
      }
      const h=hit(e)
      if(h)onHover(h.id,h.x,h.y)
    }}
    onPointerUp={e=>{const d=drag.current;drag.current=undefined;if(d&&!d.moved)onPick(hit(e)?.id||'')}}
    onPointerCancel={()=>{drag.current=undefined}} onPointerLeave={()=>onHover('',0,0)}/>
}
