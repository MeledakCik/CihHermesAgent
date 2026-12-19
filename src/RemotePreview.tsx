import {useEffect, useRef, useState} from 'react'
import {Expand, Monitor, Square, X} from 'lucide-react'
import {PhoneLive, type PhoneFrame} from './PhoneLive'
import './remote-preview.css'

// Frames only exist in the mounted task view, never in messages or history.
export function RemotePreview({id,onStop,panel=false}:{id:string;onStop:()=>void;panel?:boolean}){
  const [desktop,setDesktop]=useState<WindowPreview|null>(null)
  const [phone,setPhone]=useState<PhoneFrame|null>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const unsubscribe=panel?window.hermes.watchWindow(id,setDesktop):undefined
    const events=window.hermes.onChatEvent(event=>{
      if(event.id!==id)return
      if(event.type==='phone-frame')setPhone(event.data.clear?null:event.data)
      if(event.type==='done'||event.type==='error'){
        setDesktop(null)
        setPhone(null)
      }
    })
    return ()=>{unsubscribe?.();events()}
  },[panel,id])
  if(phone)return <div className={panel?'progress-phone':''}><PhoneLive frame={phone} running onStop={onStop}/></div>
  if(!desktop)return null
  const image=<img src={desktop.image} draggable={false} alt={'Jendela '+desktop.app+' saat ini'}/>
  return <div className="progress-preview">
    <div className="preview-bar"><Monitor size={14}/><b>{desktop.app}</b><span>Langsung</span></div>
    <button className="preview-screen" type="button" aria-label="Perbesar pratinjau jendela" onClick={()=>dialog.current?.showModal()}>{image}<Expand size={14}/></button>
    <button className="preview-stop" type="button" onClick={onStop}><Square size={11} fill="currentColor"/>Ambil alih</button>
    <dialog className="preview-dialog" ref={dialog}>
      <div className="preview-bar"><Monitor size={15}/><b>{desktop.app}</b><button type="button" aria-label="Tutup pratinjau" onClick={()=>dialog.current?.close()}><X size={16}/></button></div>
      {image}
      <button className="preview-stop" type="button" onClick={onStop}><Square size={11} fill="currentColor"/>Ambil alih</button>
    </dialog>
  </div>
}
