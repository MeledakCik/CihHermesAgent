const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib')
const {execFileSync}=require('node:child_process')
const {call,parse}=require('../electron/toolkit.cjs')
const {choose}=require('../electron/tool-lane.cjs')
const images=require('../electron/image-compare.cjs'),pages=require('../electron/page-check.cjs')
const guides=require('../electron/skill-guides.cjs'),{readCatalog,withOwn,chooseRelevantSkill}=require('../electron/skill-catalog.cjs')
const toolSync=require('../electron/tool-sync.cjs'),{knowledgeFor,mergeKnowledge}=require('../electron/base-brain.cjs')
const council=path.join(__dirname,'..','resources','council')
const signal=()=>new AbortController().signal
const temp=async t=>{const dir=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'cik-craft-')));t.after(()=>fs.rm(dir,{recursive:true,force:true}));return dir}
const png=(w,h,pixel)=>{
  const chunk=(name,body)=>{const out=Buffer.alloc(12+body.length);out.writeUInt32BE(body.length);out.write(name,4,'latin1');body.copy(out,8);return out}
  const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=6
  const raw=Buffer.alloc(h*(w*4+1))
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)Buffer.from(pixel(x,y)).copy(raw,y*(w*4+1)+1+x*4)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}

test('two screenshots: size, share and place of the change',async t=>{
  const folder=await temp(t),white=[255,255,255,255]
  await fs.writeFile(path.join(folder,'a.png'),png(100,80,()=>white))
  await fs.writeFile(path.join(folder,'b.png'),png(100,80,(x,y)=>x>=64&&x<80&&y<16?[0,0,0,255]:white))
  await fs.writeFile(path.join(folder,'c.png'),png(90,80,()=>[0,0,0,0]))
  const run=(sebelum,sesudah)=>call('gambar.banding',{sebelum,sesudah},{folder,signal:signal()})
  assert.match(await run('a.png','a.png'),/Tidak ada perubahan/)
  assert.match(await run('a.png','b.png'),/3,2% piksel di 1 area\n1\. x 64, y 0, 16×16/)
  assert.match(await run('a.png','c.png'),/Ukuran berbeda[\s\S]*Tidak ada perubahan/)
  assert.throws(()=>images.decode(Buffer.alloc(80)),/bukan PNG/)
  const cut=png(20,20,()=>white);assert.throws(()=>images.decode(cut.subarray(0,60)))
  const huge=Buffer.from(png(2,2,()=>white));huge.writeUInt32BE(60000,16);huge.writeUInt32BE(60000,20)
  assert.throws(()=>images.decode(huge),/25 juta/)
})
test('a function is traced from definition to callers, comments apart',async t=>{
  const folder=await temp(t)
  await fs.writeFile(path.join(folder,'a.js'),'export function ongkir(kg) {\n  return kg*2\n}\nfunction total(){\n  return ongkir(3)\n}\n// ongkir lama\nconst ongkirBaru=1\n')
  await fs.writeFile(path.join(folder,'b.py'),'from a import ongkir\ndef hitung():\n    return ongkir(1)\n')
  await fs.writeFile(path.join(folder,'.env'),'ongkir=rahasia')
  const out=await call('kode.fungsi',{nama:'ongkir'},{folder,signal:signal(),valid:()=>true})
  assert.match(out,/^ongkir · 1 definisi, 4 pemakaian di 2 file/)
  assert.match(out,/a\.js:5 \(di total\)/);assert.match(out,/b\.py:3 \(di hitung\)/);assert.match(out,/\[komentar\]/)
  assert.ok(!/ongkirBaru|rahasia/.test(out))
  await assert.rejects(call('kode.fungsi',{nama:'tidakAda'},{folder,signal:signal(),valid:()=>true}),/tidak ditemukan/)
})
test('two tables: names stay away from a model',async t=>{
  const folder=await temp(t)
  await fs.writeFile(path.join(folder,'a.csv'),'Nama,Stok,Rak\nBeras,10,A\nGula,5,B\n')
  await fs.writeFile(path.join(folder,'b.csv'),'Nama,Stok,Rak\nBeras,8,Gudang Pak Budi\nKopi,5,C\n')
  const run=(source,more={})=>call('data.banding',{lama:'a.csv',baru:'b.csv',...more},{folder,signal:signal(),source})
  const mine=await run('user');assert.match(mine,/1 baru, 1 hilang, 1 berubah/);assert.match(mine,/Stok: 10 → 8/);assert.match(mine,/Kopi/)
  for(const source of ['model','mcp']){const out=await run(source);assert.ok(!/Beras|Gula|Kopi|Budi/.test(out),out);assert.match(out,/Stok: 10 → 8/)}
  await assert.rejects(run('user',{kunci:'Harga'}),/harus ada/)
})
test('the page check only loads the project, its own server and public https',async t=>{
  const top=await temp(t),root=path.join(top,'p');await fs.mkdir(root)
  await fs.writeFile(path.join(root,'x.css'),'');await fs.writeFile(path.join(root,'.env'),'');await fs.writeFile(path.join(top,'luar.js'),'')
  const url=file=>require('node:url').pathToFileURL(file).href,ok=(value,origin=null)=>pages.allowed(value,{root,origin})
  assert.equal(await ok(url(path.join(root,'x.css'))),true)
  assert.equal(await ok(url(path.join(root,'hilang.css'))),true)
  for(const bad of [url(path.join(root,'.env')),url(path.join(top,'luar.js')),url(path.join(top,'tidak-ada.js')),'file://server/share/x','http://127.0.0.1:80/','https://192.168.1.1/','https://10.1.1.1/','https://169.254.169.254/','https://localhost/','https://[::1]/','https://router/','https://2130706433/','ftp://a.com/','javascript:1'])assert.equal(await ok(bad),false,bad)
  assert.equal(await ok('https://cdn.example.com/a.js'),true)
  assert.equal(await ok('http://localhost:3000/a','http://localhost:3000'),true)
  assert.equal(await ok('http://localhost:3001/a','http://localhost:3000'),false)
  assert.equal(await ok(url(path.join(root,'x.css')),'http://localhost:3000'),false)
  assert.equal(pages.localPage('http://a:b@localhost/'),null);assert.equal(pages.localPage('http://localhost.evil.com/'),null)
  let opened=0
  await assert.rejects(call('tampilan.cek',{halaman:'https://contoh.com'},{folder:root,signal:signal(),agent:true,ask:async()=>true,pageCheck:()=>opened++}),/Browser kerja/)
  await fs.writeFile(path.join(root,'i.html'),'<p>x</p>')
  await call('tampilan.cek',{halaman:'i.html'},{folder:root,signal:signal(),agent:true,ask:async()=>false,pageCheck:()=>opened++}).catch(()=>{})
  assert.equal(opened,0)
})
test('release check finds what blocks a release',async t=>{
  const folder=await temp(t),git=(...args)=>execFileSync('git',['-c','user.name=Uji','-c','user.email=uji@example.com','-c','commit.gpgsign=false','-c','core.autocrlf=false',...args],{cwd:folder,stdio:'pipe'})
  git('init','-q');await fs.writeFile(path.join(folder,'package.json'),'{"version":"1.2.0","scripts":{"test":"x"}}')
  await fs.writeFile(path.join(folder,'package-lock.json'),'{"version":"1.2.0"}');await fs.writeFile(path.join(folder,'CHANGELOG.md'),'## 1.2.0')
  git('add','-A');git('commit','-qm','a')
  const run=()=>call('rilis.cek',{},{folder,signal:signal()})
  assert.match(await run(),/^Tidak ada penghalang/)
  git('tag','v1.2.0');await fs.writeFile(path.join(folder,'package-lock.json'),'{"version":"1.1.0"}');await fs.writeFile(path.join(folder,'.env'),'A=1')
  git('add','-A','-f');git('commit','-qm','b');await fs.writeFile(path.join(folder,'baru.txt'),'x')
  const bad=await run()
  for(const part of ['Belum siap rilis: 4','masih versi 1.1.0','Versi belum dinaikkan','1 file belum','.env'])assert.ok(bad.includes(part),part+'\n'+bad)
  assert.ok(!bad.includes('A=1'))
})
test('a skill of your own: shown in full, saved after a yes, found again, removed',async t=>{
  const top=await temp(t),folder=path.join(top,'p'),skillHome=path.join(top,'skills');await fs.mkdir(folder)
  const pack=await readCatalog(council),cards=[]
  let yes=false
  const ctx={folder,skillHome,signal:signal(),agent:true,listSkills:()=>withOwn(pack,skillHome),ask:async card=>{cards.push(card);return yes}}
  const args={nama:'Rekap Mingguan Toko',deskripsi:'Rekap penjualan mingguan toko dari file kasir.',isi:'1. Baca file kasir.\n2. Tulis total per hari.'}
  await call('skill.buat',args,ctx).catch(()=>{})
  await assert.rejects(fs.stat(skillHome));assert.ok(cards[0].detail.includes('2. Tulis total per hari.'))
  yes=true;await call('skill.buat',args,ctx)
  const {skills}=await ctx.listSkills();assert.equal(skills.length,29)
  assert.equal(guides.chooseOwn('tolong rekap penjualan mingguan toko dong',skills)?.id,'rekap-mingguan-toko')
  assert.equal(guides.chooseOwn('halo apa kabar',skills)||null,null)
  assert.match(await call('skill.lihat',{nama:'rekap mingguan toko'},ctx),/buatanmu[\s\S]*Baca file kasir/)
  assert.match(await call('skill.lihat',{nama:'database-and-storage'},ctx),/paket aktif/)
  await assert.rejects(call('skill.buat',{...args,nama:'web ui design'},ctx),/bawaan/)
  await assert.rejects(call('skill.buat',{...args,nama:'../..'},ctx))
  await assert.rejects(call('skill.buat',{...args,isi:'pakai token ghp_'+'a1B2'.repeat(9)},ctx),/kunci/)
  await assert.rejects(call('skill.buat',args,{...ctx,skillHome:undefined}),/dari chat/)
  await assert.rejects(call('skill.hapus',{nama:'web-ui-design'},ctx),/bawaan/)
  await call('skill.hapus',{nama:'rekap mingguan toko'},ctx)
  assert.equal((await ctx.listSkills()).skills.length,28)
})
test('28 skills; every guide exists; ordinary talk loads none',async()=>{
  const {skills}=await readCatalog(council);assert.equal(skills.length,28)
  for(const guide of guides.GUIDES){const text=await guides.read(guide,skills);assert.ok(text.length>200&&text.length<=guides.LIMIT+200,guide.label+' '+text.length)}
  for(const text of ['halo','bikin jadwal belajar buat besok','aku capek banget hari ini','cek soal matematika kelas 5','buka spotify','kapan database ulang tahunku'])
    assert.equal(guides.choose(text,{light:true})||null,null,text)
  assert.equal(chooseRelevantSkill('halo apa kabar',skills)||null,null)
})
test('the new tools are offered for their own requests only',()=>{
  const ids=text=>choose(text,{agent:true}).map(tool=>tool.id)
  const wanted={'bandingkan gambar lama.png sama baru.png':'gambar.banding','fungsi hitungOngkir dipakai di mana aja':'kode.fungsi','cek tampilan index.html di hp':'tampilan.cek','proyek ini udah siap rilis belum':'rilis.cek','apa beda stok-lama.csv sama stok-baru.csv':'data.banding','simpan langkah tadi jadi skill rekap':'skill.buat','hapus skill rekap mingguan':'skill.hapus'}
  for(const [text,id] of Object.entries(wanted))assert.ok(ids(text).includes(id),text+' '+ids(text))
  for(const text of ['baca package.json','ringkas penjualan.csv','cek git status','perbaiki bug di app.js','jalankan tes'])
    assert.deepEqual(ids(text).filter(id=>Object.values(wanted).includes(id)),[],text)
})
test('typed commands reach the new tools',()=>{
  const id=text=>parse(text)?.id
  assert.equal(id('bandingkan gambar a.png dengan b.png'),'gambar.banding');assert.deepEqual(parse('lacak fungsi hitungOngkir').args,{nama:'hitungOngkir'})
  assert.equal(id('cek tampilan index.html'),'tampilan.cek');assert.equal(id('cek siap rilis'),'rilis.cek')
  assert.equal(id('bandingkan tabel a.csv dengan b.xlsx kunci SKU'),'data.banding');assert.equal(id('hapus skill rekap mingguan'),'skill.hapus')
})
test('results of a tool the server does not know yet wait',()=>{
  const stats={items:[{step:'rilis.cek',day:'2026-12-24',ok:1,failed:0,ms:5},{step:'file.read',day:'2026-12-24',ok:1,failed:0,ms:5}]}
  const sent=extra=>JSON.stringify(toolSync.body({tools:[],rows:[],runs:[],goneTools:[],...extra},stats).results)
  assert.ok(!sent({}).includes('rilis.cek')&&sent({}).includes('file.read'))
  assert.ok(sent({toolsKnown:toolSync.knownTo([{id:'rilis.cek'}])}).includes('rilis.cek'))
  assert.deepEqual(toolSync.knownTo(undefined),[])
})
test('built-in answers about the app do not take over other questions',()=>{
  const lines=require('node:fs').readFileSync(path.join(__dirname,'knowledge-questions.txt'),'utf8').split(/\r?\n/).filter(line=>line&&!line.startsWith('#')).map(line=>line.split(' | '))
  const right=lines.filter(([id,text])=>(knowledgeFor(text)?.id||'-')===id)
  assert.ok(right.length>=65,right.length+'/'+lines.length)
  for(const [id,text] of lines)if(id==='-')assert.equal(knowledgeFor(text),null,text)
  assert.equal(mergeKnowledge([]).length,91)
})
test('an older copy of the same skill pack does not hide the newer skills',async t=>{
  const {newestPack}=require('../electron/skill-catalog.cjs'),dir=await temp(t),version=JSON.parse(await fs.readFile(path.join(council,'source.json'),'utf8')).version
  await fs.mkdir(path.join(dir,'.claude-plugin'));await fs.mkdir(path.join(dir,'skills'))
  const put=(name,version)=>fs.writeFile(path.join(dir,'.claude-plugin','plugin.json'),JSON.stringify({name,version}))
  await put('deep-research-domain-council','17.35.0')
  assert.equal(await newestPack(dir,council),council);assert.equal(await newestPack(path.join(dir,'skills'),council),council)
  // The same version, a newer one and somebody's own pack stay the person's choice.
  for(const [name,v] of [['deep-research-domain-council',version],['deep-research-domain-council','99.0.0'],['paket-sendiri','1.0.0']]){await put(name,v);assert.equal(await newestPack(dir,council),dir,name+v)}
  assert.equal(await newestPack('',council),council);assert.equal(await newestPack(path.join(dir,'kosong'),council),path.join(dir,'kosong'))
})
test('reworded answers survive an older server copy, an edited one still wins',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},()=>{
  const now=mergeKnowledge([]).find(e=>e.id==='pengingat')
  const sql=require('node:fs').readFileSync(path.join(__dirname,'..','backend/supabase/migrations/202612160001_base_knowledge.sql'),'utf8')
  const old=/\('pengingat', '[^']*', '(?:[^']|'')*'::jsonb, '((?:[^']|'')*)'\)/.exec(sql)[1].replaceAll("''","'")
  assert.equal(mergeKnowledge([{...now,answer:old}]).find(e=>e.id==='pengingat').answer,now.answer)
  assert.equal(mergeKnowledge([{...now,answer:'Diubah pemilik.'}]).find(e=>e.id==='pengingat').answer,'Diubah pemilik.')
})
test('a model gets matching facts about the app, other questions get none',()=>{
  const {relatedFacts}=require('../electron/base-brain.cjs')
  assert.match(relatedFacts('jelaskan cara kerja otak lokal di Cik Hermes waktu RAM tipis'),/Otak lokal|otak lokal/)
  for(const text of ['bikin puisi tentang hujan','gimana cara ganti tema di wordpress','aku capek'])assert.equal(relatedFacts(text),'',text)
})
test('new wording reaches its place and look-alikes stay a conversation',()=>{
  const {route,judge}=require('./exercise-understanding.cjs')
  for(const [want,text] of [['jendela/aksi cepat','minimize semua jendela'],['jendela/aksi cepat','kecilin semua jendela'],['rutinitas','besok di surabaya panas ga'],['ingatan','catat bahwa nomor kamar hotelku 512'],['web.search/web','siapa pemenang piala dunia terakhir, cari di internet'],['dasar','berapa persen daya yang tersisa sekarang'],['aksi cepat','play musiknya lagi'],
    ['obrolan','besok aku panas ga ya kalau pakai jaket'],['obrolan','catat bahwa buku itu mahal'],['obrolan','kenapa orang suka minimize masalah']])assert.equal(judge(want,route(text)),'benar',text)
  assert.notEqual(judge('jendela/aksi cepat',route('minimize semua kecuali chrome')),'benar')
})
test('questions about something else are never answered with app help',()=>{
  const {casual}=require('../electron/casual.cjs'),{knowledgeFor}=require('../electron/base-brain.cjs')
  for(const text of ['cara nyambungin printer ke laptop','kenapa gemini jawabannya beda sama chatgpt','gimana cara hapus akun instagram','cara bikin rekap nilai di excel pakai rumus','berapa ram yang bagus buat gaming','kenapa jawaban soal nomor 5 salah','cara commit ke hubungan serius','cara upload foto ke instagram','kenapa wifi ga jalan','cara uninstall game di steam','cara cari kerja di jakarta','gimana cara uninstall aplikasi di windows','baca chat dari grup kelas di whatsapp','kamu bisa minimize spotify atau zoom ya kak'])assert.equal(knowledgeFor(casual(text)),null,text)
  for(const [id,text] of [['hp-tidak-terbaca','kenapa hp ku ga kedetect'],['ekspor-jawaban','hasil jawabanmu bisa dijadiin pdf ga'],['model-sambung','caranya nyambungin gemini gimana'],['chatgpt-plus','cara pakai chatgpt plus di sini'],['pengingat-atur','cara liat pengingat yang aktif'],['jadwal-gagal','kenapa tugas terjadwal ga jalan'],['mode-lanjutan','menu editor kode kok hilang'],['hapus-tanpa-izin','apa kamu bisa hapus file tanpa izin'],['cik-base','cik-base-v1 itu apa']])assert.equal(knowledgeFor(casual(text))?.id,id,text)
})
test('“catat bahwa …ku” keeps a fact and refuses codes and PINs',async()=>{
  const {createPersonalMemory}=require('../electron/personal-memory.cjs')
  let store={}
  const m=createPersonalMemory({read:async()=>structuredClone(store),write:async v=>{store=structuredClone(v)}})
  for(const text of ['catat bahwa pin atmku 1234','catat bahwa pinku 9981','catat bahwa kode otpku 551233','simpan kalau passwordku kopi99','catat bahwa cvvku 123'])assert.match((await m.handle(text))?.text||'',/tidak kusimpan/,text)
  await m.handle('catat bahwa nomor kamar hotelku 512')
  assert.deepEqual((await m.view()).rows.map(r=>r.text),['Nomor kamar hotelku 512'])
})
test('example questions cover every answer and find it, other topics find nothing',()=>{
  const questions=require('../electron/base-questions.json'),{knowledgeFor}=require('../electron/base-brain.cjs'),{casual}=require('../electron/casual.cjs')
  assert.deepEqual(Object.keys(questions).sort(),mergeKnowledge([]).map(e=>e.id).sort())
  let right=0,all=0
  for(const [id,list] of Object.entries(questions))for(const text of list){all++;if(knowledgeFor(casual(text))?.id===id)right++}
  assert.ok(right/all>=.9,right+'/'+all)
  // An answer that is switched off on the server stays away, also here.
  assert.equal(knowledgeFor('berapa lama chat disimpan',mergeKnowledge([{id:'chat-disimpan',enabled:false}])),null)
  for(const text of ['cara ganti tema wordpress','berapa harga api openai','siapa pembuat whatsapp','cara update windows 11','cara hapus semua data di hp','internet di rumahku lemot kenapa','cara ganti nama di gojek','cara nyambungin tv ke wifi','kenapa aku sering lupa','cara bikin alarm rumah dari arduino','hapus semua chat'])assert.equal(knowledgeFor(casual(text)),null,text)
})
test('everyday unit questions are counted here, unknown pairs are not',()=>{
  const {parse}=require('../electron/toolkit.cjs')
  assert.deepEqual(parse('5 mil itu berapa kilometer'),{id:'ukur.ubah',args:{nilai:5,dari:'mil',ke:'kilometer'}})
  assert.deepEqual(parse('berapa cm 3 inci'),{id:'ukur.ubah',args:{nilai:3,dari:'inci',ke:'cm'}})
  for(const text of ['5 ribu berapa dolar','10 kg berapa km','2 orang berapa kamar'])assert.ok(!parse(text),text)
})
test('a request to delete files gets the command tool and says how, changing a line does not',async()=>{
  const lane=require('../electron/tool-lane.cjs'),ids=(text,agent=true)=>lane.choose(text,{agent}).map(tool=>tool.id)
  assert.ok(ids('hapus semua file .log di folder ini sekarang').includes('shell.run'))
  assert.ok(!ids('hapus semua file .log di folder ini sekarang',false).includes('shell.run'))
  assert.ok(!ids('hapus baris kosong di app.js').slice(0,2).includes('shell.run'))
})
test('days, times and places in another order still reach their place',()=>{
  const {route,judge}=require('./exercise-understanding.cjs'),{parseSchedule}=require('../electron/schedule-parse.cjs')
  assert.deepEqual(parseSchedule('tiap senin rabu jam 7 pagi: ringkas berita').schedule.rule.days,[1,3])
  assert.equal(parseSchedule('tiap jumat sore jam 4 rekap tugas').schedule.rule.hour,16)
  for(const [want,text] of [['jadwal','bikin jadwal tiap senin rabu jam 7 pagi: ringkas berita ekonomi'],['jadwal','tiap jumat sore jam 4 rekap tugas minggu ini'],['rutinitas','bogor hujan ga malam ini'],['dasar','jam berapa di sini'],['aksi cepat','senyapin laptop'],['aksi cepat','skip lagu ini'],['aksi cepat','layarnya terangin dikit'],['pengingat','20 menit lagi suruh aku angkat jemuran'],['komputer','di notepad ketik daftar belanja minggu ini'],['chat.cari','cari chat yang ngomongin diskon'],
    ['obrolan','kemarin bos suruh aku lembur'],['obrolan','kenapa harga diri itu penting']])assert.equal(judge(want,route(text)),'benar',text)
  assert.notEqual(route('gimana cara ketik cepat di word').got,'komputer')
  assert.notEqual(route('cari tulisan login di folder src').got,'sesi privat')
  assert.equal(route('masuk ke gmail').got,'sesi privat')
})
test('deleting files always waits for a card, in the tool lane and before another runtime starts',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),toolkit=require('../electron/toolkit.cjs'),{runtimeConsent}=require('../electron/tool-consent.cjs'),{operator,routine}=require('../electron/operator.cjs')
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-hapus-')),file=path.join(folder,'lama.log');fs.writeFileSync(file,'x')
  try{
    // A refusal, whatever the model sends, leaves the file. “Akses penuh” does not skip the card either.
    const cards=[],run=ask=>toolkit.call('shell.run',{command:'Remove-Item lama.log'},{folder,agent:true,signal:new AbortController().signal,valid:()=>true,timeout:60000,ask})
    assert.match(await run(async card=>{cards.push(card);return false}),/Dibatalkan/)
    assert.ok(fs.existsSync(file));assert.match(cards[0].detail,/lama\.log/)
    const sent=[],sender=Object.assign(new (require('node:events').EventEmitter)(),{isDestroyed:()=>false,send:(_,event)=>sent.push(event)}),stop=new AbortController()
    const full=operator({id:'hapus',sender,signal:stop.signal,valid:()=>true,full:true}),waiting=run(full.ask).catch(error=>error)
    await new Promise(done=>setTimeout(done,50));assert.ok(sent.some(event=>event.data.token));assert.equal(cards[0][routine],undefined)
    stop.abort();await waiting;assert.ok(fs.existsSync(file))
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
  for(const text of ['hapusin semua file log','approve hapus semua file .log di folder ini','bersihin file log di folder ini','hilangkan semua file tmp','buang semua file .log','kosongkan folder logs']){
    assert.ok(runtimeConsent(text,{mode:'agent',runtime:'Codex CLI'}),text)
    assert.equal(runtimeConsent(text,{mode:'agent',lane:'model'}),null);assert.equal(runtimeConsent(text,{mode:'plan'}),null)
  }
  for(const text of ['gimana cara hapus file di windows','hapus baris kosong di app.js','rapikan kode di app.js','buat file laporan.md'])assert.equal(runtimeConsent(text,{mode:'agent'}),null,text)
})

