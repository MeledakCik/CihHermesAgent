const test=require('node:test')
const assert=require('node:assert/strict')
const {parseTime,nextTime}=require('../electron/reminder-time.cjs')
const {reminderIntent,createReminders}=require('../electron/reminders.cjs')
// Tuesday 15 December 2026, 10:00.
const now=new Date(2026,11,15,10,0)
const show=time=>{const d=new Date(time),p=n=>String(n).padStart(2,'0');return p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}
const read=(text,at=now)=>{const i=reminderIntent(text,{now:at});return i&&(i.op==='add'?[i.kind,show(i.at),i.text,...(i.repeat?[i.repeat.type]:[])].join(' | '):i.op)}

test('everyday reminder sentences give the right time and text',()=>{
  const wrong=[]
  for(const [text,want] of [
    ['ingetin aku jam 7 minum obat','reminder | 12-15 19:00 | Minum obat'],
    ['ingetin aku jam 7 pagi minum obat','reminder | 12-16 07:00 | Minum obat'],
    ['timer 10 menit','timer | 12-15 10:10 | '],
    ['Tolong pasang timer 1 jam 30 menit dong','timer | 12-15 11:30 | '],
    ['timer 5 menit buat mie instan','timer | 12-15 10:05 | Mie instan'],
    ['set timer sejam','timer | 12-15 11:00 | '],
    ['timer setengah jam','timer | 12-15 10:30 | '],
    ['timer satu setengah jam','timer | 12-15 11:30 | '],
    ['10 menit lagi ingetin angkat jemuran','reminder | 12-15 10:10 | Angkat jemuran'],
    ['ingatkan saya 2 jam lagi telepon ibu','reminder | 12-15 12:00 | Telepon ibu'],
    ['ingetin besok jam 9 meeting sama klien','reminder | 12-16 09:00 | Meeting sama klien'],
    ['besok jam 9 ingatkan aku meeting','reminder | 12-16 09:00 | Meeting'],
    ['ingetin aku besok jam 2 jemput adik','reminder | 12-16 14:00 | Jemput adik'],
    ['ingetin nanti malam jam 8 kerjain tugas','reminder | 12-15 20:00 | Kerjain tugas'],
    ['ingetin aku makan malam jam 7','reminder | 12-15 19:00 | Makan malam'],
    ['ingetin aku jam setengah 8 malam nonton bola','reminder | 12-15 19:30 | Nonton bola'],
    ['ingetin jam 7 kurang 15 sore jalan','reminder | 12-15 18:45 | Jalan'],
    ['ingatkan pukul 13.30 bayar listrik','reminder | 12-15 13:30 | Bayar listrik'],
    ['ingetin aku jam 12 siang makan','reminder | 12-15 12:00 | Makan'],
    ['ingetin aku malam ini jam 12 tidur','reminder | 12-16 00:00 | Tidur'],
    ['alarm jam 5','alarm | 12-16 05:00 | '],
    ['pasang alarm jam 4 subuh sahur','alarm | 12-16 04:00 | Sahur'],
    ['bangunin aku jam 6','alarm | 12-16 06:00 | '],
    ['ingetin aku lusa jam 8 ke dokter','reminder | 12-17 08:00 | Ke dokter'],
    ['ingetin hari jumat jam 11 sholat jumat','reminder | 12-18 11:00 | Sholat jumat'],
    ['ingetin aku tanggal 20 jam 9 bayar kos','reminder | 12-20 09:00 | Bayar kos'],
    ['ingetin aku tanggal 3 januari jam 9 servis motor','reminder | 01-03 09:00 | Servis motor'],
    ['ingetin aku 3 hari lagi jam 8 ambil laundry','reminder | 12-18 08:00 | Ambil laundry'],
    ['ingetin tiap hari jam 7 minum vitamin','reminder | 12-16 07:00 | Minum vitamin | daily'],
    ['ingatkan setiap senin dan kamis jam 4 sore les','reminder | 12-17 16:00 | Les | days'],
    ['ingetin senin sampai jumat jam 8 absen','reminder | 12-16 08:00 | Absen | days'],
    ['ingetin tiap 2 jam minum air','reminder | 12-15 12:00 | Minum air | every'],
    ['ingetin aku tiap jam 9 malam tutup toko','reminder | 12-15 21:00 | Tutup toko | daily'],
    ['ingetin tiap tanggal 31 jam 8 gajian','reminder | 12-31 08:00 | Gajian | monthly'],
    ['ingetin aku 30 menit sebelum jam 3 sore meeting','reminder | 12-15 14:30 | Meeting'],
    ['ingetin aku jam 5 sore olahraga 30 menit','reminder | 12-15 17:00 | Olahraga 30 menit'],
    ['jam 3 sore aku ada zoom, tolong ingetin ya','reminder | 12-15 15:00 | Ada zoom'],
    ['bikin pengingat jam 8 malam: kirim laporan','reminder | 12-15 20:00 | Kirim laporan'],
    ['ingetin aku masuk kerja jam 8 pagi','reminder | 12-16 08:00 | Masuk kerja'],
    ['ingetin minggu jam 10 ke gereja','reminder | 12-20 10:00 | Ke gereja'],
    ['kasih tau aku 15 menit lagi matiin kompor','reminder | 12-15 10:15 | Matiin kompor'],
  ])if(read(text)!==want)wrong.push([text,read(text),want])
  assert.deepEqual(wrong,[])
})
test('other sentences are left alone, and a missing time is asked for',()=>{
  for(const text of ['apa itu alarm','buat aplikasi timer 10 menit','jelaskan timer 5 menit di javascript','ingatkan saya apa isi rapat kemarin','jam berapa sekarang','cuaca besok jam 7','volume 50','alarm kebakaran di gedung','kasih tau aku jam 7 di tokyo itu jam berapa di sini','tolong rapikan file jam 7','tunda rilis ke minggu depan','hapus file timer.js','ingat aku suka kopi'])assert.equal(read(text),null,text)
  for(const text of ['ingetin aku minum obat','besok ingetin bayar listrik','pasang alarm','timer','ingetin aku jam 25 tidur'])assert.equal(read(text),'ask',text)
  for(const text of ['daftar pengingat','pengingatku apa aja','cek alarm','ada pengingat apa aja','timer berapa lama lagi','jam berapa alarmku'])assert.equal(read(text),'list',text)
  for(const text of ['batalkan timer','hapus pengingat 2','matiin alarm','hapus semua pengingat','hapus alarm jam 5'])assert.equal(read(text),'cancel',text)
  assert.equal(read('tunda 10 menit'),'snooze')
  assert.equal(parseTime('versi 1.30'),null)
})
test('repeat rules find the next time',()=>{
  const next=(rule,from)=>show(nextTime(rule,from.getTime()))
  assert.equal(next({type:'monthly',day:31,hour:8,minute:0},new Date(2027,0,31,9)),'02-28 08:00')
  assert.equal(next({type:'days',days:[1],hour:8,minute:0},new Date(2026,11,14,8)),'12-21 08:00')
  assert.equal(next({type:'daily',hour:8,minute:0},new Date(2026,11,31,9)),'01-01 08:00')
})
function setup(saved){
  let time=now.getTime(),store=saved||{rows:[]},fail=false
  const shown=[]
  const make=()=>createReminders({read:async()=>structuredClone(store),write:async value=>{if(fail)throw Error('penuh');store=structuredClone(value)},notify:(row,info)=>shown.push([row.text||row.kind,info.late]),now:()=>time})
  return {make,shown,later:ms=>{time+=ms},store:()=>store,fail:value=>{fail=value}}
}
test('a reminder survives a restart, fires once, and can be snoozed',async()=>{
  const s=setup(),first=s.make()
  assert.match(await first.handle('ingetin aku jam 11 minum obat'),/Minum obat.*hari ini jam 11\.00 \(1 jam lagi\)/)
  assert.match(await first.handle('ingetin tiap hari jam 11 vitamin'),/tiap hari jam 11\.00/)
  first.stop()
  const second=s.make()
  assert.equal((await second.view()).length,2)
  s.later(3599000);await second.tick()
  assert.equal(s.shown.length,0)
  s.later(2000);await second.tick();await second.tick()
  assert.deepEqual(s.shown.map(r=>r[0]).sort(),['Minum obat','Vitamin'])
  assert.equal((await second.view()).length,1,'the daily one stays')
  assert.match(await second.handle('tunda 5 menit'),/11\.05/)
  assert.equal((await second.view()).length,2)
  second.stop()
})
test('a reminder missed while the laptop was off is shown as late',async()=>{
  const s=setup(),a=s.make()
  await a.handle('ingetin aku jam 11 rapat');await a.handle('ingetin tiap hari jam 11 vitamin');a.stop()
  s.later(26*3600000)
  const b=s.make();await b.start()
  assert.equal(s.shown.length,2)
  assert.equal(s.shown.find(r=>r[0]==='Rapat')[1],25*3600000)
  b.stop()
})
test('questions, corrections, cancelling and failed saves',async()=>{
  const s=setup(),r=s.make()
  assert.match(await r.handle('besok ingetin bayar listrik'),/jam berapa/)
  assert.match(await r.handle('jam 8'),/Bayar listrik.*besok jam 08\.00/)
  assert.match(await r.handle('ingetin aku jam 7 minum obat'),/19\.00.*jam 07\.00/)
  assert.match(await r.handle('jam 7 pagi'),/besok jam 07\.00/)
  assert.equal((await r.view()).length,2,'the corrected reminder moved')
  assert.match(await r.handle('timer'),/berapa lama/)
  assert.match(await r.handle('10 menit'),/Timer 10 menit mulai/)
  assert.match(await r.handle('hapus pengingat'),/Yang mana/)
  assert.match(await r.handle('hapus pengingat minum obat'),/Dihapus: Minum obat/)
  assert.match(await r.handle('batalkan timer'),/Dihapus: Timer 10 menit/)
  s.fail(true)
  await assert.rejects(r.handle('timer 3 menit'),/penuh/)
  assert.equal((await r.view()).length,1)
  s.fail(false)
  assert.match(await r.tool('pengingat.buat',{teks:'Vitamin',waktu:'2026-12-16T07:00',ulang:'harian'}),/tiap hari jam 07\.00/)
  await assert.rejects(r.tool('pengingat.buat',{teks:'x',waktu:'2026-12-15T09:00'}),/sudah lewat/)
  assert.match(await r.handle('hapus semua pengingat'),/2 pengingat dihapus/)
  r.stop()
})
const {personalIntent,createPersonalMemory}=require('../electron/personal-memory.cjs')
const {sessionIntent}=require('../electron/session-intent.cjs')
test('facts about the person are recognised, requests are not',()=>{
  const kind=text=>{const i=personalIntent(text);return i&&(i.op==='add'?i.kind+(i.rest?'+':''):i.op)}
  const wrong=[]
  for(const [text,want] of [
    ['namaku Ival','nama'],['nama saya Budi Santoso','nama'],['panggil aku Bos ya','nama'],['halo, nama aku Sari','nama'],
    ['aku lebih suka jawaban singkat','kesukaan'],['ingat, aku nggak suka pedas','kesukaan'],['inget ya aku biasanya kerja malam','kebiasaan'],
    ['aku pakai Spotify buat dengerin musik','aplikasi'],['editor favoritku VS Code','aplikasi'],['makanan favoritku sate','kesukaan'],
    ['mulai sekarang jawab pakai bahasa Sunda','cara jawab'],['ingat kalau ulang tahunku bulan Mei','lainnya'],['aku guru SMP, buatkan soal pecahan','pekerjaan+'],
    ['ingat aku minum obat tiap malam','lainnya'],['aku kerja di bengkel','pekerjaan'],
    ['siapa namaku?','name'],['apa yang kamu ingat tentang aku?','list'],['lupakan semua tentang aku','clear'],['lupakan kalau aku suka kopi','forget'],
    ['aku suka lagu apa ya?',null],['aku pakai Word buat skripsi tapi error',null],['ingat catatan proyek pakai sqlite',null],['ingat situs tugas classroom.google.com',null],
    ['ingat kalau aku bilang gas, jalankan tes',null],['simpan file ini',null],['catat todo beli susu',null],['nama file ini apa',null],['aku sering minum obat',null],
    ['panggil aku kalau sudah selesai',null],['aku mau buat aplikasi kasir',null],['lihat memori proyek',null],['lupakan saja',null],['aku biasanya gimana caranya push?',null],['ingat apa yang aku bilang tadi?',null],
  ])if(kind(text)!==want)wrong.push([text,kind(text),want])
  assert.deepEqual(wrong,[])
})
test('memory is saved, corrected, used in prompts, and forgotten',async()=>{
  let store={}
  const make=()=>createPersonalMemory({read:async()=>structuredClone(store),write:async v=>{store=structuredClone(v)}})
  let m=make()
  assert.match((await m.handle('namaku Ival')).text,/Ival/)
  await m.handle('aku suka kopi');await m.handle('aku nggak suka kopi')
  await m.handle('aku pakai Spotify buat dengerin musik')
  assert.deepEqual(await m.handle('aku guru SMP, buatkan soal pecahan'),{saved:'Aku guru SMP'})
  assert.equal(await m.handle('aku guru SMP, buatkan soal aljabar'),null)
  m=make()
  const text=await m.context('halo')
  assert.match(text,/Nama: Ival/);assert.match(text,/nggak suka kopi/);assert.doesNotMatch(text,/- Aku suka kopi/)
  assert.equal(await m.appFor('aplikasi musik'),'Spotify');assert.equal(await m.appFor('chrome'),'')
  assert.equal((await m.handle('siapa namaku')).text,'Kamu **Ival**.')
  assert.match((await m.handle('ingat password wifi aku rahasia123')).text,/tidak kusimpan/)
  assert.match((await m.handle('ingat nomor hp aku 081234567890')).text,/tidak kusimpan/)
  assert.match((await m.handle('lupakan soal kopi')).text,/kulupakan/)
  assert.equal(await m.handle('lupakan rencana liburan'),null)
  await m.enable(false)
  assert.equal(await m.context('halo'),'');assert.equal(await m.handle('aku suka teh'),null)
  await m.enable(true);await m.handle('lupakan semua tentang aku')
  assert.equal((await m.view()).rows.length,0)
})
test('a long memory is cut to the part that matters',async()=>{
  let store={rows:Array.from({length:100},(_,i)=>({id:'r'+i,kind:'lainnya',text:'Aku punya barang contoh ke '+i+' di gudang',time:i}))}
  store.rows.push({id:'x',kind:'lainnya',text:'Kucingku bernama Moli',time:1})
  const m=createPersonalMemory({read:async()=>store,write:async()=>{}})
  const text=await m.context('siapa nama kucingku')
  assert.match(text,/Moli/);assert.ok(text.length<2000)
})
test('reminders and memory about “masuk” do not open the private session',()=>{
  for(const text of ['ingetin aku masuk kerja jam 8 pagi','ingat, aku biasanya masuk kerja jam 8'])assert.equal(sessionIntent(text),null,text)
  assert.equal(sessionIntent('masuk ke gmail'),'login')
  assert.equal(sessionIntent('ingetin jam 7 password: abc123'),'login')
})

