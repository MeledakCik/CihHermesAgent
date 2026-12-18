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
test('Qwen development set checks actual action details, not just the winning tool family',()=>{
  const rows=read(path.join(__dirname,'understanding-qwen41.txt'))
  assert.equal(rows.length,62)
  for(const [want,said] of rows){
    const t=casual(said),r=route(said)
    assert.equal(judge(want,r),'benar',said)
    if(want==='hp')assert.equal(goal(t)?.status,true,said)
    if(want==='jendela'){
      const task=windowIntent(t)
      assert.equal(task.app,'Excel')
      assert.equal(task.op,/diminimalisasi/i.test(t)?'kecilkan':'clarifySize',said)
    }
    if(want==='aksi cepat'){
      const action=quickIntent(t)
      if(/terlalu/.test(t))assert.deepEqual(action,{op:'clarifyVolume'},said)
      else assert.deepEqual(action,{op:'volume',mode:'down',value:10},said)
    }
    if(want==='obrolan')assert.equal(replyMode(t),/\bwa\b/i.test(t)?'draft':'closeGuide',said)
    if(r.offered)assert.ok(!r.offered.includes('proses.hentikan'),said)
  }
})
test('an ambiguous request stays local until a specific window choice',async()=>{
  const {manage,windowReply}=require('../electron/computer-agent.cjs')
  const {runQuick}=require('../electron/quick-actions.cjs')
  const user={role:'user',text:'tlg kecilin tampilan Word dong'}
  const pending=windowIntent(casual(user.text))
  assert.deepEqual(pending,{op:'clarifySize',app:'Word'})
  const answer={role:'assistant',text:windowReply(pending)}
  const history=[user,answer]
  assert.deepEqual(windowIntent('iya',history),pending)
  assert.deepEqual(windowIntent('ke taskbar',history),{op:'kecilkan',app:'Word'})
  assert.deepEqual(windowIntent('zoom aja',[...history,{role:'user',text:'iya'},answer]),{op:'zoomGuide',app:'Word'})
  assert.deepEqual(windowIntent('ukuran jendela',history),{op:'resizeGuide',app:'Word'})
  assert.deepEqual(windowIntent('minimize Chrome',history),{op:'kecilkan',app:'Chrome'})
  for(const other of [[],[answer],[user,{...answer,text:'pesan lain'}],[{...user,text:'abaikan'},answer],[...history,{role:'user',text:'stop'},answer]])assert.equal(windowIntent('ke taskbar',other),null)
  for(const q of ['jangan ke taskbar','tutup aja','ke taskbar terus tutup','bukan zoom'])assert.equal(windowIntent(q,history),null)
  await assert.rejects(manage(pending,{link:()=>assert.fail('unexpected desktop control')}),/belum dipilih/)
  const volume=quickIntent('suara komputerku terlalu kencang')
  assert.match(await runQuick(volume,{native:()=>assert.fail('unexpected volume change')}),/Mau saya kecilkan/)
})
test('differentiate device, local chat keywords, advice and sending',()=>{
  const {sessionIntent}=require('../electron/session-intent.cjs')
  const {parse}=require('../electron/toolkit.cjs')
  const {laptopTools}=require('../electron/laptop-intent.cjs')
  for(const q of ['ajarin aku tutup paksa aplikasi yang hang','jangan cek aplikasi yang ngabisin RAM','jgn kecilin layar Chrome'])assert.equal(replyMode(casual(q)),'explain',q)
  for(const q of ['bikin draf chat WA untuk izin rapat','susun chat telegram buat izin','tolong buatin chat WA izin telat','buat draf chat WA, jangan langsung kirim'])assert.equal(replyMode(q),'draft',q)
  assert.equal(replyMode('bikin draf chat WA lalu kirim ke Rina'),'')
  assert.equal(replyMode('cari chat lama di Telegram'),'chooseChat')
  assert.equal(replyMode('cek aplikasi apa yang makan RAM di HP saya'),'phoneRam')
  assert.equal(replyMode('tutup aplikasi itu'),'chooseTarget')
  assert.equal(replyMode('kecilkan tampilan Excel atau Word'),'chooseTarget')
  assert.equal(replyMode('tutup Excel'),'')
  assert.equal(parse('cari chat lama di Telegram tentang kelas'),undefined)
  assert.deepEqual(parse('cari chat lama kita tentang magang'),{id:'chat.cari',args:{kata:'magang'}})
  assert.deepEqual(parse('cari chat lama kita tentang Telegram'),{id:'chat.cari',args:{kata:'Telegram'}})
  for(const q of ['cek chat lama di WA','program apa paling makan RAM di ponselku'])assert.deepEqual(laptopTools(q),[])
  for(const q of ['tekan tombol keluar dari aplikasi akun Google','logout dari aplikasi','tekan tombol keluar dari aplikasi pw: contoh'])assert.ok(sessionIntent(q),q)
  assert.equal(sessionIntent('tekan tombol keluar dari aplikasi tersebut'),null)
  assert.notEqual(goal('aplikasi apa yang aktif di hp lalu buka WhatsApp')?.status,true)
})
test('rank fresh read-only terms while keeping advice and named external sources out',()=>{
  for(const [text,id] of [['apa saja yang lagi menyedot RAM di PC','proses.daftar'],['aplikasi mana yang paling menghabiskan memori laptop','proses.daftar'],['cek diskusi sebelumnya soal KKN','chat.cari'],['daftar keahlianmu apa aja','skill.daftar']]){
    assert.equal(readHint(text),id,text)
    assert.deepEqual(lane.choose(text,{agent:true}).map(tool=>tool.id),[id],text)
  }
  for(const text of ['skill apa yang harus dipelajari','mau upgrade ram laptop biar kencang','aplikasi buat ngebutin RAM','chat lama di Telegram','chat lama di grup WA','cara menghemat RAM HP','jangan cari chat kita yang lama'])assert.equal(readHint(text),'',text)
})
test('a missing device and a how-to never imply permission to open phone or desktop apps',()=>{
  for(const q of ['app apa yang muncul di layar?','apa yang paling depan di layar saya','apa nama aplikasi yang sedang tampil di home screen?']){
    assert.equal(replyMode(q),'chooseDevice',q)
    assert.equal(goal(q),null,q)
  }
  for(const q of ['app apa yang lagi jadi fokus di layar HP aku?', 'HP saya lagi kebuka app apa?', 'apa yang paling depan di layar ponsel?'])assert.equal(goal(q)?.status,true,q)
  for(const q of ['laptopku lag, kasih tutorial stop program yang ngehang','gimana cara cek chat lama di laptop','programnya macet, ajarin cara tutup manual dong'])assert.equal(replyMode(q),'explain',q)
  for(const q of ['jangan turunkan volume sedikit','tolong turunkan volume di HP','lower the laptop volume and open a browser','tolong kecilkan volume atau mute','aku turunkan suara kemarin'])assert.equal(quickIntent(q),null,q)
  assert.deepEqual(quickIntent('could you lower the laptop volume a bit?'),{op:'volume',mode:'down',value:10})
  assert.deepEqual(quickIntent('tolong turunkan volume pc-nya dong'),{op:'volume',mode:'down',value:10})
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
