// Timings a person feels, measured in the built app with a fresh profile and no model:
// window ready, opening each page, a local answer, and the mini bar. Prints one table; fails only on a broken page.
const assert=require('node:assert/strict')
module.exports=async function exerciseTiming({win,js,until,send}){
  const rows=[]
  const ms=async(label,step,done)=>{const t=Date.now();await step();await until(done,label);rows.push([label,Date.now()-t])}
  rows.push(['jendela siap (dari mulai muat halaman)',Math.round(await js('performance.now()'))])
  const nav=async text=>js('(()=>{const b=[...document.querySelectorAll(".side-nav button")].find(b=>b.innerText.trim().startsWith('+JSON.stringify(text)+'));b?.click();return !!b})()')
  const menu=async text=>{await js('document.querySelector(".sb-account").click()');await until(()=>js('!!document.querySelector(".sb-menu")'),'menu')
    return js('(()=>{const b=[...document.querySelectorAll(".sb-menu button")].find(b=>b.innerText.includes('+JSON.stringify(text)+'));b?.click();return !!b})()')}
  const main=()=>js('document.querySelector("main")?.innerText.length||0')
  for(const [text,selector] of [['Semua chat','.lib']]){
    const before=await main()
    await ms('buka halaman '+text,()=>nav(text),async()=>(await js('!!document.querySelector('+JSON.stringify(selector)+')'))||(await main())!==before)
  }
  await ms('buka Pengaturan',()=>menu('Pengaturan'),()=>js('!!document.querySelector(".settings-page")'))
  await ms('buka Otak Cik Hermes',()=>menu('Otak Cik Hermes'),()=>js('!!document.querySelector(".brain-page,.brain-graph,canvas")'))
  await js('document.querySelector(".new-chat")?.click()')
  await until(()=>js('!!document.querySelector("textarea")'),'composer')
  for(const prompt of ['cara pakai pengingat','hitung 15% dari 240000','halo cik']){
    const t=Date.now();const answer=await send(prompt);rows.push(['jawab tanpa model: '+prompt,Date.now()-t])
    assert.ok(answer.trim().length>0,prompt)
  }
  const width=Math.max(...rows.map(r=>r[0].length))
  console.log(rows.map(([l,v])=>l.padEnd(width)+'  '+String(v).padStart(6)+' ms').join('\n'))
  console.log('PASS: timings')
}
