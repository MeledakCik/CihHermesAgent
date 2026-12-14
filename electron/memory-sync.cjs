const {randomUUID}=require('node:crypto')
const {memoryOf}=require('./agent-lab.cjs')
const pattern='cikharmes-memory-v1'
const ids=['project.files','project.scripts','project.tests','project.structure','project.packages','cli.versions']
// On by default for signed-in accounts; an explicit opt-out is always kept.
const enabled=s=>s.cloud&&s.enabled&&s.useMemory!==false&&s.shareMemory!==false
function changed(s,now){
  s.stamp={at:Math.max(now,(s.stamp?.at||0)+1),revision:randomUUID(),dirty:true}
}
function recent(rows){
  if(!Array.isArray(rows))return []
  return rows.filter(row=>Array.isArray(row)&&row.length>=2&&row.length<=5&&new Set(row).size===row.length&&row.every(x=>ids.includes(x))).slice(-30)
}
function encode(s,workspacePath){
  if(!enabled(s)||!s.stamp?.dirty)return
  const traits=[...new Set(memoryOf(s).traits)]
  const sequences=recent(s.memory?.recent).map(row=>row.map(id=>ids.indexOf(id)).join(''))
  // No site names, chat text, file content, model replies or approval state.
  const instruction=JSON.stringify({version:1,at:s.stamp.at,revision:s.stamp.revision,traits,sequences})
  return {workspacePath,pattern,instruction,success:true,uses:0}
}
function merge(s,item,workspacePath,now){
  if(!enabled(s)||item.workspacePath!==workspacePath||item.pattern!==pattern)return false
  try{
    const m=JSON.parse(item.instruction)
    if(m.version!==1||!Number.isSafeInteger(m.at)||m.at<1||m.at>now+300000||
      !/^[0-9a-f-]{36}$/.test(m.revision)||m.at<(s.stamp?.at||0)||
      (m.at===s.stamp?.at&&m.revision<=s.stamp.revision))return false
    if(!Array.isArray(m.traits)||m.traits.length>20||!Array.isArray(m.sequences)||m.sequences.length>30)return false
    const traits=memoryOf({enabled:true,rows:[],memory:{traits:m.traits}}).traits
    if(traits.length!==m.traits.length||!m.sequences.every(x=>typeof x==='string'&&/^[0-5]{2,5}$/.test(x)))return false
    const sequences=recent(m.sequences.map(x=>[...x].map(i=>ids[Number(i)])))
    if(sequences.length!==m.sequences.length)return false
    s.memory={...s.memory,traits,recent:sequences}
    s.stamp={at:m.at,revision:m.revision,dirty:false}
    return true
  }catch{return false}
}
module.exports={enabled,changed,encode,merge,pattern}
