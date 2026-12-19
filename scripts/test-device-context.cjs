const test=require('node:test')
require('./test-live-access.cjs')
const assert=require('node:assert/strict')
const path=require('node:path')
const device=require('../electron/device-context.cjs')
const windows=require('../electron/computer-agent.cjs')
const phone=require('../electron/phone-agent.cjs')
const {replyMode,localReplies,followDevice}=require('../electron/reply-mode.cjs')
const {casual}=require('../electron/casual.cjs')
const {read,route,judge}=require('./exercise-understanding.cjs')
const signal=()=>AbortSignal.timeout(5000)

test('the 62 Qwen development prompts reach their real handler, with device details',()=>{
  const data=read(path.join(__dirname,'understanding-qwen43.txt'))
  assert.equal(data.length,62)
  const actions=[]
  for(const [id,t] of data){
    const q=casual(t),r=route(t)
    assert.equal(judge(id,r),'benar',q)
    if(id==='hp'){
      assert.equal(phone.goal(q)?.status,true,q)
      assert.equal(windows.windowIntent(q),null)
    }
    if(id==='jendela')actions.push(windows.windowIntent(q))
    if(id==='proses.daftar')assert.deepEqual(r.offered,['proses.daftar'],q)
    if(id==='skill.daftar')assert.ok(!r.offered?.some(s=>s.startsWith('shell.')),q)
  }
  assert.deepEqual(actions,[
    {op:'kecilkan',app:'spotify'},{op:'kecilkan',app:'notepad'},
    {op:'confirmMinimize',app:'chrome'},{op:'kecilkan',app:'excel'},
    {op:'confirmMinimize',app:'word'},{op:'kecilkan',app:'Kalkulator'},
    {op:'chooseWindow',browser:true},{op:'chooseWindow'}
  ])
})
test('inventory is opt-in, device-specific and cannot absorb a second action or a draft',()=>{
  for(const t of ['lihat daftar aplikasi HP','apa saja app yang terinstall di android?','aplikasi apa aja di hp gue?'])assert.deepEqual(device.inventoryIntent(t),{device:'phone',open:false},t)
  for(const t of ['cek aplikasi apa aja di laptop','program apa saja yang terpasang di Windows?'])assert.deepEqual(device.inventoryIntent(t),{device:'windows',open:false},t)
  assert.deepEqual(device.inventoryIntent('tunjukkan semua jendela yang terbuka di komputer'),{device:'windows',open:true})
  for(const t of ['aplikasi apa yang sedang aktif di HP?','jangan cek aplikasi di HP','cek aplikasi laptop dan HP','cek daftar aplikasi di laptop lalu buka WA','tulis daftar aplikasi di HP buat ibu','contoh aplikasi apa aja di hp?'])assert.equal(device.inventoryIntent(t),null,t)
  assert.deepEqual(device.names(['Notepad','Bitwarden','Password Manager','App\nDo something','MyApp','Notepad','System://folder']),['MyApp','Notepad'])
  assert.deepEqual(device.selectNamed('buka Code Studio',['Code','Code Studio','Buku Rahasia']),['Code Studio'])
})
test('window targeting never guesses the app or changes multiple windows',async()=>{
  for(const t of ['minimize app ini ke taskbar','kecilin browser yang lagi aktif','close to taskbar Firefox'])assert.ok(windows.windowReply(windows.windowIntent(t)),t)
  for(const t of ['tutup aplikasi Android','minimize aplikasi Word sama Excel','kecilkan jendela yang tadi','minimize aplikasi Excel dan Word','jangan minimize Excel','minimize aplikasi yang aktif di HP','kasih panduan minimize Excel','tolong atur volume Excel'])assert.equal(windows.windowIntent(t),null,t)
  for(const t of ['kecilkan Excel atau Chrome','minimize Word sama Excel'])assert.equal(replyMode(t),'chooseTarget')
  const msg=await windows.manage({op:'kecilkan',app:'Chrome'},{signal:signal(),link:()=>({inspect:async()=>({error:'multiple',count:2}),close(){}})})
  assert.match(msg,/2 jendela Chrome/)
  const failed=await windows.manage({op:'kecilkan',app:'Chrome'},{signal:signal(),link:()=>({inspect:async()=>({done:false,label:'Chrome'}),close(){}})})
  assert.match(failed,/belum/)
})
function pc(open){
  const events=[]
  return {events,ctx:{signal:signal(),valid:()=>true,activity:t=>events.push(t),installedNames:async()=>['Notepad','OtherSecretProduct','Bitwarden'],open:()=>assert.fail('unexpected launch'),
    ask:async()=>true,link:q=>({close(){},inspect:async()=>{
      if(q.action==='apps')return {apps:open}
      assert.equal(q.action,'look')
      return {handle:'2',title:'Notepad',host:'',text:'hello',items:[{key:'a',label:'New',kind:'tombol'}]}
    }})}}
}
test('preflight inspects windows once for matching, asks on conflicts and keeps unrelated inventory local',async()=>{
  const models=[{provider:'local',label:'Test'}]
  const two=pc(['Google Chrome','Microsoft Edge','OtherSecretProduct'])
  const result=await windows.run({ctx:two.ctx,task:'lihat tab di browser yang terbuka',models,lane:()=>assert.fail('should ask first')})
  assert.match(result.text,/Chrome.*Edge/)
  assert.doesNotMatch(result.text,/OtherSecret/)
  const single=pc(['Notepad','OtherSecretProduct'])
  let calls=0
  await windows.run({ctx:single.ctx,task:'baca isi di Notepad',models,lane:async({prompt,system})=>{
    calls++
    assert.doesNotMatch(prompt+system,/OtherSecret|Bitwarden/)
    assert.match(prompt,/hello/)
    return {text:'ok'}
  }})
  assert.equal(calls,1)
  assert.match(single.events[0],/Memeriksa aplikasi/)
})
test('requests with reasons preserve targets and never turn a guide or cancellation into a click',()=>{
  for(const [text,app,op] of [
    ['Eits, minimalkan dulu steam-nya ya, lagi main game tapi harus kerja sebentar','steam','confirmMinimize'],
    ['Tolong sembunyikan Word yang tadi baru dibuka, aku butuh ruang layar buat Spotify','word','confirmMinimize'],
    ['ayo close Discord dulu nanti kita lanjut lagi','discord','confirmClose'],
    ['bisa tolong close Notepad ya udah ketik semua','notepad','confirmClose'],
    ['halo kak, bisa close Zoom ya meetingnya selesai','zoom','confirmClose']
  ]){
    const action=windows.windowIntent(casual(text))
    assert.equal(action?.op,op,text)
    assert.equal(action.app.toLowerCase(),app)
    assert.ok(windows.windowReply(action))
    assert.equal(route(text).got,'jendela')
  }
  for(const text of ['Gimana cara kecilin Discord biar gak ribet lihat notif terus?', 'Gimana cara close Chrome biar gak ribet?', 'Eits, jangan tutup Chrome','Yah, batalin tutup Zoom','Close Zoom atau Word?','tap yang itu di HP']){
    assert.equal(route(text).got,'obrolan',text)
    assert.equal(windows.windowIntent(casual(text)),null,text)
  }
  for(const text of ['siapin dong info app mana yang paling depan di HP gue sekarang','apa sih nama app yang terbuka di layar utama HP ini?']){
    assert.equal(phone.goal(casual(text))?.status,true,text)
    assert.equal(device.inventoryIntent(text),null)
  }
  for(const text of ['Show me the installed apps on my phone please','Cek dulu list app apa aja yang udah di-HP aku?']){
    assert.deepEqual(device.inventoryIntent(casual(text)),{device:'phone',open:false})
  }
  const said=casual('Yah bro, kasih tau aku nama aplikasi apa yang terbuka utama di HP ya?')
  assert.equal(phone.goal(said)?.status,true)
  assert.equal(device.inventoryIntent(said),null)
})
test('unchanged windows end a repeated inspection loop without switching providers',async()=>{
  const {ctx,events}=pc(['Notepad'])
  let calls=0
  const lane=async({use:perform})=>{
    calls++
    assert.match(await perform('komputer.lihat',{app:'Notepad'}),/masih sama/)
    await perform('komputer.lihat',{app:'Notepad'})
    assert.fail('stagnant loop continued')
  }
  await assert.rejects(windows.run({ctx,task:'baca isi di Notepad',models:[{provider:'local'},{provider:'other'}],lane}),
    err=>err.fatal&&/tidak berubah/.test(err.message))
  assert.equal(calls,1)
  assert.ok(events.some(e=>/Remote berhenti/.test(e)))
})
test('a model decision timeout stops a late tool call before it can act',async()=>{
  const {ctx}=pc(['Notepad'])
  ctx.decisionMs=10
  const lane=async({use:perform,signal})=>{
    await new Promise(resolve=>setTimeout(resolve,40))
    assert.ok(signal.aborted)
    await assert.rejects(perform('komputer.klik',{nomor:1}),/terlalu lama/)
    return {text:'tidak boleh sukses'}
  }
  await assert.rejects(windows.run({ctx,task:'baca isi di Notepad',models:[{provider:'local'}],lane}),/terlalu lama/)
})
test('asking whether a window closed only lists windows and never triggers close',async()=>{
  for(const [text,name] of [['Siap, Paint udah di-close juga kan?','Paint'],['Halo bro, udah tutup Zoom ya?','Zoom'],['Oke Notepad sudah ditutup ya?','Notepad']]){
    const action=windows.windowIntent(casual(text))
    assert.deepEqual(action,{op:'checkWindow',app:name})
    assert.equal(route(text).got,'jendela')
    for(const visible of [true,false]){
      const calls=[]
      const answer=await windows.windowStatus(action,{signal:signal(),link:q=>({close(){},inspect:async()=>{
        calls.push(q.action);return {apps:visible?[name]:[name+' Plus']}
      }})})
      assert.match(answer,visible?/masih terbuka/:/tidak terlihat/)
      assert.deepEqual(calls,['apps'])
    }
  }
})
test('location-only taps and choices with colons never start Windows control',()=>{
  for(const text of ['Coba klik tombol yang paling atas di bagian bawah ponsel itu dong.','Tolong tap tombol yang sedang menyala di pojok kiri HP aku.','Ayo tekan tombol yang ada di tengah layar HP kamu sekarang.']){
    const q=casual(text)
    assert.equal(replyMode(q),'choosePhone',text)
    assert.equal(windows.goal(q),null)
    assert.equal(phone.goal(q),null)
  }
  for(const text of ['pilih mana yang ditutup: Zoom atau Discord?', 'Batalin aplikasi Discord, kita gak perlu chat di sana.', 'Gak jadi ya kalau kamu jalankan Photoshop, aku cuma mau edit foto simpel.'])
    assert.equal(route(text).got,'obrolan',text)
  assert.equal(windows.windowIntent('Layar laptop udah penuh sama Zoom, bantu sembunyikan dulu Paint ya.').app,'Paint')
  assert.equal(windows.windowIntent('Aku lagi meeting di Discord tapi layar jadi sempit, tolong kecilin Spotify-nya.').op,'confirmMinimize')
})
function android(){
  const log=[]
  const ctx={signal:signal(),valid:()=>true,ask:async()=>{log.push('ask');return true},serial:'TEST',opening:0,settle:0,adb:{
    devices:async()=>[{serial:'TEST',state:'device'}],
    state:async()=>{log.push('state');return {awake:true,locked:false,pkg:'com.android.chrome'}},
    packages:async()=>{log.push('packages');return ['com.android.chrome','com.bca','net.password.manager','com.satu.calculator','com.dua.calculator']},
    layout:async()=>{log.push('layout');return '<hierarchy><node package="com.android.chrome" class="android.widget.TextView" text="data" bounds="[0,0][120,90]"/></hierarchy>'},
    launch:async()=>assert.fail('wrong app launch')
  }}
  return {log,ctx}
}
test('phone inventory requires approval, excludes protected apps and handles multiple devices',async()=>{
  const {ctx,log}=android()
  const denied=await phone.inventory({...ctx,ask:async()=>false})
  assert.match(denied,/dibatalkan/)
  assert.deepEqual(log,[])
  const listed=await phone.inventory(ctx)
  assert.deepEqual(log,['ask','state','packages'])
  assert.match(listed,/chrome/i)
  assert.doesNotMatch(listed,/bca|password|TEST|data/)
  ctx.adb.devices=async()=>[{serial:'X',state:'device'},{serial:'Y',state:'device'}]
  await assert.rejects(phone.inventory(ctx),/Pilih HP/)
})
test('phone preflight keeps the foreground app, asks on duplicates and stops on a lock',async()=>{
  const {ctx,log}=android()
  const hands=phone.createHands(ctx)
  await hands.start('lihat kontak di Chrome')
  assert.deepEqual(log.slice(0,3),['ask','state','packages'])
  assert.equal(log.filter(s=>s==='packages').length,1)
  assert.ok(log.includes('layout'))
  await assert.rejects(hands.perform('hp.lihat',{app:'kalkulator'}),/Beberapa aplikasi/)
  await hands.close()
  const other=android()
  other.ctx.adb.state=async()=>({locked:true})
  await assert.rejects(phone.createHands(other.ctx).start('buka chrome'),/terkunci/)
  assert.deepEqual(other.log,['ask'])
})

