// Which tool does an everyday sentence reach? Without --live only the routing is checked and nothing leaves the laptop.
// --live asks the connected Groq model for its first tool call. No tool is ever run, and the key is never printed.
const cases=require(process.argv.includes('--fresh')?'./choose-fresh.json':'./choose-cases.json')
const fastLane=require('../electron/fast-lane.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const router=require('../electron/smart-router.cjs')
const toolkit=require('../electron/toolkit.cjs')
const {reminderIntent}=require('../electron/reminders.cjs')
const {personalIntent}=require('../electron/personal-memory.cjs')
const {quickIntent}=require('../electron/quick-actions.cjs')
const {smallTalk}=require('../electron/recipes.cjs')
const now=new Date('2026-12-15T17:00:00')
// The same order as startChat in main.cjs.
function route(text){
  const exact=toolkit.parse(text)
  if(exact)return {by:'kalimat',got:exact.id}
  if(reminderIntent(text,{now}))return {by:'lokal',got:'pengingat'}
  if(personalIntent(text)?.length!==0&&personalIntent(text))return {by:'lokal',got:'ingatan'}
  if(quickIntent(text))return {by:'lokal',got:'aksi cepat'}
  if(smallTalk(text))return {by:'lokal',got:'tanpa tool'}
  const task={provider:'groq',kind:router.classify(text),text}
  if(fastLane.fits(task)&&!(toolLane.wants(text)&&toolLane.fits(task)))return {by:'langsung',got:'tanpa tool'}
  if(toolLane.fits(task))return {by:'tool',offered:toolLane.choose(text,{agent:true}).map(tool=>tool.id)}
  return {by:'runtime',got:'runtime penuh'}
}
const right=(want,got)=>want.split('|').includes(got)
module.exports={cases,route,right}
if(require.main===module){
  let ok=0
  for(const [text,want] of cases){
    const r=route(text),good=r.offered?want==='tanpa tool'||want.split('|').some(id=>r.offered.includes(id)):right(want,r.got)
    if(good)ok++;else console.log('SALAH',want.padEnd(16),'->',r.got||'ditawari '+r.offered.join(','),'|',text)
  }
  console.log(ok+' dari '+cases.length+' kalimat sampai ke tempat yang benar')
}
