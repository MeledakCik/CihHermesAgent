// Phone use: which sentences it takes, how the screen is read, and the rules around each step. No real phone or model.
const test=require('node:test'),assert=require('node:assert/strict')
const agent=require('../electron/phone-agent.cjs'),adbTools=require('../electron/adb.cjs')

const node=(a)=>'<node index="0" text="'+(a.text||'')+'" resource-id="'+(a.id||'')+'" class="'+(a.cls||'android.widget.TextView')+'" package="'+(a.pkg||'com.whatsapp')+'" content-desc="'+(a.desc||'')+'" checkable="'+!!a.checkable+'" checked="'+!!a.checked+'" clickable="'+!!a.click+'" enabled="'+(a.enabled!==false)+'" focusable="false" focused="false" scrollable="'+!!a.scroll+'" long-clickable="false" password="'+!!a.password+'" selected="false" bounds="'+a.bounds+'" />'
const screen=(nodes)=>'<?xml version=\'1.0\' encoding=\'UTF-8\' standalone=\'yes\' ?><hierarchy rotation="0">'+nodes.map(node).join('')+'</hierarchy>'
const chats=screen([
  {cls:'androidx.recyclerview.widget.RecyclerView',scroll:true,bounds:'[0,300][1080,2200]'},
  {cls:'android.widget.LinearLayout',click:true,id:'com.whatsapp:id/contact_row_container',bounds:'[0,300][1080,450]'},
  {text:'Ibu',bounds:'[200,320][600,380]'},{text:'Jangan lupa makan ya',bounds:'[200,390][900,440]'},
  {cls:'android.widget.EditText',click:true,id:'com.whatsapp:id/search_input',text:'',desc:'Cari',bounds:'[0,150][1080,280]'},
  {cls:'android.widget.ImageButton',click:true,desc:'Kirim',bounds:'[950,2250][1070,2350]'},
  {cls:'android.widget.Button',click:true,text:'Reset ke setelan pabrik',bounds:'[0,2400][1080,2480]'},
  {cls:'android.widget.EditText',click:true,text:'',password:true,desc:'Kata sandi',bounds:'[0,2500][1080,2580]'},
])
function fakeAdb({xml=chats,pkg='com.whatsapp',locked=false,list=[{serial:'R5CT1',state:'device',model:'Galaxy A54'}]}={}){
  const sent=[]
  return {sent,adb:{
    devices:async()=>list,state:async()=>({pkg,awake:true,locked}),layout:async()=>typeof xml==='function'?xml():xml,
    packages:async()=>['com.whatsapp','com.sec.android.app.popupcalculator','com.bca'],wake:async()=>{},
    launch:async(s,p)=>sent.push(['launch',p]),intent:async(s,a)=>sent.push(['intent',a]),tap:async(s,x,y)=>sent.push(['tap',x,y]),hold:async(s,x,y)=>sent.push(['hold',x,y]),
    swipe:async(s,a,b)=>sent.push(['swipe',a,b]),type:async(s,t)=>sent.push(['type',t]),key:async(s,k)=>sent.push(['key',k]),clear:async(s,n)=>sent.push(['clear',n]),
  }}
}
function setup(o={}){
  const {sent,adb}=fakeAdb(o),cards=[],rows=[]
  const ctx={adb,serial:'R5CT1',name:'Galaxy A54',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,task:o.task||'',emit:r=>rows.splice(0,rows.length,...r),ask:async c=>{cards.push(c);return (o.ask||(()=>true))(c)}}
  return {hands:agent.createHands(ctx),sent,cards,rows,adb}
}
const num=(view,label)=>Number(new RegExp('\\[(\\d+)\\][^\\n]*'+label).exec(view)?.[1])

