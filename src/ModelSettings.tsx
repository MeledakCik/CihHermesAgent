import {useState} from 'react'
import {RefreshCw,Sparkles} from 'lucide-react'
import {AppSelect} from './AppSelect'

type Id=HermesSettings['modelProvider']
type Props=Pick<HermesBootstrap,'settings'|'providers'|'codexModels'|'modelCatalog'|'localModels'>&{
  advanced:boolean;refreshing:boolean
  onPersist:(patch:Partial<HermesSettings>)=>Promise<boolean>
  onRefresh:()=>Promise<void>
}
type Row={id:Id;name:string;state:string;ready:boolean;key?:boolean}
const keyed=['claude','gemini','openai','deepseek','mistral','xai','groq','openrouter'] as const
export function ModelSettings({settings:s,providers,codexModels,modelCatalog,localModels,onPersist,onRefresh,refreshing}:Props){
  const [drafts,setDrafts]=useState<Record<string,string>>({})
  const [lists,setLists]=useState<Record<string,string[]>>({})
  const [loading,setLoading]=useState('')
  const [notice,setNotice]=useState<{id:string;text:string}>()
  const [copilotNote,setCopilotNote]=useState('')
  const hermes=providers.hermes.available
  const using=(id:Id)=>s.provider==='auto'?false:id==='codex'?s.provider==='codex':id==='copilot'?s.provider==='copilot':s.provider==='hermes'&&s.modelProvider===id
  const name=(id:Id)=>modelCatalog.find(m=>m.id===id)?.name||id
  const accounts:Row[]=[
    {id:'codex',name:'Codex · ChatGPT',ready:providers.codex.available&&providers.codex.authenticated!==false,
      state:!providers.codex.available?'Belum terpasang. Pasang di bagian Hubungkan akun.':providers.codex.authenticated===false?'Belum masuk. Hubungkan akun ChatGPT di bawah.':providers.codex.authenticated?'Siap dipakai':'Terpasang. Status login diperiksa saat dipakai.'},
    {id:'copilot',name:'GitHub Copilot',ready:!!providers.copilot?.available,
      state:providers.copilot?.available?'Copilot CLI terpasang. Login GitHub dicek saat dipakai.':'Belum terpasang. Pilih Hubungkan untuk memasang Copilot CLI resmi dan login GitHub.'},
    {id:'nous',name:name('nous'),ready:hermes,state:hermes?'Lewat Hermes, memakai akun Nous Portal':'Perlu runtime Hermes'},
  ]
  const apis=keyed.map((id):Row=>({id,name:name(id),key:!!s.apiKeys?.[id],ready:hermes&&!!s.apiKeys?.[id],state:!hermes?'Perlu runtime Hermes':s.apiKeys?.[id]?'API key tersimpan terenkripsi di laptop ini':modelCatalog.find(m=>m.id===id)?.description||'Belum ada API key'}))
  const localReady=hermes&&localModels.some(m=>m.available)
  const chosen=s.modelId||(s.localModel==='local-auto'?'':s.localModel)||s.hermesModel
  const current=s.provider==='auto'?'Cik Hermes':s.provider==='copilot'?'GitHub Copilot'+(s.modelId?' · '+s.modelId:''):s.provider==='codex'?'Codex · '+(codexModels.find(m=>m.slug===s.codexModel)?.displayName||'model bawaan'):(s.modelProvider==='default'?'Hermes':name(s.modelProvider))+(chosen?' · '+chosen:'')
  async function pick(id:Id,patch:Partial<HermesSettings>={}){
    setNotice(undefined)
    if(await onPersist({modelProvider:id,...patch}))if(keyed.some(k=>k===id)&&!patch.modelId)void load(id)
  }
  async function load(id:Id){
    setLoading(id);setNotice(undefined)
    try{
      const rows=await window.hermes.listModels(id)
      setLists(all=>({...all,[id]:rows}))
      if(!rows.length)setNotice({id,text:'Tidak ada model chat yang tersedia.'})
    }catch(e){setNotice({id,text:e instanceof Error?e.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''):'Daftar model gagal dimuat.'})}
    finally{setLoading('')}
  }
  async function saveKey(id:typeof keyed[number]){
    const value=drafts[id]?.trim()
    if(!value)return
    if(await onPersist({apiKeys:{...s.apiKeys,[id]:value}})){setDrafts(d=>({...d,[id]:''}));await load(id)}
  }
  async function removeKey(id:typeof keyed[number]){
    const keys={...s.apiKeys}
    delete keys[id]
    setLists(all=>({...all,[id]:[]}))
    await onPersist({apiKeys:keys,...(using(id)?{modelProvider:'default' as const}:{})})
  }
  const button=(row:Row)=><button type="button" className={using(row.id)?'primary-button':'secondary-button'} disabled={using(row.id)||!row.ready} onClick={()=>void pick(row.id)}>{using(row.id)?'Dipakai':'Pilih'}</button>
  const modelPicker=(id:Id)=>{
    const rows=lists[id]||[]
    const value=using(id)?chosen:''
    return <div className="model-pick"><AppSelect ariaLabel={'Model '+name(id)} searchable allowCustomValue value={value} searchPlaceholder="Cari atau ketik ID model"
      options={[{value:'',label:rows.length?'Pilih model':'Ketik ID atau muat daftar'},...[...new Set([...(value?[value]:[]),...rows])].map(v=>({value:v,label:v}))]}
      onChange={modelId=>void pick(id,{modelId})}/>
      <button type="button" className="secondary-button" disabled={!!loading} onClick={()=>void load(id)}>{loading===id?'Memuat…':'Muat daftar model'}</button></div>
  }
  const message=(id:Id)=>notice?.id===id&&<p className="model-notice" role="alert">{notice.text}</p>
  return <section className="settings-card model-catalog-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><Sparkles size={17}/></div><div><b>Model AI</b><p>Sedang dipakai: {current}</p></div>
      <button type="button" className="icon-button model-refresh" aria-label="Periksa ulang model" disabled={refreshing} onClick={()=>void onRefresh()}><RefreshCw size={15}/></button></div>
    <div className="model-default-row"><div><b>Cik Hermes · bawaan</b><span>Memilih model yang sudah kamu sambungkan sesuai tugas, pindah ke model lain saat kuota habis setelah kamu setujui, dan selalu menyebut model yang menjawab.</span></div>
      <button type="button" className={s.provider==='auto'?'primary-button':'secondary-button'} disabled={s.provider==='auto'} onClick={()=>void onPersist({modelProvider:'default',modelId:''})}>{s.provider==='auto'?'Dipakai':'Pilih'}</button></div>
    {accounts.map(row=><div className="model-entry" key={row.id}><div className="model-provider-row"><div><b>{row.name}</b><span>{row.state}</span></div>
      {row.id==='copilot'&&<button type="button" className="secondary-button" onClick={()=>void window.hermes.connectCopilot().then(r=>setCopilotNote(r.message)).catch(()=>setCopilotNote('Terminal login Copilot belum bisa dibuka.'))}>Hubungkan</button>}{button(row)}</div>
      {row.id==='copilot'&&copilotNote&&<p className="model-notice" role="status">{copilotNote}</p>}
      {row.id==='codex'&&using('codex')&&codexModels.length>0&&<div className="model-pick"><AppSelect ariaLabel="Model Codex" searchable value={s.codexModel} searchPlaceholder="Cari model Codex"
        options={[{value:'',label:'Model bawaan Codex'},...codexModels.map(m=>({value:m.slug,label:m.displayName,description:m.description}))]} onChange={codexModel=>void onPersist({codexModel,thinking:''})}/></div>}</div>)}
    <div className="model-entry"><div className="model-provider-row"><div><b>Model lokal · Ollama</b><span>{!hermes?'Perlu runtime Hermes':localReady?localModels.length+' model siap di laptop ini':localModels[0]?.name||'Ollama belum terpasang'}</span></div>
      {button({id:'local',name:'Model lokal',state:'',ready:localReady})}</div>
      {using('local')&&localReady&&<div className="model-pick"><AppSelect ariaLabel="Model lokal" value={chosen} options={[{value:'',label:'Otomatis, model pertama'},...localModels.map(m=>({value:m.id,label:m.name}))]} onChange={localModel=>void onPersist({localModel,modelId:''})}/></div>}</div>
    <div className="model-catalog-group"><div className="model-group-title">API key</div>
      <p className="model-notice">Kunci disimpan terenkripsi hanya di laptop ini dan tidak pernah dikirim ke server Cik Hermes. Claude memakai API key dari Claude Console, karena Anthropic tidak mengizinkan login Claude Pro/Max di aplikasi lain.</p>
      {apis.map(row=>{const id=row.id as typeof keyed[number];return <div className="model-entry" key={id}>
        <div className="model-provider-row"><div><b>{row.name}</b><span>{row.state}</span></div>{row.key&&button(row)}{row.key&&<button type="button" className="text-button" onClick={()=>void removeKey(id)}>Hapus key</button>}</div>
        <form className="model-pick" onSubmit={e=>{e.preventDefault();void saveKey(id)}}><input type="password" autoComplete="off" aria-label={'API key '+row.name} value={drafts[id]||''} onChange={e=>setDrafts(d=>({...d,[id]:e.target.value}))} placeholder={row.key?'Ganti API key':'Tempel API key'}/>
          <button className="secondary-button" disabled={!drafts[id]?.trim()||!!loading}>Simpan</button></form>
        {row.key&&using(id)&&modelPicker(id)}{message(id)}</div>})}
    </div>
  </section>
}
