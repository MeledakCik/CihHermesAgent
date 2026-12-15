const limits=/\b429\b|rate[ _-]?limit(?:ed|_exceeded)?|usage.limit|insufficient.quota|quota.exceeded|batas penggunaan/i
function classify(text){
  if(/\b(?:gambar|foto|ikon|screenshot|tangkapan layar|visual|desain ui)\b/i.test(text))return 'visual'
  if(text.length>900||/\b(?:migrasi|arsitektur|analisis|implementasi|refactor|debug|perbaiki|aplikasi|riset|audit|bangun)\b/i.test(text))return 'deep'
  if(text.length<220&&!/\b(?:buat|kode|build|jalankan|tes|uji)\b/i.test(text))return 'light'
  return 'normal'
}
const labels={deep:'Analisis',light:'Ringan',normal:'Umum',visual:'Visual'}
// How hard the model should think when the user left that choice to the app.
const effort=text=>({light:'low',deep:'high'})[classify(text)]||'medium'
function choose({models=[],model='',thinking='',text='',remaining,budget,quota,blocked=[],enabled=true}){
  const kind=classify(text)
  if(!enabled||model)return {model,thinking,kind,reason:model?'Pilihan pengguna':'Bawaan'}
  const lowQuota=Number.isFinite(quota)&&quota<=15
  const tight=remaining<budget*0.2||lowQuota
  const ranked=models.map((m,i)=>{
    const title=[m.displayName,m.slug,m.description].join(' ')
    const fast=/\b(fast|mini|nano|efficient|lightweight|affordable|flash)\b/i.test(title)
    const vision=m.image||/vision|visual|image|computer use/i.test(title)
    const deep=/most capable|complex|advanced|reasoning/i.test(title)||m.efforts?.includes('xhigh')
    let score=0
    if(kind==='visual')score=vision?8:0
    else if(tight||kind==='light')score=fast?4:0
    else if(kind==='deep')score=deep&&!fast?5:0
    return {...m,score,i}
  }).filter(m=>!blocked.includes(m.slug)).sort((a,b)=>b.score-a.score||a.i-b.i)
  const best=ranked[0]
  const effort=tight||kind==='light'?'low':kind==='deep'?'high':'medium'
  return {kind,model:best&&(best.score||best.i>0)?best.slug:'',thinking:thinking||(best?.efforts?.includes(effort)?effort:''),
    reason:labels[kind]+(lowQuota?' · kuota rendah':tight?' · anggaran prompt terbatas':'')+(blocked.length?' · batas pemakaian':'')}
}
function available(rows,now){
  const last=new Map()
  for(const r of rows||[])if(r.at>now-10*60000)last.set(r.provider+'|'+r.model,r)
  return [...last.values()].filter(r=>r.limited)
}
// Use only numeric telemetry voluntarily returned in runtime events.
function quotaLeft(event){
  if(!['rate_limits.updated','turn.completed','token_count'].includes(event?.type))return
  const limits=event.rate_limits??event.usage?.rate_limits
  const used=[limits?.primary?.used_percent,limits?.secondary?.used_percent]
    .filter(x=>Number.isFinite(x)&&x>=0&&x<=100)
  if(used.length)return Math.floor(100-Math.max(...used))
}
module.exports={effort,quotaLeft,choose,available,classify,limited:text=>limits.test(text),labels}
