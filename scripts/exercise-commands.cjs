// How many everyday sentences reach the right place without a model, and how many are taken by mistake.
// Usage: node scripts/exercise-commands.cjs <file.json> [even|odd] [--show]. Rows are {text,label}; MASSIVE labels are understood.
const fs=require('node:fs')
const toolkit=require('../electron/toolkit.cjs')
const {reminderIntent}=require('../electron/reminders.cjs')
const {personalIntent}=require('../electron/personal-memory.cjs')
const {quickIntent}=require('../electron/quick-actions.cjs')
const {routineIntent}=require('../electron/routines.cjs')
const {googleIntent}=require('../electron/google-work.cjs')
const {baseIntent,knowledgeFor}=require('../electron/base-brain.cjs')
const now=new Date('2026-12-16T09:00:00')
// The same order as startChat in main.cjs.
function place(text){
  if(toolkit.parse(text))return 'tool'
  if(reminderIntent(text,{now}))return 'pengingat'
  const routine=routineIntent(text)
  if(routine)return routine.op==='weather'||routine.op==='city'?'cuaca':'rutinitas'
  const google=googleIntent(text,now)
  if(google)return {agenda:'jadwal',add:'jadwal',mail:'email',send:'email',remove:'jadwal'}[google.op]
  const own=personalIntent(text)
  if(own&&own.length!==0)return 'ingatan'
  if(quickIntent(text))return 'aksi cepat'
  const base=baseIntent(text)
  if(base)return {time:'waktu',date:'waktu',zone:'waktu',day:'waktu',which:'waktu',shift:'waktu',sum:'hitungan',pc:'laptop',projects:'laptop'}[base.op]
  return knowledgeFor(text)?'pengetahuan':'model'
}
const wanted={alarm_set:'pengingat',alarm_query:'pengingat',alarm_remove:'pengingat',calendar_set:'pengingat|jadwal',calendar_query:'jadwal|pengingat',calendar_remove:'jadwal|pengingat',weather_query:'cuaca',datetime_query:'waktu',
  audio_volume_up:'aksi cepat',audio_volume_down:'aksi cepat',audio_volume_mute:'aksi cepat',email_query:'email',email_sendemail:'email',qa_maths:'hitungan',play_music:'aksi cepat'}
module.exports={place,wanted}
if(require.main===module){
  const [file,half]=process.argv.slice(2)
  const rows=JSON.parse(fs.readFileSync(file,'utf8')).filter((_,i)=>half==='even'?i%2===0:half==='odd'?i%2:true)
  const table={},wrong=[]
  for(const {text,label} of rows){
    const want=(wanted[label]||label).split('|'),got=place(text),local=!!wanted[label]||!/_/.test(label)
    const t=table[local&&label!=='model'?label:'lainnya']??={total:0,benar:0,model:0,salah:0}
    t.total++
    if(local&&want.includes(got)||!local&&got==='model'||label==='model'&&got==='model')t.benar++
    else if(got==='model')t.model++
    else{t.salah++;wrong.push([label,got,text])}
    if(process.argv.includes('--show')&&got==='model'&&wanted[label])console.log('  ke model |',label,'|',text)
  }
  console.table(table)
  for(const row of wrong)console.log('SALAH TEMPAT',row.join(' | '))
}
