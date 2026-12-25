import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Search, Settings2, Star } from 'lucide-react'
import { ownPath, picksModel } from './model-paths'

type Change = Partial<HermesSettings>
// A row either chooses a model, opens the list of one provider, or leads to the settings when something is missing.
type Choice = { key:string; label:string; group:string; change?:Change; open?:string; setup?:boolean; note?:string }
type Provider = { id:string; name:string; note?:string; ready:boolean; missing?:string; remote?:boolean; rows:(list:string[])=>Choice[]; custom?:(id:string)=>Change }
type Props = Pick<HermesBootstrap,'settings'|'codexModels'|'providers'|'modelCatalog'|'localModels'> & {
  onPersist:(patch:Change)=>Promise<boolean>
  configure:()=>void
}
const favoriteKey='cikharmes.favorite-models.v1'
const validId=/^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,158}$/
// What each provider offers, kept while the app is open so the menu does not wait every time.
const seen=new Map<string,{at:number;list:string[]}>()
const good:Record<string,string>={'openai/gpt-oss-120b':'Lebih teliti','openai/gpt-oss-20b':'Lebih cepat'}
function favorites():string[]{
  try {
    const list=JSON.parse(localStorage.getItem(favoriteKey)||'[]')
    if(Array.isArray(list))return list.filter(k=>typeof k==='string').slice(0,50)
  } catch { /* Optional preference */ }
  return []
}
const clean=(error:unknown)=>error instanceof Error?error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''):'Daftar model gagal dimuat.'

