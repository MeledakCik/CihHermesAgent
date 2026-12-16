const test=require('node:test')
const assert=require('node:assert/strict')
const {scheduleInput,parseSchedule,scheduleIntent,parseCron,nextCron,nextRun,describe}=require('../electron/schedule-parse.cjs')
const {createScheduledJobs}=require('../electron/scheduled-jobs.cjs')

const now=new Date(2026,11,16,13,0) // Rabu 16 Desember 2026, 13.00
const at=(d,h,m=0)=>new Date(2026,11,d,h,m).getTime()

test('reads schedules in Indonesian, English, cron and exact dates',()=>{
  const cases=[
    ['tiap senin jam 9 rangkum berita AI',{kind:'rule',rule:{type:'days',days:[1],hour:9,minute:0}},'rangkum berita AI'],
    ['setiap hari jam 7 pagi cek email',{kind:'rule',rule:{type:'daily',hour:7,minute:0}},'cek email'],
    ['hari kerja jam 8 buat rencana',{kind:'rule',rule:{type:'days',days:[1,2,3,4,5],hour:8,minute:0}},'buat rencana'],
    ['tiap tanggal 1 jam 8 rekap pengeluaran',{kind:'rule',rule:{type:'monthly',day:1,hour:8,minute:0}},'rekap pengeluaran'],
    ['0 9 * * 1-5 rangkum email',{kind:'cron',expr:'0 9 * * 1-5'},'rangkum email'],
    ['cron */30 * * * * cek server',{kind:'cron',expr:'*/30 * * * *'},'cek server'],
    ['2026-12-20 09:00 kirim ringkasan',{kind:'once',at:at(20,9)},'kirim ringkasan'],
    ['every monday 9am summarize news',{kind:'rule',rule:{type:'days',days:[1],hour:9,minute:0}},'summarize news'],
    ['weekdays at 8am plan the day',{kind:'rule',rule:{type:'days',days:[1,2,3,4,5],hour:8,minute:0}},'plan the day'],
  ]
  for(const [text,schedule,rest] of cases){
    const found=parseSchedule(text,{now})
    assert.deepEqual(found.schedule,schedule,text)
    assert.equal(found.rest,rest,text)
  }
  const every=parseSchedule('tiap 2 jam cek harga emas',{now})
  assert.deepEqual(every.schedule,{kind:'rule',rule:{type:'every',ms:7200000},start:now.getTime()+7200000})
  assert.equal(parseSchedule('every 2h check gold',{now}).schedule.rule.ms,7200000)
  assert.equal(parseSchedule('tiap jam cek server',{now}).schedule.rule.ms,3600000)
  assert.deepEqual(parseSchedule('dalam 30 menit cari resep',{now}).schedule,{kind:'once',at:at(16,13,30)})
  assert.deepEqual(parseSchedule('in 45m check',{now}).schedule,{kind:'once',at:at(16,13,45)})
  assert.match(parseSchedule('tiap 1 menit cek',{now}).problem,/5 menit/)
  assert.match(parseSchedule('2026-01-01 09:00 x',{now}).problem,/lewat/)
  assert.equal(parseSchedule('rangkum berita',{now}),null)
})

test('cron expressions match the usual meaning',()=>{
  assert.equal(nextCron('0 9 * * 1-5',now.getTime()),at(17,9))
  assert.equal(nextCron('30 13 * * *',now.getTime()),at(16,13,30))
  assert.equal(nextCron('0 0 1 * *',now.getTime()),new Date(2027,0,1).getTime())
  assert.equal(nextCron('0 8 * * sun',now.getTime()),at(20,8))
  assert.equal(nextCron('*/15 * * * *',at(16,13,7)),at(16,13,15))
  // Day of month OR day of week, as in cron.
  assert.equal(nextCron('0 9 25 * 1',now.getTime()),at(21,9))
  assert.equal(parseCron('61 * * * *'),null)
  assert.equal(parseCron('* * *'),null)
  assert.equal(describe({kind:'cron',expr:'0 9 * * 1-5'}),'Senin sampai Jumat jam 09.00')
  assert.equal(describe({kind:'cron',expr:'15 7 * * *'}),'tiap hari jam 07.15')
})