test('sentences for phone use',()=>{
  for(const t of ['pakai hp: buka whatsapp dan cari chat ibu','phone use: nyalakan wifi','buka youtube di hp','tolong kirim pesan ke ibu lewat hp ku'])assert.ok(agent.goal(t),t)
  for(const t of ['cara reset hp','apa itu hp android','buka chrome','hp ku lemot kenapa ya'])assert.equal(agent.goal(t),null,t)
})
test('the screen is read into numbered elements, rows get their inner text',()=>{
  const view=agent.parseScreen(chats)
  assert.equal(view.pkg,'com.whatsapp')
  const row=view.items.find(i=>/Ibu/.test(i.label))
  assert.ok(row);assert.equal(row.kind,'item');assert.deepEqual(row.at,{x:540,y:375})
  assert.equal(view.items.find(i=>i.label==='Kirim').ask,true)
  assert.equal(view.items.find(i=>/pabrik/.test(i.label)).state,'dilarang')
  assert.equal(view.items.find(i=>i.secret).kind,'kolom')
})
test('one yes for the phone, and no means nothing is touched',async()=>{
  const a=setup({ask:()=>false})
  assert.match(await a.hands.perform('hp.lihat',{}),/^Dibatalkan/)
  assert.equal(a.sent.length,0)
  const b=setup()
  const view=await b.hands.perform('hp.lihat',{app:'whatsapp'})
  assert.deepEqual(b.sent[0],['launch','com.whatsapp'])
  await b.hands.perform('hp.klik',{nomor:num(view,'Ibu')})
  assert.equal(b.cards.length,1);assert.deepEqual(b.sent.at(-1),['tap',540,375])
})
test('send asks, factory reset is forbidden, passwords are never typed',async()=>{
  const a=setup({ask:c=>!/Ketuk/.test(c.title)})
  const view=await a.hands.perform('hp.lihat',{})
  assert.match(await a.hands.perform('hp.klik',{nomor:num(view,'Kirim')}),/menolak/)
  await assert.rejects(a.hands.perform('hp.klik',{nomor:num(view,'pabrik')}),/pengguna sendiri/)
  await assert.rejects(a.hands.perform('hp.ketik',{nomor:num(view,'Kata sandi'),teks:'rahasia123'}),/rahasia/)
  assert.equal(a.sent.filter(s=>s[0]==='tap').length,0)
})
test('typing taps the field first; Enter outside a search box asks',async()=>{
  const a=setup({ask:c=>!/Enter/.test(c.title)})
  const view=await a.hands.perform('hp.lihat',{})
  assert.match(await a.hands.perform('hp.ketik',{nomor:num(view,'Cari'),teks:'ibu',enter:true}),/Teks masuk/)
  assert.deepEqual(a.sent.map(s=>s[0]),['tap','type','key'])
})
test('banking apps and a locked phone stay with the person',async()=>{
  const a=setup()
  await a.hands.perform('hp.lihat',{})
  await assert.rejects(a.hands.perform('hp.lihat',{app:'bca'}),/tidak boleh/)
  const b=setup({pkg:'com.bca',xml:screen([{pkg:'com.bca',cls:'android.widget.Button',click:true,text:'Transfer',bounds:'[0,0][100,100]'}])})
  await assert.rejects(b.hands.perform('hp.lihat',{}),/tidak boleh dikendalikan/)
  assert.deepEqual(b.sent.at(-1),['key','beranda'])
  const c=setup({locked:true})
  await assert.rejects(c.hands.perform('hp.lihat',{}),/terkunci/)
  assert.ok(agent.isBlocked('id.co.bri.brimo'));assert.ok(!agent.isBlocked('com.whatsapp'))
})
test('apps by brand: calculator and settings',async()=>{
  const a=setup()
  await a.hands.perform('hp.lihat',{app:'kalkulator'})
  await a.hands.perform('hp.lihat',{app:'pengaturan'})
  assert.deepEqual(a.sent.slice(0,2),[['launch','com.sec.android.app.popupcalculator'],['intent','android.settings.SETTINGS']])
  await assert.rejects(a.hands.perform('hp.lihat',{app:'aplikasi yang tidak ada'}),/tidak ketemu/)
})
test('after a step only the change is sent',async()=>{
  let n=0
  const second=screen([{cls:'android.widget.LinearLayout',click:true,id:'x',bounds:'[0,300][1080,450]'},{text:'Ibu',bounds:'[200,320][600,380]'},{text:'online',bounds:'[200,460][600,500]'}])
  const a=setup({xml:()=>n++<1?chats:second})
  const view=await a.hands.perform('hp.lihat',{})
  const out=await a.hands.perform('hp.tombol',{nama:'kembali'})
  assert.match(out,/Tulisan baru: online/);assert.ok(!/Aplikasi:/.test(out))
  assert.ok(view.includes('Aplikasi: whatsapp'))
})
test('which phone: unauthorized and none give clear help',async()=>{
  await assert.rejects(agent.choose(fakeAdb({list:[{serial:'a',state:'unauthorized'}]}).adb,'',undefined),/Izinkan/)
  await assert.rejects(agent.choose(fakeAdb({list:[]}).adb,'',undefined),/Wireless debugging/)
  assert.equal((await agent.choose(fakeAdb().adb,'',undefined)).serial,'R5CT1')
})
test('a model drives the whole task through the tools',async()=>{
  const {adb,sent}=fakeAdb(),cards=[]
  const lane=async({use:runTool,prompt,offered})=>{
    assert.ok(offered.some(t=>t.id==='hp.klik'));assert.match(prompt,/Layar HP sekarang/)
    const n=num(prompt,'Ibu')
    await runTool('hp.klik',{nomor:n})
    return {text:'Chat Ibu sudah kubuka.'}
  }
  const result=await agent.run({task:'buka chat ibu di whatsapp di hp',models:[{provider:'groq',label:'Groq'}],lane,ctx:{adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async c=>{cards.push(c);return true}}})
  assert.equal(result.text,'Chat Ibu sudah kubuka.')
  assert.deepEqual(sent[0],['launch','com.whatsapp']);assert.equal(sent.at(-1)[0],'tap');assert.match(cards[0].title,/Galaxy A54/)
})
test('adb helpers',()=>{
  assert.deepEqual(adbTools.parseDevices('List of devices attached\nR5CT1 device product:a54 model:SM_A546E device:a54 transport_id:1\n192.168.1.5:41235 unauthorized\n'),[{serial:'R5CT1',state:'device',model:'SM A546E',wireless:false},{serial:'192.168.1.5:41235',state:'unauthorized',model:'192.168.1.5:41235',wireless:true}])
  assert.deepEqual(adbTools.typable('halo ibu, 50% siap'),['halo%sibu,%s50%','%ssiap'])
  assert.deepEqual(adbTools.typable('%s'),['%','s'])
  assert.equal(adbTools.typable('héllo'),null)
  assert.equal(adbTools.locate('',f=>f.replace(/\\/g,'/').endsWith('platform-tools/'+(process.platform==='win32'?'adb.exe':'adb'))&&f.includes('Sdk')||false)!=='',true)
})
test('adb commands sent to the phone',async()=>{
  const calls=[]
  const adb=adbTools.createAdb({file:'adb',run:async(args)=>{calls.push(args);if(args.includes('pair'))return 'Successfully paired to 192.168.1.5:37000';return 'connected'}})
  await adb.pair('192.168.1.5:37000','123456')
  await assert.rejects(adb.pair('hp saya','123456'),/192\.168/)
  await adb.type('R5','halo dunia')
  await adb.tap('R5',10.4,20.6)
  assert.deepEqual(calls.at(-2),['-s','R5','shell',"input text 'halo%sdunia'"])
  assert.deepEqual(calls.at(-1),['-s','R5','shell','input tap 10 21'])
})

