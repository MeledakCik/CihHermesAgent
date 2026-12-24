const terms=require('./knowledge-terms.json')
const {privateText}=require('./privacy.cjs')
const {phrase,recipe}=require('./recipes.cjs')
const {overview}=require('./programs.cjs')
const toolkit=require('./toolkit.json')
const kinds={agent:'Alur kerja agent',tools:'Tool bawaan',computer:'Komputer',remote:'Windows dan Chrome'}
// Tools added after the server's 0.42 catalog.
const FIRST=new Set(['gambar.banding','kode.fungsi','tampilan.cek','rilis.cek','data.banding','skill.buat','skill.hapus'])
// Must match backend/lib/tools.ts.
const max={tools:240,results:200,runs:30}

function addRun(s,kind,passed,total,at){
  if(!Object.hasOwn(kinds,kind)||!total)return
  s.runs=[...(s.runs||[]),{kind,at,passed,total}].slice(-max.runs)
}
// What counts as a training change worth saving right away. Sync bookkeeping is left out, so a sync never starts another one.
const fingerprint=s=>JSON.stringify([s.enabled,s.cloud,s.rows.map(r=>[r.id,r.decision,r.uses,r.strategy,r.outcomes]),s.programs,s.trials,s.runs,s.practice,s.memory,s.notes,s.knowledge?.outcomes])
// A rule that filters on a word from a file name stays on this laptop, as the privacy policy promises.
const shareable=({name,program})=>phrase(name)&&!privateText(name)&&!!program&&
  (program.filter==='all'||program.filter==='suffix'&&terms.extensions.includes(program.value))
function savedTools(s){
  const rules=(s.programs||[]).map(row=>{
    const last=row.versions.at(-1)
    const sum=key=>row.versions.reduce((n,v)=>n+(v[key]||0),0)
    return {id:row.id,kind:'program',name:row.name,source:row.source||'Pengguna',version:last.n,uses:row.uses,passed:sum('passed'),failed:sum('failures'),
      last:last.last||0,active:true,definition:{program:last.program},local:!shareable({name:row.name,program:last.program})}
  })
  const flows=s.rows.filter(row=>row.tool.action==='workflow'&&row.decision!=='rejected'&&recipe(row.tool)).map(row=>{
    const passed=(row.outcomes||[]).filter(Boolean).length
    return {id:row.id,kind:'workflow',name:row.tool.trigger,source:row.source,version:row.strategy||1,uses:row.uses,passed,failed:(row.outcomes||[]).length-passed,
      last:row.changed||0,active:row.decision==='active',definition:{steps:row.tool.steps},local:privateText(row.tool.trigger)}
  })
  return [...rules,...flows]
}
function body(s,stats){
  return {
    tools:savedTools(s).filter(row=>!row.local).slice(0,max.tools).map(row=>{const sent={...row};delete sent.local;return sent}),
    // The server refuses the whole batch when it does not know one tool yet, so newer tools wait for its catalog.
    results:(stats?.items||[]).filter(r=>!FIRST.has(r.step)||(s.toolsKnown||[]).includes(r.step)).slice(0,max.results).map(r=>({tool:r.step,runs:r.runs,passed:r.passed,last:r.last})),
    runs:(s.runs||[]).map(({kind,at,passed,total})=>({kind,at,passed,total})),
    removed:[...new Set([...(s.goneTools||[]),...s.rows.filter(row=>row.decision==='rejected').map(row=>row.id)])].slice(0,200)
  }
}
function overviewOf(s,stats){
  const names=new Map(overview(s.programs).map(row=>[row.id,row.summary]))
  return {
    runs:(s.runs||[]).slice().reverse().map(row=>({...row,title:kinds[row.kind]})),
    tools:savedTools(s).map(({definition,...row})=>({...row,summary:names.get(row.id)||definition.steps?.join(' → ')||''})),
    results:(stats?.items||[]).length
  }
}
// The server may switch a tool off for everyone. It can never add or change what a tool does here.
const switchedOff=rows=>toolkit.map(tool=>tool.id).filter(id=>Array.isArray(rows)&&rows.some(row=>row?.id===id&&row.enabled===false))
const knownTo=rows=>[...FIRST].filter(id=>Array.isArray(rows)&&rows.some(row=>row?.id===id))
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0
function received(data,at){
  return {at,tools:count(data?.tools?.length),results:count(data?.results?.length),runs:count(data?.runs?.length),
    names:(Array.isArray(data?.tools)?data.tools:[]).map(row=>String(row?.name||'').slice(0,80)).slice(0,60),
    lastRun:count(data?.runs?.[0]?.at),catalog:{turso:count(data?.stores?.turso),supabase:count(data?.stores?.supabase)}}
}
module.exports={addRun,fingerprint,shareable,savedTools,body,overview:overviewOf,switchedOff,knownTo,received,kinds}