test('intervals keep their rhythm',()=>{
  const s={kind:'rule',rule:{type:'every',ms:3600000},start:at(16,10)}
  assert.equal(nextRun(s,at(16,13,20)),at(16,14))
  assert.equal(nextRun(s,at(16,14)),at(16,15))
})

test('chat messages about scheduled tasks',()=>{
  const add=scheduleIntent('jadwalkan tiap senin jam 9: rangkum berita AI minggu ini',{now})
  assert.equal(add.op,'add');assert.equal(add.prompt,'rangkum berita AI minggu ini');assert.equal(add.schedule.rule.type,'days')
  const bare=scheduleIntent('tiap 2 jam cek harga emas antam',{now})
  assert.equal(bare.op,'add');assert.equal(bare.prompt,'cek harga emas antam')
  const once=scheduleIntent('buat tugas terjadwal dalam 30 menit: cari resep nasi goreng',{now})
  assert.equal(once.schedule.kind,'once');assert.equal(once.prompt,'cari resep nasi goreng')
  const limited=scheduleIntent('jadwalkan tiap hari jam 8 ajari aku satu kosakata inggris 5 kali',{now})
  assert.equal(limited.times,5);assert.equal(limited.prompt,'ajari aku satu kosakata inggris')
  const cron=scheduleIntent('cron 0 9 * * 1-5 rangkum email penting',{now})
  assert.equal(cron.op,'add');assert.equal(cron.schedule.expr,'0 9 * * 1-5')
  assert.deepEqual(scheduleIntent('daftar tugas terjadwal',{now}),{op:'list'})
  assert.deepEqual(scheduleIntent('tugas terjadwalku',{now}),{op:'list'})
  assert.deepEqual(scheduleIntent('lihat cron job',{now}),{op:'list'})
  assert.deepEqual(scheduleIntent('hapus tugas terjadwal 2',{now}),{op:'remove',ref:'2'})
  assert.deepEqual(scheduleIntent('jalankan tugas terjadwal 1 sekarang',{now}),{op:'run',ref:'1'})
  assert.deepEqual(scheduleIntent('jeda tugas terjadwal berita',{now}),{op:'pause',ref:'berita'})
  assert.deepEqual(scheduleIntent('lanjutkan tugas terjadwal 3',{now}),{op:'resume',ref:'3'})
  assert.equal(scheduleIntent('jadwalkan rangkum berita',{now}).op,'ask')
  // Not tasks: meetings, questions, reminders, and multi-line framed prompts.
  for(const text of ['tiap senin jam 9 rapat tim','setiap hari aku bangun jam 5','apa itu cron job?','ingetin aku tiap hari jam 7 minum obat','bagaimana cara membuat jadwal kuliah','[Tugas terjadwal]\n\ntiap senin jam 9 rangkum berita'])
    assert.equal(scheduleIntent(text,{now})?.op==='add'?'add':null,null,text)
})

function harness({clock=now.getTime(),answer=async()=>({text:'Hasil',provider:'Cik Hermes · Groq'})}={}){
  let saved={jobs:[]},t=clock
  const notes=[],prompts=[]
  const jobs=createScheduledJobs({
    read:async()=>JSON.parse(JSON.stringify(saved)),
    write:async value=>{saved=JSON.parse(JSON.stringify(value))},
    run:async(job,{prompt,signal,onActivity})=>{prompts.push(prompt);return answer(job,{prompt,signal,onActivity})},
    notify:(job,row)=>notes.push({name:job.name,...row}),
    now:()=>t,
  })
  return {jobs,notes,prompts,set:v=>{t=v},get saved(){return saved},settle:()=>new Promise(r=>setTimeout(r,30))}
}

