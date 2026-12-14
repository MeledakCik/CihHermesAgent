import {useEffect,useState} from 'react'
import type {StudioTab} from './Studio'
export function useStudio(disabled:boolean){
  const [tab,open]=useState<StudioTab>()
  const [advanced,setAdvanced]=useState(()=>localStorage.getItem('advanced')==='1')
  const [compact,fold]=useState(()=>localStorage.getItem('folded')==='1')
  const [theme,themeTo]=useState(()=>localStorage.getItem('theme')||'system')
  useEffect(()=>{
    const media=window.matchMedia('(prefers-color-scheme: light)')
    const update=()=>{document.documentElement.dataset.theme=theme==='system'?media.matches?'light':'dark':theme}
    update();media.addEventListener('change',update)
    localStorage.setItem('theme',theme)
    return ()=>media.removeEventListener('change',update)
  },[theme])
  useEffect(()=>{localStorage.setItem('folded',compact?'1':'0')},[compact])
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(disabled||e.repeat||!e.ctrlKey||e.altKey||e.key.toLowerCase()!=='k')return
      e.preventDefault()
      open(v=>v?undefined:'Perintah')
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  },[disabled])
  return {advanced,changeMode:(next:boolean)=>{setAdvanced(next);localStorage.setItem('advanced',next?'1':'0')},tab,open,compact,toggle:()=>fold(!compact),theme,themeTo}
}