test('a step never lands on a screen that has changed',async()=>{
  // "Ibu" was on screen when the model chose it. By the time of the tap another app is in front.
  let changed=false
  const other=screen([{pkg:'com.instagram.android',cls:'android.widget.Button',click:true,text:'Hapus foto',bounds:'[0,300][1080,450]'}])
  const a=setup({xml:()=>changed?other:chats})
  const view=await a.hands.perform('hp.lihat',{})
  changed=true
  await assert.rejects(a.hands.perform('hp.klik',{nomor:num(view,'Ibu')}),/sudah berubah/)
  assert.equal(a.sent.length,0)
  // The same while the person was reading the card.
  changed=false
  const b=setup({xml:()=>changed?other:chats,ask:c=>{if(/Ketuk/.test(c.title))changed=true;return true}})
  const again=await b.hands.perform('hp.lihat',{})
  await assert.rejects(b.hands.perform('hp.klik',{nomor:num(again,'Kirim')}),/sudah berubah/)
  assert.equal(b.sent.length,0)
})
test('another online provider asks again, the laptop model does not',async()=>{
  const {adb}=fakeAdb(),cards=[]
  const ctx={adb,serial:'R5CT1',name:'HP',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,task:'',where:'Isi layar dikirim ke Groq.',ask:async c=>{cards.push(c.info);return true}}
  const hands=agent.createHands(ctx)
  await hands.perform('hp.lihat',{});await hands.perform('hp.lihat',{});assert.equal(cards.length,1)
  ctx.where='Isi layar dikirim ke Gemini.';await hands.perform('hp.lihat',{});assert.equal(cards.length,2);assert.match(cards[1],/Gemini/)
  ctx.where='Isi layar tetap di laptop ini.';ctx.small=true;await hands.perform('hp.lihat',{});assert.equal(cards.length,2)
})
test('banks, wallets and password apps under their real package names',async()=>{
  for(const p of ['com.bca','com.bca.mybca.omni.android','com.bcadigital.blu','id.bmri.livin','id.co.bri.brimo','src.com.bni','id.bni.wondr','id.co.cimbniaga.mobile.android','com.ocbcnisp.onemobileapp','com.jago.digitalBanking','com.btpn.dc','com.gojek.gopay','com.shopeepay.id','id.dana','ovo.id','com.telkom.mwallet','com.onepassword.android','com.x8bit.bitwarden','com.samsung.android.spay','com.google.android.apps.walletnfcrel','com.google.android.apps.authenticator2'])assert.ok(agent.isBlocked(p),p)
  for(const [,p] of Object.entries(agent.appNames))assert.ok(!agent.isBlocked(p),p)
  for(const p of ['com.sec.android.app.popupcalculator','com.android.settings','com.google.android.deskclock','com.bluetooth.share','com.sec.android.gallery3d'])assert.ok(!agent.isBlocked(p),p)
  // The bank is in front even when the first thing in the layout belongs to the system.
  const a=setup({pkg:'com.bca',xml:screen([{pkg:'com.android.systemui',cls:'android.widget.Button',click:true,text:'Baterai',bounds:'[0,0][100,100]'}])})
  await assert.rejects(a.hands.perform('hp.lihat',{}),/tidak boleh dikendalikan/)
})
test('a send button known only by its id, and one without a name, are asked',()=>{
  const view=agent.parseScreen(screen([{cls:'android.widget.ImageButton',click:true,id:'com.whatsapp:id/send',desc:'Enviar',bounds:'[0,0][100,100]'},{cls:'android.widget.ImageButton',click:true,bounds:'[200,0][300,100]'}]))
  assert.deepEqual(view.items.map(i=>i.ask),[true,true])
  const dialog=agent.parseScreen(screen([{cls:'android.widget.Button',click:true,text:'OK',bounds:'[0,0][100,100]'},{cls:'android.widget.Button',click:true,text:'Jangan lupa makan ya',bounds:'[200,0][300,100]'}]))
  assert.deepEqual(dialog.items.map(i=>i.ask),[true,false])
})