test('successive rounds vary their language without calling a device or a provider',()=>{
  const {drills}=require('../electron/device-drills.cjs')
  let last=new Set()
  const all=new Set()
  for(let i=0;i<16;i++){
    const items=drills(i)
    assert.equal(items.length,42)
    for(const {ok,text} of items){
      assert.ok(ok,text)
      assert.equal(last.has(text),false,text)
      all.add(text)
    }
    last=new Set(items.map(row=>row.text))
  }
  assert.equal(all.size,480)
})
test('screen observations count safe controls and never echo contents',()=>{
  assert.equal(device.observation('Notepad',[
    {kind:'kolom',secret:true},{kind:'tombol',label:'hidden',state:'dilarang'},
    {kind:'tombol',label:'sentinel'},{kind:'kolom',value:'sentinel'}
  ]),'Notepad · 1 tombol, 1 kolom terbaca')
})
test('WhatsApp is not SMS or an app with a similar package name',async()=>{
  const {ctx}=android()
  ctx.adb.packages=async()=>['com.android.messaging','com.whatsapp.w4b','com.android.chrome']
  const hands=phone.createHands(ctx)
  await assert.rejects(hands.start('lihat pesan di WhatsApp'),/tidak ketemu/)
  await hands.close()
})

test('a one-tab request cannot press Start, repeat a tap or claim an unverified change',async()=>{
  const {createStandin}=require('./phone-training/standin-adb.cjs')
  for(const unchanged of [false,true]){
    const adb=createStandin({speed:0,overlay:false})
    const task='buka jam di HP lalu pilih tab Stopwatch sekali'
    const hands=phone.createHands({task,adb,signal:signal(),valid:()=>true,opening:0,settle:0,ask:async()=>true})
    try{
      const view=await hands.start(task)
      const number=s=>Number(new RegExp('\\[(\\d+)\\] [^\\n]*'+s).exec(view)?.[1])
      const target=number('Stopwatch'),start=number('Mulai')
      assert.ok(target&&start)
      await assert.rejects(hands.perform('hp.klik',{nomor:start}),/hanya tab/)
      await assert.rejects(hands.perform('hp.klik',{nomor:target,tahan:true}),/hanya tab/)
      if(unchanged)adb.tap=async()=>{adb.sent.push(['tap'])}
      const result=await hands.perform('hp.klik',{nomor:target})
      assert.match(result,unchanged?/Belum bisa memastikan/:/Stopwatch.*sudah dipilih/)
      assert.equal(await hands.perform('hp.klik',{nomor:start}),result)
      assert.equal(adb.sent.filter(([action])=>action==='tap').length,1)
    }finally{await hands.close()}
  }
})

