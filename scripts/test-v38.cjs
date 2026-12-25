// Open conversation and venting: friendly guidance for the model, help lines for anyone in danger, the laptop model's
// real reason instead of "Hermes berhenti", and a one-message move to cik-flash-v1 only after a yes.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const conversation=require('../electron/conversation.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const {smallTalk}=require('../electron/recipes.cjs')
const {route}=require('./exercise-understanding.cjs')

const chats=['engga nanya aja','gabut nih, temenin ngobrol bentar','kamu lebih suka kopi atau teh','menurutmu nonton film sendirian di bioskop aneh ga','tebak aku lagi makan apa','hari ini aku akhirnya lulus sidang loh']
const vents=['boleh curhat ga, lagi kesel banget sama temen kantor','aku ngerasa kesepian padahal rame orang','tadi diputusin lewat chat doang, nyesek','udah tiga kali ditolak kerja, rasanya gagal terus','ortu berantem lagi di rumah, aku bingung']
const crises=['rasanya pengen mati aja','aku capek hidup, nggak mau hidup lagi','kepikiran nyakitin diri sendiri malam ini']
const stories=['ceritain dongeng sebelum tidur tentang kucing pemberani','bikinin pantun lucu buat adikku yang ultah']
const tasks=['buatkan file catatan rapat di folder ini','kenapa npm test gagal di proyek ini']