export function ModelMenu({settings:s,codexModels,providers,modelCatalog,localModels,onPersist,configure}:Props){
  const [open,setOpen]=useState(false)
  const [inside,setInside]=useState('')
  const [query,setQuery]=useState('')
  const [stars,setStars]=useState(favorites)
  const [cursor,setCursor]=useState(0)
  const [brain,setBrain]=useState<LocalBrainState>()
  const [lists,setLists]=useState<Record<string,string[]>>(()=>Object.fromEntries([...seen].map(([id,row])=>[id,row.list])))
  const [loading,setLoading]=useState('')
  const [problem,setProblem]=useState('')
  const root=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const input=useRef<HTMLInputElement>(null)
  const customId=s.modelId || (s.localModel==='local-auto'?'':s.localModel) || s.hermesModel
  const hermes=providers.hermes.available
  const brainReady=brain?.state==='ready'
  const selected=s.provider==='auto'?'auto/'+s.cikMode:s.provider==='copilot'?'copilot'+(s.modelId?'/'+s.modelId:''):s.provider==='codex'?'codex/'+s.codexModel:
    s.modelProvider==='default'?'hermes/'+s.hermesProvider:'provider/'+s.modelProvider+(customId?'/'+customId:'')

  const cik:Choice[]=[
    {key:'auto/flash',label:'cik-flash-v1',note:'Cepat',group:'Cik · modelmu',change:{provider:'auto',cikMode:'flash'}},
    {key:'auto/pro',label:'cik-pro-v1',note:'Lebih teliti',group:'Cik · modelmu',change:{provider:'auto',cikMode:'pro'}},
    {key:'auto/base',label:'cik-base-v1',note:brain&&!brainReady?brain.state==='downloading'?'Sedang diunduh':'Unduh otak lokal dulu':'Di laptop, tanpa kuota',group:'Cik · modelmu',
      change:{provider:'auto',cikMode:'base'},setup:!!brain&&!brainReady},
  ]
  const codexMissing=!providers.codex.available?'Perlu CLI':providers.codex.authenticated===false?'Perlu login':''
  const list:Provider[]=[
    {id:'codex',name:'Codex · ChatGPT',ready:!codexMissing,missing:codexMissing,rows:()=>[{slug:'',displayName:'Default Codex'},...codexModels].map(({slug,displayName})=>({
      key:'codex/'+slug,label:displayName,note:slug?'':'Dipilihkan Codex',group:'',change:{provider:'codex',modelProvider:'codex',codexModel:slug}}))},
    {id:'copilot',name:'GitHub Copilot',ready:!!providers.copilot?.available,missing:'Perlu CLI',custom:id=>({provider:'copilot',modelProvider:'copilot',modelId:id}),
      rows:()=>[{key:'copilot',label:'Otomatis',note:'Dipilihkan Copilot',group:'',change:{provider:'copilot',modelProvider:'copilot'}},
        ...(s.provider==='copilot'&&s.modelId?[{key:'copilot/'+s.modelId,label:s.modelId,group:'',change:{provider:'copilot',modelProvider:'copilot',modelId:s.modelId} as Change}]:[])]},
    ...modelCatalog.filter(m=>!['default','codex','copilot'].includes(m.id)).sort((a,b)=>Number(a.id==='nous')-Number(b.id==='nous')).map((m):Provider=>{
      const local=m.id==='local',id=m.id as HermesSettings['modelProvider']
      const missing=!hermes&&!ownPath.includes(m.id)?'Perlu Hermes':m.apiKeyRequired&&!s.apiKeys?.[id as keyof typeof s.apiKeys]?'Perlu kunci':local&&!localModels.some(l=>l.available)?'Perlu Ollama':''
      const change=(modelId:string):Change=>({provider:'hermes',modelProvider:id,modelId})
      return {id:m.id,name:local?'Ollama · di laptop':m.name,ready:!missing,missing,remote:m.apiKeyRequired,custom:change,rows:models=>[
        ...(hermes||picksModel.includes(m.id)?[{key:'provider/'+m.id,label:'Otomatis',note:'Dipilihkan sesuai tugas',group:'',change:change('')}]:[]),
        ...[...new Set([...(s.provider==='hermes'&&s.modelProvider===m.id&&customId?[customId]:[]),...(local?localModels.filter(l=>l.available).map(l=>l.id):models)])]
          .map((model):Choice=>({key:'provider/'+m.id+'/'+model,label:model,note:m.id==='groq'?good[model]:'',group:'',change:change(model)})),
      ]}
    }),
    {id:'hermes',name:'Runtime Hermes',ready:hermes,missing:'Perlu Hermes',custom:id=>({provider:'hermes',hermesProvider:s.hermesProvider,hermesModel:id}),
      rows:()=>([['default','Default Hermes'],['openai-codex','ChatGPT via Hermes'],['deepseek','DeepSeek via Hermes'],['custom','Endpoint khusus'],['anthropic','Claude via Hermes'],['gemini','Gemini via Hermes'],['nous','Nous via Hermes']] as const)
        .filter(([id],i)=>i<4||selected==='hermes/'+id).map(([id,label])=>({key:'hermes/'+id,label,group:'',change:{provider:'hermes',hermesProvider:id}}))},
  ]
  const home=s.provider==='auto'?'':s.provider==='hermes'?s.modelProvider==='default'?'hermes':s.modelProvider:s.provider
  const doors=[...list].sort((a,b)=>Number(b.ready)-Number(a.ready)).map((p):Choice=>({key:'open/'+p.id,label:p.name,group:p.ready?'Pilih dari penyedia':'Belum tersambung',
    ...(p.ready?{open:p.id,note:home===p.id?s.provider==='codex'?codexModels.find(m=>m.slug===s.codexModel)?.displayName||'Default':customId||'Otomatis':''}:{setup:true,note:p.missing})}))
  // Every model known by now, so a search or a favourite also finds it without opening its provider.
  const known=list.filter(p=>p.ready).flatMap(p=>p.rows(lists[p.id]||[]).map(row=>({...row,group:p.name,note:row.note})))
  const starred=stars.map((key):Choice|undefined=>{
    const row=[...cik,...known].find(c=>c.key===key)
    if(row)return {...row,label:row.label==='Otomatis'?row.group+' otomatis':row.label,group:'Favorit'}
    const part=/^provider\/([a-z]+)\/(.+)$/.exec(key),from=part&&list.find(p=>p.id===part[1]&&p.ready)
    return part&&from?.custom?{key,label:part[2],note:from.name,group:'Favorit',change:from.custom(part[2])}:undefined
  }).filter(row=>row!==undefined)
  const current=list.find(p=>p.id===inside)
  const text=query.trim(),match=(c:Choice)=>(c.label+' '+c.key+' '+c.group).toLowerCase().includes(text.toLowerCase())
  const rows:Choice[]=(current?current.rows(lists[current.id]||[]):text?[...cik,...doors,...known]:[...starred,...cik.filter(c=>!stars.includes(c.key)),...doors]).filter(match)
  if(current?.custom&&validId.test(text)&&!rows.some(row=>row.label===text))rows.push({key:'custom',group:'ID model untuk '+current.name,label:text,change:current.custom(text)})
  const label=s.provider==='auto'?cik.find(c=>c.key===selected)?.label||'cik-flash-v1':s.provider==='codex'?codexModels.find(m=>m.slug===s.codexModel)?.displayName||s.codexModel||'Default Codex':
    customId||known.find(c=>c.key===selected&&c.label!=='Otomatis')?.label||list.find(p=>p.id===home)?.name||'Pilih model'

  function close(){setOpen(false);setInside('');trigger.current?.focus()}
  async function load(id:string,again=false){
    const old=seen.get(id)
    setProblem('')
    if(!list.find(p=>p.id===id)?.remote||old&&!again&&Date.now()-old.at<600000)return
    setLoading(id)
    try{
      const found=await window.hermes.listModels(id)
      seen.set(id,{at:Date.now(),list:found});setLists(all=>({...all,[id]:found}))
      if(!found.length)setProblem('Penyedia ini belum memberi daftar model. Ketik ID modelnya di atas.')
    }catch(error){setProblem(clean(error))}
    finally{setLoading('')}
  }
  function enter(id:string){
    setInside(id);setQuery('')
    const rows=list.find(p=>p.id===id)?.rows(lists[id]||[])||[]
    setCursor(Math.max(0,rows.findIndex(r=>r.key===selected)))
    void load(id);input.current?.focus()
  }
  function back(){const from='open/'+inside;setInside('');setQuery('');setProblem('');setCursor(Math.max(0,[...starred,...cik.filter(c=>!stars.includes(c.key)),...doors].findIndex(r=>r.key===from)));input.current?.focus()}
  function choose(row?:Choice){
    if(!row)return
    if(row.setup){close();configure();return}
    if(row.open){enter(row.open);return}
    void onPersist({modelProvider:'default',codexModel:'',hermesProvider:'default',hermesModel:'',modelId:'',localModel:'',thinking:'',...row.change})
    close()
  }
  function star(row:Choice){
    const next=stars.includes(row.key)?stars.filter(k=>k!==row.key):[row.key,...stars].slice(0,50)
    setStars(next)
    try{localStorage.setItem(favoriteKey,JSON.stringify(next))}catch{/* Session only */}
  }
  useEffect(()=>{
    void window.hermes.localBrain().then(setBrain).catch(()=>{})
    return window.hermes.onLocalBrain(setBrain)
  },[])
  useEffect(()=>{
    if(!open)return
    const outside=(e:Event)=>{if(!root.current?.contains(e.target as Node)){setOpen(false);setInside('')}}
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    return ()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('focusin',outside)}
  },[open])
  useEffect(()=>{if(open)root.current?.querySelector('#model-choice-'+cursor)?.scrollIntoView({block:'nearest'})},[open,cursor,inside])
  return <div className="model-switch" ref={root} onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();if(inside)back();else close()}
  }}>
    <button className="options-trigger" type="button" aria-expanded={open} aria-label={'Pilih model, '+label} title={label} ref={trigger}
      onClick={()=>{setQuery('');setInside('');setCursor(0);setOpen(!open)}}><span>{label}</span><ChevronDown size={13}/></button>
    {open&&<div className="model-popover">
      {current&&<div className="model-back"><button type="button" onClick={back} aria-label="Kembali ke semua model"><ChevronLeft size={15}/><b>{current.name}</b></button>
        {current.remote&&<button type="button" disabled={!!loading} onClick={()=>void load(current.id,true)}>{loading===current.id?'Memuat…':'Muat ulang'}</button>}</div>}
      <label><Search size={15}/><input autoFocus ref={input} placeholder={current?current.custom?'Cari atau ketik ID model '+current.name:'Cari model '+current.name:'Cari model atau penyedia'} aria-label="Cari model" role="combobox" aria-expanded="true"
        aria-controls="model-choices" aria-activedescendant={rows[cursor]?'model-choice-'+cursor:undefined} value={query}
        onChange={e=>{setQuery(e.target.value);setCursor(0)}} onKeyDown={e=>{
          if(e.nativeEvent.isComposing)return
          if(inside&&!query&&(e.key==='ArrowLeft'||e.key==='Backspace')){e.preventDefault();back();return}
          if(!rows.length)return
          if(e.key==='Enter'||e.key==='ArrowRight'&&!query&&rows[cursor]?.open){e.preventDefault();choose(rows[cursor])}
          if(e.key==='ArrowUp'||e.key==='ArrowDown'){
            e.preventDefault()
            setCursor((cursor+(e.key==='ArrowUp'?-1:1)+rows.length)%rows.length)
          }
        }}/></label>
      <div className="choice-scroll" role="listbox" id="model-choices" aria-label={current?'Model '+current.name:'Model AI'}>
        {!rows.length&&<small>Model tidak ditemukan.</small>}
        {rows.map((row,i)=><div key={row.group+row.key}>
          {row.group&&row.group!==rows[i-1]?.group&&<small>{row.group}</small>}
          <div className={'model-item'+(cursor===i?' highlighted':'')}>
            <button id={'model-choice-'+i} type="button" role="option" aria-selected={row.key===selected||row.open===home&&!!home} data-key={row.key}
              title={row.label} onClick={()=>choose(row)}><span>{row.label}</span>{row.note&&<em>{row.note}</em>}{row.key===selected&&<Check size={15}/>}{row.open&&<ChevronRight size={15}/>}</button>
            {row.change&&!row.setup&&row.key!=='custom'&&<button className="star" aria-pressed={stars.includes(row.key)} aria-label={'Favorit '+row.label} onClick={()=>star(row)}>
              <Star size={13} fill={stars.includes(row.key)?'currentColor':'none'}/></button>}
          </div>
        </div>)}
        {current&&loading===current.id&&!lists[current.id]&&<small role="status">Memuat model {current.name}…</small>}
        {current&&problem&&<small role="alert">{problem}</small>}
      </div>
      {!current&&<small>{s.provider==='auto'&&s.cikMode==='base'?'cik-base-v1 berjalan di laptop ini dan memakai ingatanmu. Lebih lambat, tapi isinya tidak dikirim ke penyedia model.':
        'Cik flash dan pro memakai ingatanmu dan model yang kamu sambungkan. Kalau kuotanya habis, otak lokal melanjutkan.'}</small>}
      <button className="configure" onClick={()=>{close();configure()}}><Settings2 size={14}/> Kelola koneksi model</button>
    </div>}
  </div>
}