test('a job runs when due, books the next slot first, and keeps its history',async()=>{
  const h=harness()
  const reply=await h.jobs.handle('jadwalkan tiap hari jam 14.00: rangkum berita teknologi')
  assert.match(reply,/aktif tiap hari jam 14\.00/)
  h.set(at(16,14,0,));await h.jobs.tick();await h.settle()
  assert.equal(h.notes.length,1);assert.equal(h.notes[0].text,'Hasil')
  assert.match(h.prompts[0],/Tugas terjadwal Cik Hermes/);assert.match(h.prompts[0],/\[DIAM\]/);assert.match(h.prompts[0],/rangkum berita teknologi$/)
  const view=await h.jobs.view()
  assert.equal(view.jobs[0].next,at(17,14))
  assert.equal(view.runs[view.jobs[0].id][0].status,'ok')
  // The second run sees the first answer, so it does not repeat itself.
  h.set(at(17,14));await h.jobs.tick();await h.settle()
  assert.match(h.prompts[1],/Laporan terakhir dari tugas ini/)
})

test('nothing new stays silent, and failures are written down',async()=>{
  let reply={text:'[DIAM]'}
  const h=harness({answer:async()=>reply})
  await h.jobs.handle('tiap 2 jam cek harga emas')
  h.set(now.getTime()+7200000);await h.jobs.tick();await h.settle()
  assert.equal(h.notes.length,0)
  reply={error:'Kuota habis'}
  h.set(now.getTime()+4*3600000);await h.jobs.tick();await h.settle()
  const view=await h.jobs.view(),runs=view.runs[view.jobs[0].id]
  assert.deepEqual(runs.map(r=>r.status),['failed','silent'])
  assert.equal(h.notes[0].status,'failed')
})

test('missed runs are caught up once, or skipped when asked',async()=>{
  const h=harness()
  const job=await h.jobs.add({prompt:'cek server',schedule:parseSchedule('tiap 1 jam',{now}).schedule})
  const skip=await h.jobs.add({prompt:'cek harga',schedule:parseSchedule('tiap 1 jam',{now}).schedule,catchUp:false})
  h.set(now.getTime()+5.5*3600000);await h.jobs.tick();await h.settle()
  const view=await h.jobs.view()
  assert.equal(h.notes.length,1)
  assert.deepEqual(view.runs[job.id].map(r=>r.status),['ok','missed'])
  assert.match(view.runs[job.id][1].text,/×4/)
  assert.deepEqual(view.runs[skip.id].map(r=>r.status),['missed'])
  assert.equal(view.jobs.find(j=>j.id===job.id).next,now.getTime()+6*3600000)
})

test('one-shot jobs finish, limited jobs stop, and runs never create schedules',async()=>{
  const h=harness({answer:async()=>{await h.jobs.tool('jadwal.buat',{perintah:'x',jadwal:'tiap 1 jam'}).catch(e=>{throw e});return {text:'ok'}}})
  await h.jobs.handle('buat tugas terjadwal dalam 30 menit: cari resep')
  h.set(at(16,13,30));await h.jobs.tick();await h.settle()
  const view=await h.jobs.view()
  assert.equal(view.jobs.length,1);assert.equal(view.jobs[0].enabled,false)
  assert.equal(view.runs[view.jobs[0].id][0].status,'failed')
  assert.match(view.runs[view.jobs[0].id][0].text,/dari dalam tugas terjadwal/)

  const g=harness()
  await g.jobs.handle('jadwalkan tiap 1 jam cek server 2 kali')
  for(const hour of [14,15,16]){g.set(at(16,hour));await g.jobs.tick();await g.settle()}
  const after=await g.jobs.view()
  assert.equal(g.notes.length,2);assert.equal(after.jobs[0].enabled,false)
})

test('a stuck run is stopped, and run now leaves the schedule alone',async()=>{
  let saved={jobs:[]}
  const notes=[]
  const jobs=createScheduledJobs({read:async()=>saved,write:async v=>{saved=v},idle:40,notify:(job,row)=>notes.push(row),
    run:(job,{signal})=>new Promise(resolve=>signal.addEventListener('abort',()=>resolve({text:''})))})
  const job=await jobs.add({prompt:'tugas lama',schedule:parseSchedule('tiap hari jam 9',{now:new Date()}).schedule})
  const before=(await jobs.view()).jobs[0].next
  assert.equal(await jobs.runNow(job.id),true)
  await new Promise(r=>setTimeout(r,150))
  const view=await jobs.view()
  assert.equal(view.runs[job.id][0].status,'stopped');assert.match(view.runs[job.id][0].text,/tidak ada kemajuan/)
  assert.equal(view.jobs[0].next,before)
  assert.equal(view.jobs[0].done,0)
})