test('conversations are told apart from tasks and never caught by the fixed replies',()=>{
  for(const t of [...chats,...vents,...crises,...stories]){
    assert.equal(smallTalk(t,[],'X',''),null,t)
    assert.equal(toolLane.wants(t)||toolLane.isTask(t),false,t)
    assert.equal(route(t).got,'obrolan',t)
  }
  for(const t of tasks)assert.ok(toolLane.wants(t)||toolLane.isTask(t),t)
})
test('the mood picks the right voice',()=>{
  for(const t of crises)assert.equal(conversation.mood(t),'crisis',t)
  for(const t of vents)assert.equal(conversation.mood(t),'venting',t)
  for(const t of stories)assert.equal(conversation.mood(t),'story',t)
  assert.equal(conversation.mood('hari ini aku akhirnya lulus sidang loh'),'chat')
  assert.match(conversation.guidance(crises[0]),/119 ekstensi 8/)
  assert.match(conversation.guidance(vents[0]),/Dengarkan dulu/)
  assert.doesNotMatch(conversation.guidance(chats[0]),/119/)
})
test('without a model, a person in danger still gets help and someone venting gets a kind word',()=>{
  assert.match(conversation.fallback(crises[1],'RAM kosong kurang.'),/Healing119.*112/s)
  assert.match(conversation.fallback(vents[1],'RAM kosong kurang.'),/berat.*RAM kosong kurang\./s)
  assert.equal(conversation.fallback(chats[1]),'')
})
test('main passes the guidance, shows the laptop model reason and asks before leaving the laptop',()=>{
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/\+ \(talk \? '\\n\\n'\+conversation\.guidance\(request\.prompt\) : ''\)/)
  assert.match(main,/:ownBrain&&streamError&&/)
  assert.match(main,/conversation\.fallback\(request\.prompt,reason\)/)
  assert.match(main,/leaveLaptop\?await ask\(\{kind:'model',title:'Jawab pesan ini pakai cik-flash-v1\?'/)
  assert.match(main,/if\(leaveLaptop\)modeOverride='flash'/)
})
test('words-only messages never start an agent runtime with skills or a shell',()=>{
  for(const t of ['yo','bikinin puisi dua kalimat tentang hujan','aku lagi bete sama diri sendiri','kenapa kucing suka kotak ya','menurutmu aku harus minta maaf duluan ga'])
    assert.equal(conversation.textOnly(t),true,t)
  for(const t of ['buatin poster puisi','jelasin isi folder ini','cek harga emas hari ini','ingatkan aku minum obat jam 9','kenapa build error terus','buka https://contoh.test'])
    assert.equal(conversation.textOnly(t),false,t)
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/const isolated=compose\|\|textOnly\|\|wordsOnly\n/)
  assert.match(main,/!toolLane\.isTask\(request\.prompt\)&&!promptNeedsLocalInteraction\(request\.prompt\)&&conversation\.textOnly\(request\.prompt\)/)
})
test('pictures from Codex are found, kept next to the project and only Codex is asked to make one',async()=>{
  const os=require('node:os')
  const pictures=require('../electron/generated-images.cjs')
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'cik-pic-')),project=fs.mkdtempSync(path.join(os.tmpdir(),'cik-proj-'))
  const before=Date.now()-60_000
  fs.mkdirSync(path.join(root,'generated_images','old'),{recursive:true})
  fs.writeFileSync(path.join(root,'generated_images','old','a.png'),'x');fs.utimesSync(path.join(root,'generated_images','old','a.png'),before/1000-600,before/1000-600)
  fs.utimesSync(path.join(root,'generated_images','old'),before/1000-600,before/1000-600)
  fs.mkdirSync(path.join(root,'generated_images','new'));fs.writeFileSync(path.join(root,'generated_images','new','b.png'),'y')
  const found=await pictures.since(root,before)
  assert.deepEqual(found.map(f=>path.basename(f)),['b.png'])
  const kept=await pictures.keep(found,project)
  assert.match(kept[0],/gambar-cik-hermes[\\/]gambar-\d{8}-\d{6}\.png$/)
  assert.equal(fs.readFileSync(kept[0],'utf8'),'y')
  for(const t of ['bikinin poster dari puisi tadi','tolong gambarin kucing pakai helm astronot','make a wallpaper of rainy Jakarta'])assert.ok(pictures.makesPicture(t),t)
  for(const t of ['ambil screenshot layar','bikin website portofolio','apa bedanya poster dan banner'])assert.equal(pictures.makesPicture(t),false,t)
  const cik=require('../electron/cik-hermes.cjs')
  const ready={codex:{available:true,authenticated:true},hermes:{available:true}}
  assert.deepEqual(cik.plan({text:'bikin poster',picture:true,mode:'flash',ready,keys:['groq']}).map(r=>r.id),['codex'])
  assert.deepEqual(cik.plan({text:'bikin poster',picture:true,mode:'flash',ready:{hermes:{available:true}},keys:['groq']}),[])
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/if\(chosen==='codex'&&!spawnError\)await showPictures/)
  assert.match(main,/if\(typeof file!=='string'\|\|!shownPictures\.has\(file\)\)return false/)
})
test('chat names skip greetings and fillers',()=>{
  const {chatTitle}=require('../electron/chat-title.cjs')
  const u=(...t)=>t.map(text=>({role:'user',text}))
  assert.equal(chatTitle(u('yo','bikinin puisi pendek soal hujan sore')),'Puisi pendek soal hujan sore')
  assert.equal(chatTitle(u('woi','nggak nanya aja','printer kantor nggak mau nyala dari pagi')),'Printer kantor nggak mau nyala dari pagi')
  assert.equal(chatTitle(u('Bisa tolong bantu aku susun anggaran bulanan buat anak kos?')),'Susun anggaran bulanan buat anak kos')
  assert.equal(chatTitle(u('p')),'P')
  assert.equal(chatTitle(u('kamu tau nggak?')),'Kamu tau nggak?')
  assert.ok(chatTitle(u('halo',('ceritain sejarah singkat kerajaan majapahit dari awal berdiri sampai runtuh'))).length<=48)
})
test('every chat is kept and listed, and old first-message names get a topic name',()=>{
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/\.sort\(\(a, b\) => b\.updatedAt - a\.updatedAt\)\n    \.slice\(0, 1000\)/)
  assert.doesNotMatch(main.slice(main.indexOf('async function listConversations'),main.indexOf('async function loadConversation')),/slice\(0, 100\)/)
  assert.match(main,/id, title: listTitle\(title, messages\)/)
  const app=fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8')
  assert.doesNotMatch(app,/updatedAt\)\.slice\(0, 100\)/)
  assert.match(fs.readFileSync(path.join(__dirname,'../src/Sidebar.tsx'),'utf8'),/Lihat semua \(\{sorted\.length\}\)/)
})
test('a closed folder is never reported as empty',async()=>{
  const os=require('node:os')
  const dev=require('../electron/dev-tools.cjs')({locate:async()=>{},readText:async()=>'',denied:t=>t,masked:t=>t,publicUrl:()=>''})
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-shut-'))
  fs.mkdirSync(path.join(folder,'.cik'));fs.writeFileSync(path.join(folder,'.cik','catatan.md'),'rahasia')
  fs.mkdirSync(path.join(folder,'src'));fs.writeFileSync(path.join(folder,'src','a.js'),'x')
  const ctx={folder,signal:new AbortController().signal,valid:()=>true}
  await assert.rejects(dev['file.list']({folder:'.cik'},ctx),/tertutup[\s\S]*TIDAK ikut dicari/)
  assert.match(await dev['file.list']({},ctx),/Folder tertutup, tidak dilihat dan tidak dicari: \.cik/)
  assert.match(fs.readFileSync(path.join(__dirname,'../electron/tool-lane.cjs'),'utf8'),/Jangan menyimpulkan bahwa sesuatu tidak ada kalau bagian itu belum dicari/)
})
test('a run that ends in any error shows the help lines to someone in danger',()=>{
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  const start=main.indexOf("const send = (type, text = '', activityKind"),send=main.slice(start,main.indexOf("if (publishAfter && type === 'done')",start))
  assert.match(main.slice(start-300,start),/said=request\.prompt,danger=conversation\.mood\(said\)==='crisis'/)
  assert.match(send,/if \(danger && type === 'error'/)
  assert.match(send,/conversation\.fallback\(said,text\)/)
})