// From the real-phone run on a TECNO SPARK 20C (HiOS 13), 2026-12-17. Fixtures hold no personal text.
const fs=require('node:fs'),path=require('node:path')
const tecnoCalculator=fs.readFileSync(path.join(__dirname,'phone-training','fixtures','tecno-calculator.xml'),'utf8')
const pngOf=(w,h)=>{const b=Buffer.alloc(40);b.write('\x89PNG\r\n\x1a\n',0,'latin1');b.writeUInt32BE(13,8);b.write('IHDR',12);b.writeUInt32BE(w,16);b.writeUInt32BE(h,20);return b}
function realAdb({xml=chats,pkg='com.whatsapp',touches='0',shellLog=[],layoutFails=0}={}){
  const {sent,adb}=fakeAdb({xml,pkg})
  let fails=layoutFails
  return {sent,shellLog,adb:{...adb,
    layout:async()=>{if(fails-->0)throw Error('ERROR: could not get idle state.');return typeof xml==='function'?xml():xml},
    shell:async(s,cmd)=>{shellLog.push(cmd);if(/get system show_touches/.test(cmd))return touches+'\n';return ''},
    screenshot:async()=>pngOf(720,1612),
    packages:async()=>['com.transsion.calculator','com.transsion.deskclock','com.transsion.notebook','com.android.chrome','com.duosecurity.duomobile']}}
}