test('a run cut off by closing the app is recorded, not repeated',async()=>{
  const saved={jobs:[{id:'a',name:'Berita',prompt:'rangkum berita',schedule:{kind:'rule',rule:{type:'daily',hour:9,minute:0}},enabled:true,next:at(17,9),made:1,pending:{started:at(16,9)}}],runs:{a:[]}}
  const jobs=createScheduledJobs({read:async()=>saved,write:async()=>{},run:async()=>({text:'x'}),now:()=>now.getTime()})
  const view=await jobs.view()
  assert.equal(view.runs.a[0].status,'interrupted')
})

test('the list, pause, resume and remove in words',async()=>{
  const h=harness()
  await h.jobs.handle('jadwalkan tiap senin jam 9: rangkum berita AI')
  await h.jobs.handle('jadwalkan tiap hari jam 7 pagi: ajari aku satu kata inggris')
  assert.match(await h.jobs.handle('daftar tugas terjadwal'),/1\. \*\*Ajari aku|1\. \*\*ajari aku/i)
  assert.match(await h.jobs.handle('jeda tugas terjadwal berita'),/Dijeda/)
  assert.match(await h.jobs.handle('lanjutkan tugas terjadwal berita'),/Aktif lagi/)
  assert.match(await h.jobs.handle('hapus tugas terjadwal 1'),/Dihapus/)
  assert.equal((await h.jobs.view()).jobs.length,1)
  assert.match(await h.jobs.tool('jadwal.daftar'),/Rangkum berita AI/)
})

test('a schedule reads back as the same schedule for editing',()=>{
  for(const text of ['tiap hari jam 7 pagi','hari kerja jam 8','tiap senin jam 9','tiap tanggal 1 jam 8','tiap 2 jam','tiap 45 menit','0 9 * * 1-5','2026-12-20 09:00','cron 30 6 * * 1,3,5']){
    const first=parseSchedule(text,{now}).schedule
    const again=parseSchedule(scheduleInput(first),{now}).schedule
    if(first.kind==='rule'&&first.rule.type==='every')assert.equal(again.rule.ms,first.rule.ms,text)
    else assert.deepEqual(again,first,text)
  }
})

test('everyday sentences that are not scheduled tasks',()=>{
  const plain=['tiap hari aku olahraga jam 6','setiap senin ada rapat jam 9','jadwal kuliah aku hari senin jam 8','berapa lama 2 jam dalam menit','jelaskan apa itu cron job','cara bikin cron job di linux','tiap 2 jam sekali aku minum air, bagus nggak?','buatkan jadwal belajar untuk ujian','jam berapa sekarang','tiap jam berapa kereta lewat','setiap hari kerja aku capek','besok jam 10 ada meeting','ingetin aku tiap 2 jam minum air','alarm jam 5 pagi','timer 10 menit','mode kerja','ringkasan pagi','cuaca besok','set reminder jam 7','hapus pengingat 1','daftar pengingat']
  for(const text of plain){
    const i=scheduleIntent(text,{now})
    assert.ok(!i||i.op!=='add'&&i.op!=='remove'&&i.op!=='run',text+' → '+JSON.stringify(i))
  }
})
test('a model needs a yes to change schedules or to send old chats to an online provider',()=>{
  const {modelConsent}=require('../electron/tool-consent.cjs')
  const made=modelConsent('jadwal.buat',{perintah:'rangkum berita',jadwal:'tiap hari jam 07.00'})
  assert.match(made.info,/tiap hari jam 07\.00/);assert.equal(made.detail,'rangkum berita')
  for(const id of ['jadwal.hapus','jadwal.jalankan'])assert.match(modelConsent(id,{nomor:2}).title,/nomor 2/)
  assert.match(modelConsent('chat.cari',{kata:'turso'},{provider:'Groq'}).title,/Groq/)
  assert.equal(modelConsent('chat.cari',{kata:'turso'},{local:true}),null)
  assert.equal(modelConsent('jadwal.daftar'),null)
})
