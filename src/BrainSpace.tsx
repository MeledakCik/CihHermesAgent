import {useEffect,useImperativeHandle,useRef} from 'react'
import type {DrawingProps} from './BrainFlat'
import {openSpace,type Space} from './brain-gl'
import type {Shape} from './brain-shapes'

// The 3D drawing. React only says what to show, brain-gl.ts does the moving.
export function BrainSpace({graph,shape,moving,hidden,focus,picked,lit,onHover,onPick,onStage,onSlow,onLost,ref}:
  DrawingProps&{shape:Shape;moving:boolean;onStage:(id:string)=>void;onSlow:()=>void;onLost:()=>void}){
  const host=useRef<HTMLDivElement>(null),space=useRef<Space>(undefined),drag=useRef<{x:number;y:number;moved:boolean}|undefined>(undefined)
  useImperativeHandle(ref,()=>({zoom:by=>space.current?.zoom(by),home:()=>space.current?.home()}),[])
  useEffect(()=>{
    const el=host.current!
    try{space.current=openSpace(el,{stage:onStage,slow:onSlow,lost:onLost})}catch{onLost();return}
    // React listens to the wheel passively, and the page must not scroll while zooming.
    const wheel=(e:WheelEvent)=>{e.preventDefault();space.current?.zoom(Math.exp(-e.deltaY*.0013))}
    el.addEventListener('wheel',wheel,{passive:false})
    return ()=>{el.removeEventListener('wheel',wheel);space.current?.close();space.current=undefined}
  },[onStage,onSlow,onLost])
  useEffect(()=>{space.current?.motion(moving)},[moving,onStage,onSlow,onLost])
  useEffect(()=>{space.current?.show(graph,shape)},[graph,shape,onStage,onSlow,onLost])
  useEffect(()=>{space.current?.see({hidden,focus,picked,lit})},[hidden,focus,picked,lit,graph,shape])
  const at=(e:React.PointerEvent)=>{const r=host.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
  return <div ref={host} className="brain-space" role="img" tabIndex={0} aria-label="Gambar 3D hubungan antarbagian. Tombol panah memutar gambar. Semua isinya juga ada di daftar sebelah kanan."
    onKeyDown={e=>{const turn={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];if(turn){e.preventDefault();space.current?.turn(turn[0],turn[1])}}}
    onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY,moved:false};e.currentTarget.setPointerCapture(e.pointerId)}}
    onPointerMove={e=>{
      const d=drag.current
      if(d){
        const dx=e.clientX-d.x,dy=e.clientY-d.y
        if(!d.moved&&Math.hypot(dx,dy)<4)return
        drag.current={x:e.clientX,y:e.clientY,moved:true};onHover('',0,0);space.current?.turn(-dx*.0055,dy*.0045)
        return
      }
      const p=at(e),id=space.current?.hit(p.x,p.y)||''
      space.current?.hold(!!id);onHover(id,p.x,p.y)
    }}
    onPointerUp={e=>{const d=drag.current;drag.current=undefined;if(d&&!d.moved){const p=at(e);onPick(space.current?.hit(p.x,p.y)||'')}}}
    onPointerCancel={()=>{drag.current=undefined}} onPointerLeave={()=>{space.current?.hold(false);onHover('',0,0)}}/>
}