test('real TECNO calculator: two “Hapus” keys are told apart and calculator keys do not ask',()=>{
  const view=agent.parseScreen(tecnoCalculator)
  const clear=view.items.filter(i=>/^Hapus/.test(i.label)).map(i=>i.label)
  assert.deepEqual(clear,['Hapus (clr)','Hapus (del)'])
  assert.equal(view.items.filter(i=>i.ask).length,0)
  for(const key of ['1','2','tambah','sama dengan'])assert.ok(view.items.some(i=>i.label===key),key)
})
test('a field that shows its hint as text counts as empty (Chrome and YouTube search on Android 13)',async()=>{
  const chrome=screen([{pkg:'com.android.chrome',cls:'android.widget.EditText',click:true,id:'com.android.chrome:id/search_box_text',text:'Telusuri Google atau ketik URL',bounds:'[104,282][542,386]'}])
  assert.equal(agent.parseScreen(chrome).items[0].value,'')
  const youtube=screen([{pkg:'com.google.android.youtube',cls:'android.widget.EditText',click:true,id:'com.google.android.youtube:id/search_edit_text',text:'Telusuri YouTube',bounds:'[80,90][600,150]'}])
  const a=setup({pkg:'com.google.android.youtube',xml:youtube})
  const view=await a.hands.perform('hp.lihat',{})
  assert.match(await a.hands.perform('hp.ketik',{nomor:num(view,'search edit text'),teks:'lofi hip hop'}),/Teks masuk/)
  assert.deepEqual(a.sent.map(s=>s[0]),['tap','type'])
  // A real value stays a value.
  assert.equal(agent.parseScreen(screen([{cls:'android.widget.EditText',click:true,text:'cuaca bandung',bounds:'[0,0][100,100]'}])).items[0].value,'cuaca bandung')
})
test('apps installed on the real phone: authenticator and loan apps are closed, brand apps are found',async()=>{
  for(const p of ['com.duosecurity.duomobile','com.stanfordtek.pinjamduit','com.adakami.dana.kredit.pinjaman','id.co.bankbkemobile.digitalbank'])assert.ok(agent.isBlocked(p),p)
  for(const p of ['com.transsion.calculator','com.transsion.deskclock','com.transsion.notebook','com.transsion.hilauncher','com.google.android.apps.nbu.files'])assert.ok(!agent.isBlocked(p),p)
  const {sent,adb}=realAdb()
  const hands=agent.createHands({adb,serial:'X',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true})
  for(const app of ['jam','catatan','kalkulator'])await hands.perform('hp.lihat',{app})
  assert.deepEqual(sent.filter(s=>s[0]==='launch').map(s=>s[1]),['com.transsion.deskclock','com.transsion.notebook','com.transsion.calculator'])
})
test('a scroll that does not move says the list has ended',async()=>{
  const a=setup()
  await a.hands.perform('hp.lihat',{})
  assert.match(await a.hands.perform('hp.gulir',{arah:'bawah'}),/ujung/)
})
test('a row that scrolled away is not tapped where it used to be',async()=>{
  let scrolled=false
  const list=y=>screen([{cls:'android.widget.LinearLayout',click:true,text:'Sistem',bounds:'[29,'+y+'][691,'+(y+70)+']'},{cls:'android.widget.LinearLayout',click:true,text:'Privasi',bounds:'[29,'+(y-300)+'][691,'+(y-230)+']'}])
  const a=setup({pkg:'com.android.settings',xml:()=>scrolled?list(900):list(1404)})
  const view=await a.hands.perform('hp.lihat',{})
  scrolled=true
  await a.hands.perform('hp.gulir',{arah:'atas'})
  await assert.rejects(a.hands.perform('hp.klik',{nomor:num(view,'Sistem')}),/sudah berubah/)
  assert.equal(a.sent.filter(s=>s[0]==='tap').length,0)
})
test('a screen read that fails once is tried again',async()=>{
  const {adb}=realAdb({layoutFails:1})
  const hands=agent.createHands({adb,serial:'X',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true})
  assert.match(await hands.perform('hp.lihat',{}),/Aplikasi: whatsapp/)
})
test('adb waits for a phone that drops off USB, and reconnects an offline one',async()=>{
  const calls=[];let left=2
  const adb=adbTools.createAdb({file:'adb',pause:async()=>{},run:async args=>{calls.push(args.join(' '));if(args[0]==='-s'&&left-->0)throw Error(left?"adb.exe: device 'R5' not found":'adb.exe: device offline');return 'ok'}})
  assert.equal(await adb.shell('R5','echo'),'ok')
  assert.deepEqual(calls,['-s R5 shell echo','-s R5 shell echo','reconnect offline','-s R5 shell echo'])
  const stuck=adbTools.createAdb({file:'adb',pause:async()=>{},run:async args=>{if(args[0]==='-s')throw Error("device 'R5' not found");return ''}})
  await assert.rejects(stuck.tap('R5',1,1),/not found/)
  const other=adbTools.createAdb({file:'adb',pause:async()=>{},run:async()=>{throw Error('protocol fault')}})
  await assert.rejects(other.shell('R5','x'),/protocol fault/)
  if(process.platform==='win32'&&process.env['ProgramFiles(x86)'])assert.ok(adbTools.candidates('').some(f=>/Program Files \(x86\)\\Android\\android-sdk\\platform-tools/.test(f)))
})
test('live view: frames are throttled, the pointer comes before the tap, banks are never pictured',async()=>{
  const {sent,adb}=realAdb(),frames=[]
  const ctx={adb,serial:'X',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,frameEvery:60000,ask:async()=>true,frame:(png,meta)=>frames.push({png:!!png,...meta,sentBefore:sent.length})}
  const hands=agent.createHands(ctx)
  const view=await hands.perform('hp.lihat',{})
  await new Promise(r=>setTimeout(r,30))
  await hands.perform('hp.klik',{nomor:num(view,'Ibu')})
  await new Promise(r=>setTimeout(r,30))
  await hands.close()
  const pictures=frames.filter(f=>f.png),pointer=frames.find(f=>f.tap)
  assert.ok(pictures.length>=2&&pictures.length<=4,'pictures '+pictures.length)
  assert.deepEqual([pictures[0].w,pictures[0].h],[720,1612])
  assert.deepEqual(pointer.tap,{x:540,y:375});assert.equal(pointer.sentBefore,sent.findIndex(s=>s[0]==='tap'))
  // The ticker stops with the task.
  const count=frames.length;await new Promise(r=>setTimeout(r,300));assert.equal(frames.length,count)
  const bank=realAdb({pkg:'com.bca'}),shots=[]
  const h2=agent.createHands({adb:bank.adb,serial:'X',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true,frame:png=>png&&shots.push(png)})
  await assert.rejects(h2.perform('hp.lihat',{}),/tidak boleh/)
  await new Promise(r=>setTimeout(r,30));await h2.close()
  assert.equal(shots.length,0)
})
test('show taps is on during the task and the old value comes back on success, error and stop',async()=>{
  const lane=fail=>async({use:runTool})=>{await runTool('hp.lihat',{});if(fail==='error')throw Error('boom');if(fail==='stop'){stopper.abort();throw Error('stopped')}return {text:'ok'}}
  let stopper
  for(const fail of ['','error','stop']){
    const log=[],{adb}=realAdb({shellLog:log});stopper=new AbortController()
    const ctx={adb,signal:stopper.signal,valid:()=>true,settle:0,opening:0,ask:async()=>true}
    const run=agent.run({task:'buka whatsapp di hp',models:[{provider:'groq',label:'Groq'}],lane:lane(fail),ctx})
    if(fail)await assert.rejects(run);else await run
    assert.deepEqual(log,['settings get system show_touches','settings put system show_touches 1','settings put system show_touches 0'],fail||'success')
  }
  // Already on: left alone.
  const log=[],{adb}=realAdb({shellLog:log,touches:'1'})
  await agent.run({task:'buka whatsapp di hp',models:[{provider:'groq',label:'Groq'}],lane:async({use:runTool})=>{await runTool('hp.lihat',{});return {text:'ok'}},ctx:{adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true}})
  assert.deepEqual(log,['settings get system show_touches'])
  // A refused task never touches the setting.
  const none=[],r=realAdb({shellLog:none})
  await agent.run({task:'buka whatsapp di hp',models:[{provider:'groq',label:'Groq'}],lane:async()=>({text:''}),ctx:{adb:r.adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>false}})
  assert.deepEqual(none,[])
})
