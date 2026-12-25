// 0.42: built-in functions of Windows and Android as named tools, so the model stops hunting for them on the screen.
// No real window, phone or model is used.
const test=require('node:test'),assert=require('node:assert/strict')
const system=require('../electron/system-functions.cjs')
const computer=require('../electron/computer-agent.cjs')
const phone=require('../electron/phone-agent.cjs')

test('every entry in the lists is fixed and well formed',()=>{
  for(const [id,[label,uri]] of Object.entries(system.windowsSettings)){assert.match(id,/^[a-z_]+$/);assert.ok(label);assert.match(uri,/^ms-settings:[a-z-]+$/)}
  for(const [id,[label,keys,scope]] of Object.entries(system.windowsShortcuts)){
    assert.match(id,/^[a-z_]+$/);assert.ok(label);assert.ok(['app','sistem'].includes(scope),id)
    assert.match(keys,/^(?:(?:ctrl|alt|shift|win)\+){0,3}(?:[a-z0-9]|f(?:[1-9]|1[0-2])|tab|plus|minus|period|enter)$/,id)
    assert.equal(scope==='sistem',keys.startsWith('win+'),id)
  }
  for(const [,[,action]] of Object.entries(system.androidSettings))assert.match(action,/^android\.settings\.[A-Z_]+$/)
  for(const [,[,command]] of Object.entries(system.androidKeys))assert.match(command,/^(?:input keyevent KEYCODE_[A-Z_]+|cmd statusbar (?:expand-notifications|expand-settings|collapse))$/)
  // Nothing in the lists signs out, shuts down or wipes.
  const all=JSON.stringify([system.windowsShortcuts,system.androidKeys]).toLowerCase()
  assert.ok(!/alt\+f4|power|shutdown|reboot|reset|delete/.test(all))
})