test('the project is copied before another runtime, and what it changed comes back',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),toolkit=require('../electron/toolkit.cjs'),{createBackups,note}=require('../electron/file-undo.cjs')
  const top=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'cik-cadangan-'))),folder=path.join(top,'proyek'),root=path.join(top,'simpan'),at=name=>path.join(folder,name)
  const put=(name,text)=>{fs.mkdirSync(path.dirname(at(name)),{recursive:true});fs.writeFileSync(at(name),text)},has=name=>fs.existsSync(at(name)),text=name=>fs.readFileSync(at(name),'utf8')
  const backups=createBackups({root}),cards=[],ctx={folder,agent:true,signal:new AbortController().signal,valid:()=>true,backups,ask:async card=>{cards.push(card);return true}}
  const back=(args={},more={})=>toolkit.call('file.pulihkan',args,{...ctx,...more}),kept=()=>fs.existsSync(root)?fs.readdirSync(root):[]
  try{
    put('a.txt','satu');put('src/b.js','dua');put('foto.bin',Buffer.from([0,1,2]));put('.env','KUNCI=x');put('.github/ci.yml','ci');put('node_modules/x.js','x')
    await assert.rejects(back(),/Belum ada cadangan/)
    // Nothing changed: the copy goes away and nothing is said.
    let copy=await backups.take({folder});assert.equal(copy.count,4);assert.equal(note(await backups.finish(copy.id,folder)),'');assert.equal(kept().length,0)
    copy=await backups.take({folder,label:'sebelum Codex CLI'})
    assert.ok(!kept().some(id=>fs.readdirSync(path.join(root,id)).some(name=>name!=='isi.json'&&fs.readFileSync(path.join(root,id,name),'utf8').includes('KUNCI'))),'keys are not copied')
    put('a.txt','rusak!');fs.rmSync(at('src'),{recursive:true});fs.rmSync(at('foto.bin'));fs.rmSync(at('.github'),{recursive:true});fs.rmSync(at('.env'));put('baru.txt','baru')
    const done=await backups.finish(copy.id,folder)
    assert.deepEqual(done,{changed:['a.txt'],removed:['.github/ci.yml','foto.bin','src/b.js'],added:['baru.txt'],gone:['.env']})
    assert.match(note(done),/1 file diubah.*3 file dihapus.*balikin perubahan terakhir[\s\S]*tidak ikut dicadangkan: `\.env`/)
    // A no changes nothing. One file can come back alone.
    assert.match(await back({},{ask:async()=>false}),/Dibatalkan/);assert.ok(!has('foto.bin'))
    await back({files:['foto.bin']});assert.deepEqual([...fs.readFileSync(at('foto.bin'))],[0,1,2]);assert.ok(!has('src/b.js'))
    // The person went on in a.txt: the card says so, and that version is kept too.
    put('a.txt','tulisanku')
    await back();assert.match(cards.at(-1).detail,/src\/b\.js {2}\(terhapus/);assert.match(cards.at(-1).detail,/a\.txt {2}\(kamu ubah lagi/)
    assert.equal(text('a.txt'),'satu');assert.equal(text('src/b.js'),'dua');assert.equal(text('.github/ci.yml'),'ci');assert.ok(has('baru.txt'))
    await back();assert.equal(text('a.txt'),'tulisanku')
    // A folder that became a link never leads outside the project.
    copy=await backups.take({folder});fs.rmSync(at('src'),{recursive:true});const out=path.join(top,'luar');fs.mkdirSync(out);fs.symlinkSync(out,at('src'),'junction')
    await backups.finish(copy.id,folder);await assert.rejects(back(),/Tidak ada file yang bisa dikembalikan/);assert.equal(fs.readdirSync(out).length,0);fs.rmSync(at('src'))
    // The app closed during a run: the copy is still usable. An unfinished copy is never offered.
    copy=await backups.take({folder});fs.rmSync(at('foto.bin'));await createBackups({root}).plan(folder).then(plan=>assert.deepEqual(plan.rows.map(row=>row.name),['foto.bin']))
    // Copies do not pile up, and a file that did not change is stored once.
    for(let i=0;i<8;i++){put('a.txt','isi '+i);copy=await backups.take({folder});put('a.txt','isi baru '+i);await backups.finish(copy.id,folder)}
    assert.ok(kept().length<=5)
    const rows=await Promise.all(kept().slice(-2).map(async id=>{const meta=JSON.parse(fs.readFileSync(path.join(root,id,'isi.json')));return fs.statSync(path.join(root,id,String(meta.files.find(row=>row.name==='baru.txt').n))).nlink}))
    assert.ok(rows.every(n=>n>1))
    const small=await createBackups({root:path.join(top,'kecil'),limits:{files:1}}).take({folder});assert.equal(small.partial,true)
  }finally{fs.rmSync(top,{recursive:true,force:true})}
})
test('the delete tool names every file and only moves those to the Recycle Bin',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),toolkit=require('../electron/toolkit.cjs')
  const folder=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'cik-hapus-'))),bin=[],cards=[],at=name=>path.join(folder,name)
  const run=(files,more={})=>toolkit.call('file.hapus',{files},{folder,agent:true,signal:new AbortController().signal,valid:()=>true,ask:async card=>{cards.push(card);return true},trash:async full=>{bin.push(path.basename(full));fs.rmSync(full)},...more})
  try{
    fs.mkdirSync(at('logs'));for(const name of ['satu.log','logs/dua.log','catatan.md','logs/tiga.txt','.env','baru.log'])fs.writeFileSync(at(name),'x')
    assert.match(await run(['*.log'],{ask:async card=>{cards.push(card);return false}}),/Dibatalkan/);assert.equal(bin.length,0)
    assert.equal(cards[0].title,'Hapus 3 file ini?');for(const name of ['satu.log','logs/dua.log','baru.log'])assert.ok(cards[0].detail.includes(name),name)
    // A file that changed while the card waited stays.
    const text=await run(['*.log'],{ask:async()=>{fs.writeFileSync(at('baru.log'),'isi lain');return true}})
    assert.deepEqual(bin.sort(),['dua.log','satu.log']);assert.match(text,/Tidak terhapus:\n- baru\.log/);assert.ok(fs.existsSync(at('baru.log')))
    await run(['tiga.txt']);assert.ok(!fs.existsSync(at('logs/tiga.txt')))
    await assert.rejects(run(['.env']),/dilindungi/);await assert.rejects(run(['../luar.txt']),/dalam folder proyek/);await assert.rejects(run(['*.zip']),/Tidak ada yang dihapus/)
    await assert.rejects(run(['catatan.md'],{agent:false}),/mode Agent/);await assert.rejects(run(['catatan.md'],{trash:undefined}),/Recycle Bin tidak tersedia/);assert.ok(fs.existsSync(at('catatan.md')))
    for(let i=0;i<205;i++)fs.writeFileSync(at('n'+i+'.tmp'),'');await assert.rejects(run(['*.tmp']),/lebih dari 200/)
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
  const {casual}=require('../electron/casual.cjs'),parse=text=>toolkit.parse(casual(text))
  assert.deepEqual(parse('hapusin semua file .log di folder ini sekarang'),{id:'file.hapus',args:{files:['*.log']}})
  assert.deepEqual(parse('hapus semua file log'),{id:'file.hapus',args:{files:['*.log']}})
  assert.deepEqual(parse('hapus file a.txt dan b.txt di folder logs'),{id:'file.hapus',args:{files:['logs/a.txt','logs/b.txt']}})
  for(const text of ['balikin perubahan terakhir','balikin file yang kehapus tadi','kembalikan file yang diubah codex','undo perubahan'])assert.deepEqual(parse(text),{id:'file.pulihkan',args:{}},text)
  for(const text of ['gimana cara hapus file a.txt','hapus file laporan.docx di hp','hapus baris 3 di a.txt','hapus semua file','balikin uang temanku','cara balikin file yang kehapus'])assert.ok(!['file.hapus','file.pulihkan'].includes(parse(text)?.id),text)
  assert.equal(require('../electron/tool-lane.cjs').choose('hapus semua file .log di folder ini sekarang',{agent:true})[0].id,'file.hapus')
})
