const labels={
  chromeTab:'Pilih tab Chrome',chromeScroll:'Gulir Chrome',windowsScroll:'Gulir Windows',
  windowsType:'Mengetik di Windows',windowsClick:'Klik di Windows',chromeType:'Mengetik di Chrome',chromeClick:'Klik di Chrome',
  test:'npm test','test:unit':'npm run test:unit','test:all':'npm run test:all',
  build:'Build',check:'Pemeriksaan proyek',lint:'Lint','lint:fix':'Perbaikan lint',typecheck:'Tipe data',
  browser:'Buka halaman',retry:'Pemulihan halaman',controls:'Deteksi tombol',click:'Klik terverifikasi',
  focus:'Fokus aplikasi',codex:'Codex CLI',hermes:'Hermes Agent',fallback:'Pemulihan model',
}
const limit=40
function observe(rows,key,ok,at){
  if(!Object.hasOwn(labels,key)||typeof ok!=='boolean')return rows
  return [...(rows||[]),{key,ok,at}].slice(-limit)
}
function overview(rows=[]){
  const valid=rows.filter(x=>Object.hasOwn(labels,x.key)&&typeof x.ok==='boolean').slice(-limit)
  const items=[...new Set(valid.map(x=>x.key).reverse())].map(key=>{
    const events=valid.filter(x=>x.key===key)
    return {key,label:labels[key],passed:events.filter(x=>x.ok).length,count:events.length,last:events.at(-1).ok}
  })
  return {items,limit,total:valid.length,passed:valid.filter(x=>x.ok).length}
}
// Reorder equivalent choices only. Explicit user selections always take priority.
// Long-term counters, also from the account's other devices, fill in when there is no recent result here.
function rank(options,rows,known={}){
  const {items}=overview(rows)
  const rate=key=>{
    const item=items.find(x=>x.key===key)
    if(item)return (item.passed+1)/(item.count+2)
    const [passed,total]=known?.[key]||[0,0]
    return (passed+1)/(total+2)
  }
  return [...options].sort((a,b)=>rate(b)-rate(a))
}
function modelRecovery({preferred,chosen,mode,interaction,servers,count,answer,detail,available,attempt,started}){
  if(attempt||interaction||servers||count||answer||started)return null
  if(/(?:401|403|invalid.api.key|unauthori[sz]ed|permission denied|login required|not logged in|authenticat|invalid_grant|token.expired|token.revoked)/i.test(detail))return null
  if(/(?:ECONNRESET|EAI_AGAIN|ETIMEDOUT|fetch failed|network error|connection refused|(?:http|status)\D{0,4}50[234])/i.test(detail))return chosen
  if(preferred==='auto'&&mode==='plan'&&available&&/429|quota.exceeded|usage.limit|rate.limit|model.not.found|unknown model/i.test(detail))return chosen==='codex'?'hermes':'codex'
  return null
}
module.exports={observe,overview,rank,modelRecovery}