test('everyday sentences reach the tools, and explanations stay a direct answer',()=>{
  const {route,right}=require('./exercise-choose.cjs')
  for(const [text,want] of [...require('./choose-cases.json'),...require('./choose-fresh.json')]){
    const r=route(text)
    assert.ok(r.offered?want==='tanpa tool'||want.split('|').some(id=>r.offered.includes(id)):right(want,r.got),text+' -> '+(r.got||r.offered))
  }
  const lane=require('../electron/tool-lane.cjs')
  assert.equal(lane.fits({provider:'groq',kind:'light',text:'buka chrome cari info cicilan kpr 2026'}),false)
  assert.ok(!lane.choose('5 mil itu berapa km',{agent:true}).some(tool=>tool.id==='file.read'),'a sum does not describe project files')
})

test('units written in full are converted',async()=>{
  const toolkit=require('../electron/toolkit.cjs')
  const go=(nilai,dari,ke)=>toolkit.call('ukur.ubah',{nilai,dari,ke},{folder:__dirname,signal:new AbortController().signal})
  assert.match(await go(5,'mile','kilometer'),/= 8,04672 /)
  assert.match(await go(98,'fahrenheit','celcius'),/= 36,66666667 /)
  assert.match(await go(2,'hektar','meter persegi'),/= 20\.000 /)
  assert.match(await go(70,'kilogram','pon'),/= 154,3235835 /)
  await assert.rejects(go(1,'kg','meter'),/Satuan tidak cocok/)
})

test('a used-up daily limit moves to the other Groq model once nothing was answered',()=>{
  const {spare}=require('../electron/fast-lane.cjs')
  const daily=Error('HTTP 429 Rate limit reached on requests per day (RPD): Limit 100, Used 100')
  assert.equal(spare('groq','openai/gpt-oss-120b',daily),'openai/gpt-oss-20b')
  assert.equal(spare('groq','openai/gpt-oss-120b',Object.assign(Error(daily.message),{count:1})),'')
  assert.equal(spare('groq','openai/gpt-oss-120b',Error('HTTP 429 tokens per minute (TPM)')),'openai/gpt-oss-20b','each model has its own minute limit')
  assert.equal(spare('groq','openai/gpt-oss-120b',Error('HTTP 413 Request too large on tokens per minute (TPM): Limit 8000, Requested 9952')),'')
  assert.equal(spare('gemini','gemini-2.5-flash',daily),'')
})

test('a project routine stays with the project tools',()=>{
  const {personalIntent}=require('../electron/personal-memory.cjs')
  assert.equal(personalIntent('Setiap pagi saya cek dependensi proyek dan daftar skrip pengujian.'),null)
  assert.equal(personalIntent('setiap pagi aku ngopi dulu').kind,'kebiasaan')
})
