import {useEffect, useRef, useState} from 'react'
import {AlertTriangle} from 'lucide-react'
import './confirm.css'

// The app's own yes/no question, in place of the plain Windows dialog. Call askConfirm anywhere; <ConfirmHost/> shows it.
type Ask = {title:string;text?:string;confirm?:string;cancel?:string;danger?:boolean}
type Pending = Ask & {done:(yes:boolean)=>void}
let show:((ask:Pending)=>void)|undefined

export function askConfirm(ask:Ask):Promise<boolean>{
  return new Promise(resolve=>{
    if(!show){resolve(window.confirm(ask.title));return}
    show({...ask,done:resolve})
  })
}

export function ConfirmHost(){
  const [ask,setAsk]=useState<Pending>()
  const box=useRef<HTMLDivElement>(null)
  const yes=useRef<HTMLButtonElement>(null)
  const before=useRef<Element|null>(null)
  useEffect(()=>{
    show=next=>{before.current=document.activeElement;setAsk(old=>{old?.done(false);return next})}
    return ()=>{show=undefined}
  },[])
  const close=(answer:boolean)=>{
    ask?.done(answer)
    setAsk(undefined)
    if(before.current instanceof HTMLElement)before.current.focus()
  }
  useEffect(()=>{if(ask)yes.current?.focus()},[ask])
  if(!ask)return null
  const keys=(e:React.KeyboardEvent)=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(false)}
    if(e.key==='Enter'&&!(e.target instanceof HTMLButtonElement)){e.preventDefault();close(true)}
    if(e.key==='Tab'){
      const items=[...(box.current?.querySelectorAll<HTMLButtonElement>('button')||[])]
      const at=items.indexOf(document.activeElement as HTMLButtonElement)
      e.preventDefault()
      items[(at+(e.shiftKey?items.length-1:1))%items.length]?.focus()
    }
  }
  return <div className="confirm-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)close(false)}}>
    <div className="confirm-box" ref={box} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={ask.text?'confirm-text':undefined} onKeyDown={keys}>
      <div className="confirm-head">
        {ask.danger&&<span className="confirm-icon"><AlertTriangle size={17}/></span>}
        <div><h2 id="confirm-title">{ask.title}</h2>{ask.text&&<p id="confirm-text">{ask.text}</p>}</div>
      </div>
      <div className="confirm-actions">
        <button type="button" className="confirm-cancel" onClick={()=>close(false)}>{ask.cancel||'Batal'}</button>
        <button type="button" ref={yes} className={'confirm-ok'+(ask.danger?' danger':'')} onClick={()=>close(true)}>{ask.confirm||'Ya'}</button>
      </div>
    </div>
  </div>
}
