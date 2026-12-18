const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const device=require('../electron/device-context.cjs')
const windows=require('../electron/computer-agent.cjs')
const phone=require('../electron/phone-agent.cjs')
const {replyMode}=require('../electron/reply-mode.cjs')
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
      return {handle:'2',title:'Notepad',host:'',text:'hello',items:[]}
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
    assert.equal(items.length,16)
    for(const {ok,text} of items){
      assert.ok(ok,text)
      assert.equal(last.has(text),false,text)
      all.add(text)
    }
    last=new Set(items.map(row=>row.text))
  }
  assert.equal(all.size,176)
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