test('a short device answer continues only the immediately preceding screen question',()=>{
  const {parseRemote}=require('../electron/remote-actions.cjs')
  const history=[{role:'user',text:'app apa yang muncul di layar?'},{role:'assistant',text:localReplies.chooseDevice}]
  for(const t of ['HP aja','di hape dong','ponselku','Android'])assert.equal(phone.goal(followDevice(casual(t),history))?.status,true,t)
  for(const t of ['laptop','yang PC','komputer aja'])assert.deepEqual(parseRemote(followDevice(casual(t),history)),{op:'activity'},t)
  for(const t of ['HP lalu buka WA','HP atau laptop','bukan HP','laptop?','jangan','yang tadi'])assert.equal(followDevice(t,history),t)
  for(const h of [[],[...history,{role:'user',text:'batal'}],[{role:'user',text:'klik tombol itu'},history[1]],[history[0],{role:'assistant',text:localReplies.choosePhone}]])assert.equal(followDevice('HP',h),'HP')
})
test('development set checks action, app and read-only mode separately from the broad route',async()=>{
  const rows=read(path.join(__dirname,'understanding-qwen45.txt'))
  assert.equal(rows.length,63)
  const actions=[], handsets=[]
  for(const [label,text] of rows){
    const task=casual(text)
    if(label==='jendela'){
      const mode=replyMode(task)
      const w=windows.windowIntent(task)
      if(mode){assert.equal(w,null,task);actions.push(mode)}
      else actions.push(w?.op+' '+w?.app)
    }
    if(label!=='hp')continue
    assert.equal(windows.windowIntent(task),null,task)
    assert.ok(!replyMode(task),task)
    if(device.inventoryIntent(task)){
      assert.deepEqual(device.inventoryIntent(task),{device:'phone',open:false})
      handsets.push('inventory')
      continue
    }
    assert.equal(phone.goal(task)?.status,true,task)
    const {ctx,log}=android()
    const answer=await phone.screenStatus({...ctx,task})
    assert.match(answer,/aplikasi aktif di HP/i)
    assert.doesNotMatch(answer,/\bdata\b|TEST/i)
    assert.deepEqual(log,['ask','state','layout','state'])
    handsets.push('status')
  }
  assert.deepEqual(actions,[
    'kecilkan Chrome','explain','clarifySize Chrome','kecilkan Chrome','kecilkan Chrome','explain',
    'kecilkan Chrome','kecilkan Chrome','kecilkan excel','tutup spotify','kecilkan word','tutup excel',
    'kecilkan spotify','tutup word','kecilkan excel','tutup word'
  ])
  assert.deepEqual(handsets,Array.from({length:15},(_,i)=>i===4?'inventory':'status'))
})
test('asking what is active is not a tap, and quoting a named phone tab remains valid',()=>{
  for(const t of ['aku cuma mau tau aplikasi apa yang lagi buka di HP','wah hape gue lagi buka app apa sih?','gua mau liat app mana yg nyala di hape?']){
    assert.equal(phone.goal(casual(t))?.status,true,t)
    assert.equal(windows.windowIntent(t),null,t)
  }
  for(const t of ['jangan mau lihat aplikasi apa yang aktif di ponsel','ketik mau lihat app mana yang aktif di HP'])assert.notEqual(phone.goal(t)?.status,true,t)
  const named='buka jam di HP lalu ketuk tab "Stopwatch"'
  assert.ok(!replyMode(named))
  assert.equal(phone.goal(named)?.task,named)
})
test('unknown explanations require the user to confirm the exact named window',async()=>{
  for(const [text,op,app] of [
    ['close Word dulu dong, grafiknya bikin mata perih','confirmClose','Word'],
    ['minimize Notepad dong, teksnya kelihatan aneh','confirmMinimize','Notepad']
  ]){
    const task=windows.windowIntent(casual(text))
    assert.deepEqual(task,{op,app},text)
    assert.match(windows.windowReply(task),new RegExp(app))
    await assert.rejects(windows.manage(task,{signal:signal(),link:()=>assert.fail('unexpected access')}),/belum dipilih/)
  }
})
test('a misspelled verb is never permission, reasons do not select a second application',()=>{
  for(const text of ['minimze Excel ya','minimzie Excel','minimun Excel ini dong']){
    const task=windows.windowIntent(casual(text))
    assert.deepEqual(task,{op:'confirmMinimize',app:'Excel'},text)
    assert.match(windows.windowReply(task),/Maksudnya/)
  }
  assert.deepEqual(windows.windowIntent('kecilkan Word aja, aku lagi meeting di Teams'),{op:'kecilkan',app:'Word'})
  assert.deepEqual(windows.windowIntent('minimize Notepad, aku perlu fokus buat presentasi'),{op:'kecilkan',app:'Notepad'})
})
test('colloquial cancellations, vague locations and competing devices never pick a window',()=>{
  for(const [text,mode] of [
    ['lagi rapat, jangan tutup Chrome dulu','cancelControl'],['tutup Word, gak jadi deh','cancelControl'],
    ['tolong klik tombol “yang tadi” di ponsel saya ya','choosePhone'],
    ['pilih tab "itu" di HP, jangan sampai salah','choosePhone'],
    ['jangan jadi klik tombol simpan di Word','cancelControl'],
    ['batalin niat menutup Telegram ya, masih ada kerjaan','cancelControl'],
    ['kayak di HP tadi, coba ketuk yang ada di situ ya','choosePhone'],
    ['gak jadi mengecilkan Notepad','cancelControl'],['pilih yang barusan di layar ponsel dong','choosePhone'],
    ['eh ketuk tombol yang tadi muncul di HP kamu','choosePhone'],
    ['klik yg itu di HP','choosePhone'],['pilih tab yang tadi di HP dong','choosePhone'],
    ['tolong cek yang aktif di HP atau laptop','chooseSurface'],['tutup yang di belakang','chooseTarget'],
    ['kecilin jendela sebelah kiri di Windows','chooseTarget']
  ]){
    const q=casual(text)
    assert.equal(replyMode(q),mode,text)
    assert.equal(windows.windowIntent(q),null,text)
    assert.equal(phone.goal(q),null,text)
    assert.equal(windows.goal(q),null,text)
  }
  for(const text of ['tutup Word biar bisa buka Chrome lalu tutup Discord','jangan tutup Word','tulis pesan tutup Word','contoh cara minimize Excel','minimize Word, aku lagi ngetik dan tutup Excel']){
    assert.equal(windows.windowIntent(casual(text)),null,text)
  }
})

