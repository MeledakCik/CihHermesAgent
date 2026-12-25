// Lessons in the account: which ones go out, and what comes back from the other devices of the same person.
// The laptop keeps its own copy, so lessons work without internet. Whatever comes back passes the same test as a
// lesson learned here, and passes it again on every use, so a changed cloud row can never widen what a lesson may do.
const {createHash}=require('node:crypto')
const idOf=row=>createHash('sha256').update(row.kind+'/'+row.key).digest('hex')
const mine=(s,row)=>!row.owner||row.owner===s.account

function outgoing(s,{all,allowed}){
  const rows=s.rows.filter(row=>row.owner===s.account&&row.rev!==row.sent&&(row.state==='batal'||all&&allowed(row)))
    .map(row=>({id:idOf(row),at:row.rev,...(row.state==='batal'?{gone:true}:row.kind==='gaya'?{kind:'gaya',key:row.key}:{kind:'kalimat',said:row.said,means:row.means,taught:row.taught===true})}))
  return [...s.gone.filter(item=>item.owner===s.account).map(({id,at})=>({id,at,gone:true,forget:true})),...rows].slice(0,60)
}
function confirm(s,sent){
  for(const item of sent){
    if(item.forget)s.gone=s.gone.filter(other=>other.owner!==s.account||other.id!==item.id||other.at!==item.at)
    // Changed again while it was on its way: that change still has to go.
    else for(const row of s.rows)if(row.owner===s.account&&row.rev===item.at&&idOf(row)===item.id)row.sent=item.at
  }
}
// check(said,means) is the lesson test, make() a new row, drop() the usual withdrawal. Returns true when something changed.
function merge(s,item,{keyOf,check,styles,make,drop,bury,limit}){
  if(!item||!/^[0-9a-f]{64}$/.test(item.id)||!Number.isSafeInteger(item.at)||item.at<1)return false
  if(s.gone.some(other=>other.owner===s.account&&other.id===item.id&&other.at>=item.at))return false
  const old=s.rows.find(row=>mine(s,row)&&idOf(row)===item.id)
  const settle=row=>{row.rev=row.sent=item.at}
  if(item.gone===true){
    if(!old)return false
    if(item.at<=old.rev){if(old.state==='batal'&&old.rev===old.sent)settle(old);return false}
    if(item.forget===true){s.rows=s.rows.filter(row=>row!==old);return true}
    const was=old.state
    if(was==='aktif')drop(old,'Dibatalkan di perangkat lain.')
    settle(old)
    return was==='aktif'
  }
  const style=item.kind==='gaya'&&typeof item.key==='string'&&Object.hasOwn(styles,item.key)?styles[item.key]:null
  const key=style?item.key:item.kind==='kalimat'&&typeof item.said==='string'&&typeof item.means==='string'?keyOf(item.said):''
  if(!key||idOf({kind:item.kind,key})!==item.id)return false
  const meaning=style?'':keyOf(item.means)
  const same=old?.state==='aktif'&&keyOf(old.means)===meaning
  if(old&&item.at<=old.rev){if(same&&old.rev===old.sent)settle(old);return false}
  // Cancelled here stays cancelled, unless the person taught it on purpose somewhere else.
  if(old&&!same&&old.not?.includes(meaning)&&item.taught!==true)return false
  const result=style?{ok:true,to:'cara menjawab'}:check(item.said,item.means)
  if(!result.ok)return false
  if(!old&&s.rows.filter(row=>mine(s,row)&&row.state==='aktif').length>=limit)return false
  if(style?.over){
    const other=s.rows.find(row=>mine(s,row)&&row.kind==='gaya'&&row.key===style.over)
    if(other?.state==='aktif'&&other.rev>item.at)return false
    if(other)bury(s,other)
  }
  if(same){settle(old);return false}
  const not=[...new Set([...(old?.not||[]),...(old&&keyOf(old.means)!==meaning?[keyOf(old.means)]:[])])].filter(other=>other!==meaning).slice(-10)
  const row=make({id:old?.id,kind:item.kind,key,said:style?style.title:item.said,means:style?'':item.means,to:result.to,not,taught:item.taught===true,at:item.at,
    why:'Dipelajari di perangkat lain dengan akun yang sama.'})
  settle(row)
  s.rows=[row,...s.rows.filter(other=>other!==old)]
  return true
}
module.exports={idOf,mine,outgoing,confirm,merge}
