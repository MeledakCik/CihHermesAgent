const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {quickIntent}=require('../electron/quick-actions.cjs')
const {casual}=require('../electron/casual.cjs')
const {readHint}=require('../electron/spoken-intent.cjs')
const {replyMode}=require('../electron/reply-mode.cjs')
const {goal}=require('../electron/phone-agent.cjs')
const {windowIntent}=require('../electron/computer-agent.cjs')
const lane=require('../electron/tool-lane.cjs')
const {route,read,judge}=require('./exercise-understanding.cjs')

test('spoken Indonesian development examples reach the expected handler',()=>{
  const rows=read(path.join(__dirname,'understanding-bahasa.txt'))
  assert.equal(rows.length,55)
  assert.deepEqual(rows.filter(([goal,s])=>judge(goal,route(s))!=='benar'),[])
})
test('requests for advice and drafts do not grant access to an app',()=>{
  for(const s of ['gimana cara tutup paksa aplikasi di laptop','tutorial nyalain bluetooth laptop dong','jangan buka excel dulu','bikin draf pesan WA, jangan kirim'])assert.ok(replyMode(casual(s)),s)
  for(const s of ['jangan matiin bluetooth','ss','kalo bisa jangan buka chrome','gimana cara matikan wifi','tanya volume laptop, jangan dikecilin'])assert.equal(quickIntent(casual(s)),null,s)
  for(const s of ['tips mengatasi laptop lemot','harga RAM laptop','cari chat di whatsapp','cara buka port 3000','paksa tutup aplikasi berat','baca chat grup telegram','apa itu memori komputer','cek ram di hp','laptop gue lemot','cek laptop, jangan ngapa-ngapain'])assert.equal(readHint(s),'',s)
  assert.equal(casual('ketik: jgn ganti gw & brp'),'ketik: jgn ganti gw & brp')
})
test('spoken commands retain direction, percentage, device and target',()=>{
  assert.deepEqual(quickIntent(casual('bisa gak tolong kecilin volume laptop gue dikit?')),{op:'volume',mode:'down',value:10})
  assert.deepEqual(quickIntent(casual('tolong dong setel volume ke 35 persen')),{op:'volume',mode:'set',value:35})
  assert.deepEqual(quickIntent(casual('kecerahan layarnya turunin dikit')),{op:'brightness',mode:'down',value:10})
  assert.deepEqual(windowIntent('minimize jendela chrome, jangan ditutup'),{op:'kecilkan',app:'chrome'})
  assert.deepEqual(windowIntent('kecilkan jendela excel ke taskbar'),{op:'kecilkan',app:'excel'})
  assert.equal(windowIntent('tutup aplikasi Word dan Excel'),null)
  assert.equal(windowIntent('tutup aplikasi selain Word'),null)
  assert.equal(goal(casual('HP gue sekarang lagi kebuka aplikasi apa?')).status,true)
  assert.notEqual(goal('lihat layar hp lalu kirim pesan')?.status,true)
})
test('local and hosted tool selection stays narrow and honors disabled tools',()=>{
  for(const [text,id] of [['yang bikin PC ngadat apaan','proses.daftar'],['Tolong temuin lagi chat kita soal tugas','chat.cari'],['skill apa yang kamu punya','skill.daftar'],['aplikasi apa yang bikin komputer berat tanpa nge-stop programnya?','proses.daftar']]){
    assert.equal(readHint(text),id)
    assert.deepEqual(lane.choose(text,{agent:true}).map(t=>t.id),[id])
    assert.deepEqual(lane.choose(text,{agent:true,off:[id]}),[])
    assert.ok(lane.fits({provider:'local',text,kind:'normal'}))
    assert.ok(!lane.fits({provider:'local',text,kind:'normal',isolated:true}))
  }
})
test('one real catalog result replaces speculative model text, no second request',async()=>{
  let calls=0
  const events=[{delta:{content:'a number the model guessed'}},{delta:{tool_calls:[{index:0,id:'c1',function:{name:'skill_daftar',arguments:'{}'}}]},finish_reason:'tool_calls'}]
  const request=async()=>{calls++;return {ok:true,status:200,headers:new Headers(),body:(async function*(){for(const row of events)yield Buffer.from('data: '+JSON.stringify({choices:[row]})+'\n\n')})()}}
  const shown=[]
  const result=await lane.run({provider:'groq',key:'fixture',model:'fixture',asked:'skill apa yang kamu punya',prompt:'list',agent:true,signal:AbortSignal.timeout(3000),request,onText:s=>shown.push(s),use:async id=>{assert.equal(id,'skill.daftar');return '2 skill di paket aktif\n- a\n- b'}})
  assert.equal(calls,1)
  assert.equal(result.count,1)
  assert.equal(shown.join(''),'2 skill di paket aktif\n- a\n- b')
})
