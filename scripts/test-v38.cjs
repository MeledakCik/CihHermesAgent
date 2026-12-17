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
