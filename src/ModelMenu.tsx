import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, Search, Settings2, Star } from 'lucide-react'

type Change = Partial<HermesSettings>
type Choice = { key:string; label:string; group:string; change:Change; reason?:string; note?:string }
type Props = Pick<HermesBootstrap,'settings'|'codexModels'|'providers'|'modelCatalog'|'localModels'> & {
  onPersist:(patch:Change)=>Promise<boolean>
  configure:()=>void
}
const favoriteKey='cikharmes.favorite-models.v1'
function favorites():string[]{
  try {
    const list=JSON.parse(localStorage.getItem(favoriteKey)||'[]')
    if(Array.isArray(list))return list.filter(k=>typeof k==='string').slice(0,50)
  } catch { /* Optional preference */ }
  return []
}
export function ModelMenu({settings:s,codexModels,providers,modelCatalog,localModels,onPersist,configure}:Props){
  const [open,setOpen]=useState(false)
  const [query,setQuery]=useState('')
  const [stars,setStars]=useState(favorites)
  const [cursor,setCursor]=useState(0)
  const root=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const customId=s.modelId || (s.localModel==='local-auto'?'':s.localModel) || s.hermesModel
  const selected=s.provider==='auto'?'auto/'+s.cikMode:s.provider==='copilot'?'copilot':s.provider==='codex'?'codex/'+s.codexModel:
    s.modelProvider==='default'?'hermes/'+s.hermesProvider:'provider/'+s.modelProvider
  const needHermes=providers.hermes.available?'':'Perlu Hermes'
  const needCopilot=providers.copilot?.available?'':'Perlu CLI'
  const needCodex=!providers.codex.available?'Perlu CLI':providers.codex.authenticated===false?'Perlu login':''
  const base:Choice[]=[
    {key:'auto/flash',label:'cik-flash-v1',note:'Cepat',group:'Model bawaan · Cik Hermes',change:{provider:'auto',cikMode:'flash'}},
    {key:'auto/pro',label:'cik-pro-v1',note:'Lebih teliti',group:'Model bawaan · Cik Hermes',change:{provider:'auto',cikMode:'pro'}},
    ...[{slug:'',displayName:'Default Codex'},...codexModels].map(({slug,displayName}):Choice=>({
      key:'codex/'+slug,label:displayName,group:'Codex · ChatGPT',change:{provider:'codex',modelProvider:'codex',codexModel:slug},reason:needCodex,
    })),
    ...([['default','Default Hermes'],['openai-codex','ChatGPT via Hermes'],['deepseek','DeepSeek'],['custom','Endpoint khusus']] as const)
      .map(([id,label]):Choice=>({key:'hermes/'+id,label,group:'Hermes',change:{provider:'hermes',hermesProvider:id},reason:needHermes})),
    {key:'copilot',label:'GitHub Copilot',group:'GitHub',change:{provider:'copilot',modelProvider:'copilot'},reason:needCopilot},
    ...modelCatalog.filter(m=>!['default','codex','copilot'].includes(m.id)).map((m):Choice=>({
      key:'provider/'+m.id,label:m.name,group:m.kind==='api-key'?'API':m.kind==='local'?'Di perangkat':'Hermes',
      change:{provider:'hermes',modelProvider:m.id as HermesSettings['modelProvider']},
      reason:needHermes || (m.apiKeyRequired&&!m.authenticated?'Perlu kunci':m.id==='local'&&!localModels.some(l=>l.available)?'Perlu Ollama':''),
    })),
    ...([['anthropic','Claude'],['gemini','Gemini'],['nous','Nous Portal']] as const)
      .filter(([id])=>selected==='hermes/'+id).map(([id,label]):Choice=>({key:selected,label,group:'Hermes',change:{provider:'hermes',hermesProvider:id},reason:needHermes})),
  ]
  const active=base.find(c=>c.key===selected)
  const label=s.provider==='auto'?active?.label||'cik-flash-v1':((s.provider==='hermes'||s.provider==='copilot') && customId) || active?.label || s.codexModel || 'Pilih model'
  const text=query.trim()
  const rows=base.map(c=>stars.includes(c.key)?{...c,group:'Favorit'}:c)
    .filter(c=>(c.label+' '+c.key+' '+c.group).toLowerCase().includes(text.toLowerCase()))
    .sort((a,b)=>Number(b.group==='Favorit')-Number(a.group==='Favorit'))
  if((s.provider==='hermes'||s.provider==='copilot')&&active&&/^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,158}$/.test(text)){
    rows.push({...active,key:'custom',group:'ID model untuk '+active.label,label:text,change:{...active.change,...(s.provider==='copilot'?{modelId:text}:{hermesModel:text})}})
  }
  function close(){setOpen(false);trigger.current?.focus()}
  function choose(row?:Choice){
    if(!row||row.reason)return
    void onPersist({modelProvider:'default',codexModel:'',hermesProvider:'default',hermesModel:'',modelId:'',localModel:'',thinking:'',...row.change})
    close()
  }
  function star(row:Choice){
    const next=stars.includes(row.key)?stars.filter(k=>k!==row.key):[row.key,...stars].slice(0,50)
    setStars(next)
    try{localStorage.setItem(favoriteKey,JSON.stringify(next))}catch{/* Session only */}
  }
  useEffect(()=>{
    if(!open)return
    const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node))setOpen(false)}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
  },[open])
  useEffect(()=>{if(open)root.current?.querySelector('#model-choice-'+cursor)?.scrollIntoView({block:'nearest'})},[open,cursor])
  return <div className="model-switch" ref={root} onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();close()}
  }}>
    <button className="options-trigger" type="button" aria-expanded={open} aria-label={'Pilih model, '+label} title={label} ref={trigger}
      onClick={()=>{setQuery('');setCursor(0);setOpen(!open)}}><span>{label}</span><ChevronDown size={13}/></button>
    {open&&<div className="model-popover">
      <label><Search size={15}/><input autoFocus placeholder="Cari model atau provider" aria-label="Cari model" role="combobox" aria-expanded="true"
        aria-controls="model-choices" aria-activedescendant={rows[cursor]?'model-choice-'+cursor:undefined} value={query}
        onChange={e=>{setQuery(e.target.value);setCursor(0)}} onKeyDown={e=>{
          if(!rows.length||e.nativeEvent.isComposing)return
          if(e.key==='Enter'){e.preventDefault();choose(rows[cursor])}
          if(e.key==='ArrowUp'||e.key==='ArrowDown'){
            e.preventDefault()
            setCursor((cursor+(e.key==='ArrowUp'?-1:1)+rows.length)%rows.length)
          }
        }}/></label>
      <div className="choice-scroll" role="listbox" id="model-choices" aria-label="Model AI">
        {!rows.length&&<small>Model tidak ditemukan.</small>}
        {rows.map((row,i)=><div key={row.key}>
          {row.group!==rows[i-1]?.group&&<small>{row.group}</small>}
          <div className={'model-item'+(cursor===i?' highlighted':'')}>
            <button id={'model-choice-'+i} type="button" role="option" aria-selected={row.key===selected} disabled={!!row.reason}
              title={row.label} onClick={()=>choose(row)}><span>{row.label}</span>{(row.reason||row.note)&&<em>{row.reason||row.note}</em>}{!row.reason&&row.key===selected&&<Check size={15}/>}</button>
            {row.key!=='custom'&&<button className="star" aria-pressed={stars.includes(row.key)} aria-label={'Favorit '+row.label} onClick={()=>star(row)}>
              <Star size={13} fill={stars.includes(row.key)?'currentColor':'none'}/></button>}
          </div>
        </div>)}
      </div>
      {(s.provider==='hermes'||s.provider==='copilot')&&<small>Ketik ID model untuk {active?.label || 'Hermes'}.</small>}
      {s.provider==='auto'&&<small>Keduanya memakai model yang kamu sambungkan dan menyebut model yang menjawab.</small>}
      <button className="configure" onClick={()=>{close();configure()}}><Settings2 size={14}/> Kelola koneksi model</button>
    </div>}
  </div>
}