test('links are built from checked values only',()=>{
  const L=system.androidLinks
  assert.equal(L.telepon.build('0812-3456 7890'),'tel:081234567890')
  assert.equal(L.whatsapp.build('0812 3456 7890'),'https://wa.me/6281234567890')
  assert.equal(L.whatsapp.build('+62 812 3456 7890'),'https://wa.me/6281234567890')
  assert.equal(L.email.build('teman@contoh.id'),'mailto:teman@contoh.id')
  assert.equal(L.peta.build('Alun-alun Bandung'),'geo:0,0?q=Alun-alun%20Bandung')
  assert.equal(L.web.build('https://kompas.com/berita?id=3'),'https://kompas.com/berita?id=3')
  for(const bad of ['12','08123; reboot','abc'])assert.ok(!L.telepon.build(bad),bad)
  for(const bad of ['http://plain.com','https://x.com/a b',"https://x.com/'$(id)'",'javascript:alert(1)'])assert.ok(!L.web.build(bad),bad)
  assert.ok(!L.email.build('a@b'));assert.ok(!system.shellSafe("tel:1'; rm -rf /"))
  assert.ok(Object.values(L).every(l=>!/CALL"|CALL$/.test(l.action)),'the dialer is opened, never a direct call')
})

test('the tools and the rules name the new functions',()=>{
  const ids=computer.tools.map(t=>t.id)
  assert.ok(ids.includes('komputer.pengaturan')&&ids.includes('komputer.pintasan'))
  const page=computer.tools.find(t=>t.id==='komputer.pengaturan')
  assert.deepEqual(page.schema.properties.halaman.enum,Object.keys(system.windowsSettings))
  const pids=phone.tools.map(t=>t.id)
  assert.ok(pids.includes('hp.pengaturan')&&pids.includes('hp.tautan'))
  assert.ok(phone.tools.find(t=>t.id==='hp.tombol').schema.properties.nama.enum.includes('volume_naik'))
  assert.match(system.windowsGuide,/komputer_pengaturan/);assert.match(system.androidGuide,/hp_pengaturan/)
  assert.match(system.iphone,/iPhone/)
})

// The computer agent with a fake window channel.
const item=(key,kind,label,more={})=>({key,kind,label,value:'',state:'',ask:false,...more})
function desk({apps=['Notepad'],ask=()=>true,keysReply={sent:true}}={}){
  const steps=[],cards=[],opened=[],state={apps:[...apps]}
  const link=query=>({close(){},inspect:async()=>{
    if(query.action==='apps')return {items:state.apps.map(label=>({label})),apps:state.apps}
    if(query.action==='look')return {handle:'1',title:query.app,host:'',text:query.app,items:[item('a','kolom','Isi'),item('b','tombol','Simpan')]}
    steps.push(query)
    return query.action==='keys'?keysReply:{sent:true,changed:true}
  }})
  const ctx={signal:AbortSignal.timeout(30000),valid:()=>true,activity(){},emit(){},open:async()=>true,where:'Di laptop.',task:'',link,
    openUri:async uri=>{opened.push(uri);state.apps.push('Pengaturan')},ask:async c=>{cards.push(c);return ask(c)}}
  return {hands:computer.createHands(ctx),steps,cards,opened}
}

test('a Windows Settings page opens by name and is read at once',async()=>{
  const d=desk()
  const out=await d.hands.perform('komputer.pengaturan',{halaman:'bluetooth'})
  assert.deepEqual(d.opened,['ms-settings:bluetooth'])
  assert.match(out,/Bluetooth & perangkat terbuka/);assert.match(out,/Simpan/)
  await assert.rejects(d.hands.perform('komputer.pengaturan',{halaman:'regedit'}),/tidak ada di daftar/)
})

test('an app shortcut goes to the task window, a system one to Windows, a risky one asks',async()=>{
  const d=desk()
  await assert.rejects(d.hands.perform('komputer.pintasan',{nama:'simpan'}),/Lihat dulu/)
  await d.hands.perform('komputer.lihat',{app:'Notepad'})
  assert.match(await d.hands.perform('komputer.pintasan',{nama:'simpan'}),/Simpan \(ctrl\+s\) ditekan di Notepad/)
  assert.deepEqual(d.steps.at(-1),{app:'Notepad',action:'keys',op:'app',text:'ctrl+s'})
  assert.match(await d.hands.perform('komputer.pintasan',{nama:'tampilkan_desktop'}),/win\+d/)
  assert.equal(d.steps.at(-1).op,'sistem')
  assert.ok(!d.cards.some(c=>/Tekan/.test(c.title)),'everyday shortcuts do not ask')
  const no=desk({ask:()=>false})
  await no.hands.perform('komputer.lihat',{app:'Notepad'})
  const refused=await no.hands.perform('komputer.pintasan',{nama:'kunci_layar'}).catch(e=>e.message)
  assert.match(refused,/menolak|Dibatalkan/);assert.ok(no.cards.some(c=>/Kunci layar/.test(c.title)))
  assert.ok(!no.steps.some(s=>s.action==='keys'))
  await assert.rejects(d.hands.perform('komputer.pintasan',{nama:'alt_f4'}),/tidak ada di daftar/)
  const stuck=desk({keysReply:{error:'foreground'}})
  await stuck.hands.perform('komputer.lihat',{app:'Notepad'})
  await assert.rejects(stuck.hands.perform('komputer.pintasan',{nama:'salin'}),/tidak bisa dibawa ke depan/)
})

// The phone agent with a fake adb.
const screen='<?xml version=\'1.0\' encoding=\'UTF-8\' standalone=\'yes\' ?><hierarchy rotation="0"><node index="0" text="Wi-Fi" resource-id="" class="android.widget.Switch" package="com.android.settings" content-desc="" checkable="true" checked="false" clickable="true" enabled="true" focusable="true" focused="false" scrollable="false" long-clickable="false" password="false" selected="false" bounds="[0,300][1080,450]" /></hierarchy>'
function hp(){
  const sent=[]
  const adb={geometry:async()=>({w:720,h:1600}),devices:async()=>[{serial:'emulator-5554',state:'device'}],state:async()=>({pkg:'com.android.settings',awake:true,locked:false}),layout:async()=>screen,
    packages:async()=>['com.android.settings'],wake:async()=>{},launch:async()=>{},intent:async()=>{},tap:async()=>{},hold:async()=>{},swipe:async()=>{},type:async()=>{},clear:async()=>{},
    key:async(s,k)=>sent.push(['key',k]),shell:async(s,c)=>{sent.push(['shell',c]);return ''}}
  const ctx={adb,serial:'emulator-5554',name:'HP virtual',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,task:'',emit(){},ask:async()=>true}
  return {hands:phone.createHands(ctx),sent}
}

test('Android settings, keys and links run fixed commands only',async()=>{
  const p=hp()
  // No look is needed first: the page is opened whatever is on the screen.
  assert.match(await p.hands.perform('hp.pengaturan',{halaman:'wifi'}),/Pengaturan · Wi-Fi dibuka[^]*Wi-Fi/)
  assert.ok(p.sent.some(s=>s[1]==='am start -a android.settings.WIFI_SETTINGS'))
  await p.hands.perform('hp.tombol',{nama:'volume_naik'})
  assert.ok(p.sent.some(s=>s[1]==='input keyevent KEYCODE_VOLUME_UP'))
  await p.hands.perform('hp.tombol',{nama:'notifikasi'})
  assert.ok(p.sent.some(s=>s[1]==='cmd statusbar expand-notifications'))
  await p.hands.perform('hp.tombol',{nama:'kembali'})
  assert.deepEqual(p.sent.filter(s=>s[0]==='key'),[['key','kembali']])
  await p.hands.perform('hp.tautan',{jenis:'telepon',isi:'0812 3456 7890'})
  assert.ok(p.sent.some(s=>s[1]==="am start -a android.intent.action.DIAL -d 'tel:081234567890'"))
  await p.hands.perform('hp.tautan',{jenis:'whatsapp',isi:'081234567890'})
  assert.ok(p.sent.some(s=>s[1]==="am start -a android.intent.action.VIEW -d 'https://wa.me/6281234567890'"))
  await assert.rejects(p.hands.perform('hp.tautan',{jenis:'web',isi:"https://a.com/'; reboot"}),/tidak valid/)
  await assert.rejects(p.hands.perform('hp.pengaturan',{halaman:'hapus_semua'}),/tidak ada di daftar/)
  assert.ok(!p.sent.some(s=>/reboot/.test(s[1])))
})

const virtual=require('../electron/virtual-devices.cjs')
test('practice devices: what is missing is named, names and folders are checked',async()=>{
  const has=set=>f=>set.some(x=>f===x)
  assert.equal(virtual.findSdk({LOCALAPPDATA:'L'},has([])).root,'')
  const sdk=virtual.findSdk({ANDROID_HOME:'S',LOCALAPPDATA:'L'},has(['S','S\\emulator\\emulator.exe','S\\platform-tools\\adb.exe'].map(x=>x.replace(/\\/g,require('node:path').sep))))
  assert.equal(sdk.root,'S');assert.ok(sdk.emulator&&sdk.adb)
  assert.match((await virtual.androidStatus({sdk:{root:''}})).reason,/Android Studio/)
  assert.match((await virtual.androidStatus({sdk:{root:'S',emulator:''}})).reason,/Android Emulator/)
  const none=await virtual.androidStatus({sdk:{root:'S',emulator:'e'},exec:async(f,a)=>({ok:true,out:a[0]==='-list-avds'?'':'WHPX is installed and usable.'})})
  assert.match(none.reason,/Device Manager/)
  const slow=await virtual.androidStatus({sdk:{root:'S',emulator:'e'},exec:async(f,a)=>({ok:true,out:a[0]==='-list-avds'?'Pixel_7\n':'WHPX is not usable'})})
  assert.deepEqual(slow.avds,['Pixel_7']);assert.match(slow.reason,/lambat/)
  assert.equal(virtual.avdName('Pixel 7; calc'),'');assert.equal(virtual.avdName('Pixel_7_Pro'),'Pixel_7_Pro')
  await assert.rejects(virtual.startAndroid('a b'),/tidak valid/)
  await assert.rejects(virtual.stopAndroid('192.168.1.5:5555'),/Hanya HP virtual/)
  const cfg=virtual.sandboxConfig({share:'C:\\a&b'})
  assert.match(cfg,/<Networking>Disable/);assert.match(cfg,/<ReadOnly>true/);assert.match(cfg,/a&amp;b/)
  assert.ok(!/MappedFolder/.test(virtual.sandboxConfig()))
  assert.match(virtual.sandboxStatus({env:{SystemRoot:'W'},has:()=>false,edition:'Windows 11 Home'}).reason,/Home/)
  assert.ok(virtual.sandboxStatus({env:{SystemRoot:'W'},has:()=>true}).ready)
})

test('a tool name the model translated (computer_ for komputer_) is taken as the real tool once',async()=>{
  const lane=require('../electron/tool-lane.cjs')
  const sse=rows=>({ok:true,status:200,headers:new Headers(),body:(async function*(){for(const row of rows)yield Buffer.from('data: '+JSON.stringify(row)+'\n\n')})()})
  const refused={error:{code:'tool_use_failed',message:"Tool call validation failed: attempted to call tool 'computer_pengaturan' which was not in request.tools",failed_generation:JSON.stringify({name:'computer_pengaturan',arguments:{halaman:'bluetooth'}})}}
  let calls=0
  const request=async()=>++calls===1?sse([refused]):sse([{choices:[{delta:{content:'Halaman Bluetooth terbuka.'},finish_reason:'stop'}]}])
  const used=[]
  const result=await lane.run({provider:'groq',key:'fixture',model:'fixture',asked:'nyalain bluetooth laptop',prompt:'p',agent:true,offered:computer.tools,signal:AbortSignal.timeout(5000),request,use:async(id,args)=>{used.push([id,args]);return 'Bluetooth & perangkat terbuka.'}})
  assert.deepEqual(used,[['komputer.pengaturan',{halaman:'bluetooth'}]])
  assert.match(result.text,/Bluetooth/)
  // Two tools that end the same way are never guessed between: the model is told the real names instead.
  let asked
  const twice=async(url,init)=>{asked=JSON.parse(init.body).messages.at(-1).content;return ++calls%2?sse([{error:{...refused.error,message:"attempted to call tool 'device_lihat' which was not in request.tools",failed_generation:'{"name":"device_lihat","arguments":{}}'}}]):sse([{choices:[{delta:{content:'ok'},finish_reason:'stop'}]}])}
  calls=0
  await lane.run({provider:'groq',key:'fixture',model:'fixture',asked:'lihat',prompt:'p',agent:true,offered:[...computer.tools,...phone.tools],signal:AbortSignal.timeout(5000),request:twice,use:async()=>assert.fail('no tool runs')})
  assert.match(asked,/Tool device_lihat tidak ada/)
})

test('the local brain uses the light model when free memory is short, and says what to do when even that is short',async t=>{
  const fsp=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),{EventEmitter}=require('node:events')
  const {createLocalBrain}=require('../electron/local-brain.cjs')
  const root=await fsp.mkdtemp(path.join(os.tmpdir(),'brain42-'))
  t.after(()=>fsp.rm(root,{recursive:true,force:true}))
  await fsp.mkdir(path.join(root,'local-brain','e'),{recursive:true})
  await fsp.writeFile(path.join(root,'local-brain','e','llama-server.exe'),'x')
  await fsp.writeFile(path.join(root,'local-brain','big.gguf'),Buffer.alloc(1000))
  let room=2000
  const started=[]
  const launch=(_exe,args)=>{const child=new EventEmitter();child.kill=()=>{child.emit('exit')};started.push(args[args.indexOf('--model')+1]);return child}
  const engine={name:'e',file:'e.zip',size:0,sha256:'',url:'https://github.com/e.zip'}
  const made=createLocalBrain({root,launch,idle:5,free:()=>room,request:async()=>new Response(''),engine,
    model:{name:'Besar',file:'big.gguf',size:1000,sha256:'',url:'https://huggingface.co/b'},light:{name:'Ringan',file:'small.gguf',size:300,sha256:'',url:'https://huggingface.co/s'}})
  t.after(()=>made.stop())
  assert.equal(made.state().light.ready,false);assert.equal(made.state().full,true)
  await made.use(async()=>{});assert.match(started.at(-1),/big\.gguf$/)
  made.stop();room=900
  await assert.rejects(made.use(async()=>{}),/Unduh versi ringan/)
  await fsp.writeFile(path.join(root,'local-brain','small.gguf'),Buffer.alloc(300))
  await made.use(async()=>{});assert.match(started.at(-1),/small\.gguf$/);assert.equal(made.which(),'Ringan')
  // An older process that ends late must not make the app forget the one that is running now.
  made.stop()
  const children=[]
  const slow=createLocalBrain({root,idle:60000,free:()=>5000,request:async()=>new Response(''),engine,launch:()=>{const child=new EventEmitter();child.kill=()=>{};children.push(child);return child},
    model:{name:'Besar',file:'big.gguf',size:1000,sha256:'',url:'https://huggingface.co/b'}})
  await slow.use(async()=>{});slow.stop();await slow.use(async()=>{})
  children[0].emit('exit')
  assert.equal(slow.running(),true);slow.stop()
  // A nearly full disk stops the download before anything is fetched.
  let fetched=0
  const full=createLocalBrain({root:path.join(root,'penuh'),engine,space:async()=>({bavail:1,bsize:1024}),request:async()=>{fetched++;return new Response('')}})
  assert.match((await full.download()).error,/Ruang disk kurang/);assert.equal(fetched,0)
  made.stop();room=100
  await assert.rejects(made.use(async()=>{}),/bahkan versi ringan/)
  // With only the light model downloaded, it is ready on its own.
  await fsp.rm(path.join(root,'local-brain','big.gguf'))
  assert.equal(made.state().state,'ready');assert.equal(made.state().name,'Ringan')
})
