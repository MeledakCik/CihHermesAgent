const test=require('node:test')
const assert=require('node:assert/strict')
const {clockIntent,answerClock}=require('../electron/clock.cjs')
const {quickIntent,pickApp,runQuick}=require('../electron/quick-actions.cjs')
const {routineIntent}=require('../electron/routines.cjs')
const {googleIntent,createGoogleWork}=require('../electron/google-work.cjs')
const {reminderIntent}=require('../electron/reminders.cjs')
const {personalIntent}=require('../electron/personal-memory.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const now=new Date(2026,11,16,9,0) // Wednesday

test('dates and clocks elsewhere are worked out on the laptop',()=>{
  assert.match(answerClock(clockIntent('jam berapa di tokyo'),new Date('2026-12-16T02:00:00Z')),/Tokyo sekarang jam \*\*11[.:]00/)
  assert.equal(clockIntent('jam berapa di wakanda'),null)
  assert.match(answerClock(clockIntent('tanggal 17 agustus hari apa'),now),/Senin/)
  assert.match(answerClock(clockIntent('tanggal tiga belas desember hari apa'),now),/13 Desember 2026.*Minggu/)
  assert.match(answerClock(clockIntent('tanggal 31 februari hari apa'),now),/tidak ada/)
  assert.match(answerClock(clockIntent('senin depan tanggal berapa'),now),/21 Desember/)
  assert.match(answerClock(clockIntent('minggu depan tanggal berapa')||{op:'which',weekday:0,next:true},now),/27 Desember/)
  assert.equal(clockIntent('5 hari apa saja yang libur'),null)
})
test('weather questions are understood, stories and science are not',()=>{
  const ask=text=>routineIntent(text,{now})
  assert.deepEqual(ask('apakah besok akan hujan'),{op:'weather',day:1,span:1,city:''})
  assert.equal(ask('bagaimana cuaca minggu ini').span,7)
  assert.equal(ask('apakah hari jumat akan hujan').day,2)
  assert.equal(ask('apa kondisi cuaca di jakarta').city.toLowerCase(),'jakarta')
  for(const text of ['kenapa hujan turun','apa itu hujan asam','aku kehujanan tadi','buatkan puisi tentang hujan','suhu cpu laptopku berapa','cuaca tahun 2017 di bogor'])assert.notEqual(ask(text)?.op,'weather',text)
})
test('a named song opens Spotify, radio and games do not',async()=>{
  assert.deepEqual(quickIntent('putar lagu dari tulus'),{op:'song',name:'tulus'})
  for(const text of ['mainkan ping pong','putar stasiun prambors','putar episode selanjutnya','saya ingin mendengar lelucon','mainkan catur'])assert.notEqual(quickIntent(text)?.op,'song',text)
  const opened=[]
  const options={apps:async()=>[{Name:'Spotify',AppID:'x'}],link:async url=>{opened.push(url)}}
  assert.match(await runQuick({op:'song',name:'sheila on 7'},options),/Spotify/)
  assert.deepEqual(opened,['spotify:search:sheila%20on%207'])
})
test('app names people use find the right app',()=>{
  const apps=['Bitnami for XAMPP','XAMPP Control Panel','Panel Kontrol','Notepad','Notepad++','About Java','Microsoft Store','Pengaturan','Manajer Tugas'].map(Name=>({Name,AppID:Name}))
  for(const [say,want] of [['xampp','XAMPP Control Panel'],['control panel','Panel Kontrol'],['notepad++','Notepad++'],['notepad','Notepad'],['toko','Microsoft Store'],['setting','Pengaturan'],['task manager','Manajer Tugas']])assert.equal(pickApp(say,apps)?.Name,want,say)
})
test('calendar days are understood and deleting is refused plainly',async()=>{
  assert.deepEqual(googleIntent('apakah ada rapat hari jumat',now),{op:'agenda',from:2,days:1,name:'hari jumat'})
  assert.equal(googleIntent('tunjukkan jadwal saya senin depan',now).from,5)
  assert.equal(googleIntent('hapus jadwal rapat besok',now).op,'remove')
  assert.equal(googleIntent('hapus fungsi kalender di kode ini',now),null)
  assert.match(await createGoogleWork({google:{}}).run({op:'remove'}),/belum bisa/)
})
test('asking for weather or music does not save a reminder or a memory',()=>{
  assert.equal(reminderIntent('beri tahu cuaca di bogor dua hari dari sekarang',{now}),null)
  assert.ok(!personalIntent('putar musik favorit saya sekarang')?.text)
})
test('questions about the project read files, plain chat stays free',()=>{
  for(const text of ['baca readme dong','jalanin test yang quran','library apa yang dipakai project ini','ada error ga di log terakhir','cek depupstudio.com lagi down apa engga'])assert.ok(toolLane.wants(text),text)
  for(const text of ['apa arti readme','apa itu library di python','library buku di jakarta yang bagus mana','aku capek banget'])assert.ok(!toolLane.isTask(text),text)
})
test('sums in words and mail from one person',async()=>{
  const {baseIntent,calculate}=require('../electron/base-brain.cjs')
  for(const [text,want] of [['berapa tujuh kali delapan',56],['lima puluh ditambah enam berapa',56],['15 persen dari 200 ribu',30000],['berapa 100 dibagi 4',25]])assert.equal(calculate(baseIntent(text)?.text||''),want,text)
  for(const text of ['berapa kali aku harus minum obat','2 kali sehari itu cukup ga'])assert.notEqual(baseIntent(text)?.op,'sum',text)
  assert.deepEqual(googleIntent('apakah ada email dari paul',now),{op:'mail',all:true,from:'paul'})
  assert.equal(googleIntent('periksa surel baru',now).op,'mail')
  const asked=[]
  const work=createGoogleWork({google:{api:async(_,url)=>{asked.push(new URL(url).searchParams.get('q'));return {messages:[]}}}})
  assert.match(await work.run({op:'mail',all:true,from:'paul'}),/Tidak ada email dari paul/)
  assert.deepEqual(asked,['in:inbox newer_than:60d from:(paul)'])
})
test('the laptop model never shows raw tool calls and stops repeating a step',async()=>{
  const bodies=[]
  const sse=rows=>new Response(rows.map(r=>'data: '+JSON.stringify(r)+'\n\n').join('')+'data: [DONE]\n\n')
  const call={choices:[{delta:{tool_calls:[{index:0,id:'a',function:{name:'todo_list',arguments:'{}'}}]},finish_reason:'tool_calls'}]}
  const request=async(_,o)=>{const body=JSON.parse(o.body);bodies.push(body);return body.tools?sse([call]):sse([{choices:[{delta:{content:'Ada satu tugas.'}}]},{choices:[{delta:{content:'<tool_call>'}}]},{choices:[{delta:{content:'<function=x>'},finish_reason:'stop'}]}])}
  let runs=0
  const r=await toolLane.run({provider:'local',base:'http://127.0.0.1:1/v1',model:'cik-lokal',prompt:'todo apa',asked:'todo apa yang belum selesai',agent:true,signal:new AbortController().signal,request,use:async()=>{runs++;return '1. Perbaiki menu'}})
  assert.equal(r.text,'Ada satu tugas.')
  assert.equal(runs,1)
  assert.equal(bodies.length,3)
})
test('meetings are added on the day that was said, with names as typed',()=>{
  const at=(...d)=>new Date(...d).getTime()
  for(const [text,title,time] of [
    ['Tolong atur untuk saya rapat hari selasa depan pukul sebelas pagi dengan Joko','Rapat dengan Joko',at(2026,11,22,11)],
    ['tambahkan rapat panitia tanggal dua puluh satu pukul tujuh','Rapat panitia',at(2026,11,21,7)],
    ['tambahkan rapat dengan Dika untuk jam tiga sore pada hari selasa','Rapat dengan Dika',at(2026,11,22,15)],
    ['Jadwalkan meeting sama PT Maju Jaya besok jam 14.00','Meeting sama PT Maju Jaya',at(2026,11,17,14)],
  ]){const got=googleIntent(text,now);assert.equal(got?.op,'add',text);assert.equal(got.title,title);assert.equal(got.at,time,text)}
  for(const text of ['buat notulen rapat besok jam 3','atur meeting room di aplikasi','tambah tombol rapat di menu'])assert.notEqual(googleIntent(text,now)?.op,'add',text)
  assert.equal(reminderIntent('ingatkan saya bayar listrik tanggal dua puluh lima jam 8 pagi',{now}).at,at(2026,11,25,8))
})
test('the laptop model does not start without enough free memory',async t=>{
  const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'cik-ram-'));t.after(()=>fs.rm(root,{recursive:true,force:true}))
  await fs.mkdir(path.join(root,'local-brain','e'),{recursive:true})
  await fs.writeFile(path.join(root,'local-brain','e','llama-server.exe'),'x');await fs.writeFile(path.join(root,'local-brain','m.gguf'),'0123456789')
  const brain=require('../electron/local-brain.cjs').createLocalBrain({root,engine:{name:'e'},model:{name:'m',file:'m.gguf',size:10},free:()=>12,launch:()=>assert.fail('started')})
  await assert.rejects(brain.use(async()=>{}),/RAM kosong kurang/)
})