test('informal window, handset and cancellation regressions reach the intended action, not just the tool family',()=>{
  const rows=read(path.join(__dirname,'understanding-qwen50.txt'))
  assert.equal(rows.length,48)
  const targets=['excel','spotify','notepad','word','edge','telegram','chrome','discord','chrome','excel','word','steam','notepad','edge','discord','spotify']
  const operations=['confirmMinimize','kecilkan','clarifySize','kecilkan','clarifySize','confirmMinimize','confirmMinimize','kecilkan',
    'confirmClose','confirmClose','confirmClose','tutup','tutup','tutup','tutup','tutup']
  for(const [i,[label,text]] of rows.entries()){
    const q=casual(text)
    assert.equal(judge(label,route(text)),'benar',text)
    if(label==='jendela'){
      const w=windows.windowIntent(q)
      assert.equal(w?.app.toLowerCase(),targets[i],text)
      assert.equal(w?.op,operations[i],text)
      assert.equal(phone.goal(q),null,text)
    }else if(label==='hp'){
      assert.equal(windows.windowIntent(q),null,text)
      if(i<24)assert.equal(phone.goal(q)?.status,true,text)
      else assert.deepEqual(device.inventoryIntent(q),{device:'phone',open:false},text)
    }else{
      if(i>=40)assert.equal(replyMode(q),'choosePhone',text)
      else assert.ok(['explain','cancelControl'].includes(replyMode(q)),text)
      assert.equal(windows.windowIntent(q),null,text)
      assert.equal(phone.goal(q),null,text)
    }
  }
})
test('spoken requests preserve device boundaries and do not act on complaints, quoted targets or help requests',()=>{
  for(const [q,expected] of [
    ['tekan tombol yang tadi gue bilang di hape','choosePhone'],
    ['yo, minimalkan Chrome atau Spotify ya','chooseTarget'],
    ['ga usah nyetop aplikasi laptop gue','cancelControl'],['jangan bikin komputer restart sekarang','cancelControl'],
    ['jangan sembunyikan PowerPoint dulu','cancelControl'],['Word jangan ditutup','cancelControl'],
    ['gak bisa close browser pas lagi ngetik','explain'],['gak perlu stop Spotify','cancelControl'],
    ['pencet yang di sana ya','chooseTarget'],['pilih tombol "yang tadi" di hp','choosePhone'],
    ['cari tutorial cara klik ikon jam di HP','explain']
  ]){
    assert.equal(replyMode(casual(q)),expected,q)
    assert.equal(phone.goal(casual(q)),null,q)
    assert.equal(windows.windowIntent(casual(q)),null,q)
  }
  for(const t of ['Word kecilin terus tutup Excel','Word atau Excel minimize','Word tutup sama Discord','Word minimize, jangan ditutup juga deh','ketik Excel kecilin di HP']){
    assert.equal(windows.windowIntent(casual(t)),null,t)
  }
  for(const t of ['tolong buatin list aplikasi yang ada di HP Android aku sekarang','aku mau cek dulu aplikasi apa aja yang ada di HP, bantu kasih tau dong','buatkan daftar aplikasi yang terpasang di ponsel ini, tolong']){
    assert.deepEqual(device.inventoryIntent(casual(t)),{device:'phone',open:false},t)
    assert.equal(windows.windowIntent(casual(t)),null,t)
  }
  const question='Edge kecilin ya, gak butuh layar penuh sekarang'
  const reply=windows.windowReply(windows.windowIntent(question))
  const turns=[{role:'user',text:question},{role:'assistant',text:reply}]
  assert.deepEqual(windows.windowIntent('ke taskbar',turns),{op:'kecilkan',app:'Edge'})
  assert.equal(windows.windowIntent('iya',turns)?.op,'clarifySize')
  assert.equal(windows.windowIntent('ke taskbar',[...turns,{role:'user',text:'bahas musik'}]),null)
  assert.deepEqual(windows.windowIntent('bisa gak minimize aja jendela excel'),{op:'kecilkan',app:'excel'})
  assert.equal(device.inventoryIntent('siapin daftar aplikasi di HP lalu ketuk WhatsApp'),null)
})
