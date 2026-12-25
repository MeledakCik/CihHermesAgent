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
  let typed,focus=false
  function layout(){
    let value=typeof xml==='function'?xml():xml
    if(focus)value=value.replace(/<node [^>]*class="android.widget.EditText"[^>]*>/,field=>{
      const node=field.replace('focused="false"','focused="true"')
      return typed===undefined?node:node.replace(/ text="[^"]*"/,' text="'+typed+'"')
    })
    return value
  }
  return {sent,adb:{
    geometry:async()=>({w:720,h:1600}),devices:async()=>list,state:async()=>({pkg,awake:true,locked}),layout:async()=>layout(),
    packages:async()=>['com.whatsapp','com.sec.android.app.popupcalculator','com.bca'],wake:async()=>{},
    launch:async(s,p)=>sent.push(['launch',p]),intent:async(s,a)=>sent.push(['intent',a]),tap:async(s,x,y)=>{focus=true;sent.push(['tap',x,y])},hold:async(s,x,y)=>sent.push(['hold',x,y]),
    swipe:async(s,a,b)=>sent.push(['swipe',a,b]),type:async(s,t)=>{typed=t;sent.push(['type',t])},key:async(s,k)=>sent.push(['key',k]),clear:async(s,n)=>sent.push(['clear',n]),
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
  let wentBack=false
  const second=screen([{cls:'android.widget.LinearLayout',click:true,id:'x',bounds:'[0,300][1080,450]'},{text:'Ibu',bounds:'[200,320][600,380]'},{text:'online',bounds:'[200,460][600,500]'}])
  const a=setup({xml:()=>wentBack?second:chats})
  a.adb.key=async(_,key)=>{wentBack=key==='kembali'}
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
  const calls=[],typed=[]
  const adb=adbTools.createAdb({file:'adb',run:async(args,opts)=>{calls.push(args);if(opts?.input)typed.push(opts.input);if(args.includes('pair'))return 'Successfully paired to 192.168.1.5:37000';return 'connected'}})
  await adb.pair('192.168.1.5:37000','123456')
  // The code goes in through the input, never on the command line.
  assert.deepEqual(calls,[['pair','192.168.1.5:37000']])
  assert.deepEqual(typed,['123456\n'])
  for(const wrong of ['hp saya','8.8.8.8:37000','192.168.1.999:37000','192.168.1.5:70000','127.0.0.1:5555'])await assert.rejects(adb.pair(wrong,'123456'),/192\.168/)
  assert.equal(calls.length,1)
  for(const fine of ['10.0.0.4:5555','172.20.10.2:41235','100.101.1.2:5555'])assert.equal(adbTools.address(fine),true,fine)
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
  await assert.rejects(stuck.tap('R5',1,1),error=>error.fatal&&/terputus.*coba lagi/.test(error.message)&&/not found/.test(error.detail))
  const denied=adbTools.createAdb({file:'adb',pause:async()=>{},run:async()=>{throw Error('error: device unauthorized.')}})
  await assert.rejects(denied.state('R5'),/ketuk Izinkan/)
  const stop=new AbortController(),waiting=adbTools.createAdb({file:'adb',run:async()=>{throw Error("device 'R5' not found")}}),began=Date.now()
  setTimeout(()=>stop.abort(),30)
  await assert.rejects(waiting.tap('R5',1,1,{signal:stop.signal}))
  assert.ok(Date.now()-began<1000)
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

// ---- Polish round 2 (stand-in phone: the real TECNO was charging). Fixtures: real Clock dump, made-up WhatsApp list.
const {createStandin}=require('./phone-training/standin-adb.cjs')
const tecnoClock=fs.readFileSync(path.join(__dirname,'phone-training','fixtures','tecno-clock-timer.xml'),'utf8')
const quick=(o={})=>{const adb=createStandin({speed:0,...o}),cards=[];return {adb,cards,ctx:{adb,serial:'10841153CT003571',name:'TECNO',signal:AbortSignal.timeout(20000),valid:()=>true,opening:0,task:o.task||'',where:'Isi layar dikirim ke Groq.',ask:async c=>{cards.push(c);return true}}}}

test('the person’s WhatsApp questions are read-only chat reads, not sends and not the laptop',()=>{
  for(const t of ['cek di hp ku siapa aja yang ngechat','cek di hp ku siapa aja yang ngechat di wa','coba ccek lagi di wa siapa aja yang nge chat dan berapa chat yang belum di bales','bukan ngirim pesan tapi lihat siapa saja yang ngirim pesan ke aku di wa cek aja namanya , chat nya apa','bukan ngirim pesan tapi lihat siapa saja yang ngirim pesan ke aku di wa cek aja namanya aja','berapa pesan wa yang belum dibaca','ada chat masuk di wa?','cek semua chat di whatsapp'])assert.ok(agent.goal(t)?.chats,t)
  assert.equal(agent.goal('bukan ngirim pesan tapi lihat siapa saja yang ngirim pesan ke aku di wa cek aja namanya , chat nya apa').chats.previews,true)
  assert.equal(agent.goal('cek di hp ku siapa aja yang ngechat').chats.previews,false)
  assert.equal(agent.goal('coba ccek lagi di wa siapa aja yang nge chat dan berapa chat yang belum di bales').chats.unread,true)
  assert.equal(agent.goal('cek semua chat di whatsapp').chats.all,true)
  for(const t of ['balas chat ibu di wa bilang oke','kirim pesan ke ibu lewat hp','tolong kirim wa ke budi lewat hp'])assert.ok(!agent.goal(t)?.chats,t)
  for(const t of ['siapa yang ngechat di whatsapp laptop','cek chat wa di komputer','apa itu whatsapp'])assert.equal(agent.goal(t),null,t)
})
test('WhatsApp chat list: names, unread badges, muted, own last message and archived',()=>{
  const {chats,archived}=agent.parseChats(fs.readFileSync(path.join(__dirname,'phone-training','fixtures','standin-whatsapp-chats.xml'),'utf8'))
  assert.deepEqual(chats.map(c=>c.name).slice(0,3),['Budi Santoso','Grup Kelas 12 IPA','Mama'])
  assert.deepEqual(chats.filter(c=>c.unread).map(c=>[c.name,c.unread]),[['Budi Santoso',3],['Grup Kelas 12 IPA',27],['Toko Sinar Jaya',1],['Andi Wijaya',2]])
  assert.equal(chats.find(c=>c.name==='Mama').mine,true);assert.equal(chats.find(c=>c.name==='Budi Santoso').mine,false)
  assert.equal(chats.find(c=>/Grup/.test(c.name)).muted,true)
  assert.equal(archived,4)
})
test('who messaged: WhatsApp opened by its package, one card, nothing tapped or typed, back on Home, no model',async()=>{
  const adb=createStandin({speed:0}),cards=[]
  const text=await agent.chats({adb,preferred:'',signal:AbortSignal.timeout(20000),ask:async c=>{cards.push(c);return true},want:{unread:true}})
  assert.match(text,/5 chat belum dibaca \(38 pesan\)/);assert.match(text,/Tante Lina/);assert.ok(!/Nanti sore/.test(text),'no previews unless asked')
  assert.equal(cards.length,1);assert.match(cards[0].info,/tetap di laptop/)
  assert.deepEqual(adb.sent.filter(s=>s[0]!=='swipe'),[['launch','com.whatsapp'],['key','beranda']])
  const again=createStandin({speed:0})
  assert.match(await agent.chats({adb:again,preferred:'',signal:AbortSignal.timeout(20000),ask:async()=>true,want:{previews:true}}),/“Nanti sore jadi ketemu\?”/)
  // An open chat is left with Back first. A no on the card touches nothing.
  const open=createStandin({speed:0});open.phone.app='com.whatsapp';open.phone.chat='Mama'
  const launched=await agent.chats({adb:open,preferred:'',signal:AbortSignal.timeout(20000),ask:async()=>true,want:{}})
  assert.match(launched,/Budi Santoso/)
  const no=createStandin({speed:0})
  assert.match(await agent.chats({adb:no,preferred:'',signal:AbortSignal.timeout(20000),ask:async()=>false,want:{}}),/tidak kubuka/)
  assert.deepEqual(no.sent,[['key','beranda']])
})
test('real TECNO Clock: bottom tabs cut off by HiOS come back as tabs with their labels and the selected one',()=>{
  const view=agent.parseScreen(tecnoClock,{lost:80})
  const tabs=view.items.filter(i=>i.kind==='tab')
  assert.deepEqual(tabs.map(t=>t.label),['Alarm','Jam dunia','Timer','Stopwatch'])
  assert.equal(tabs.find(t=>t.label==='Timer').state,'dipilih')
  // The tap lands inside the drawn bar (1468–1554 on the real phone), not on the 6 px strip.
  for(const t of tabs)assert.ok(t.at.y>1490&&t.at.y<1540,t.label+' '+t.at.y)
  assert.ok(!view.items.some(i=>/foot operation bar/.test(i.label)),'the bar around the tabs is not an item')
})
test('quick read: an unchanged screen is not dumped again before a tap; a changed one is, and a moved row is never tapped',async()=>{
  const {adb,ctx}=quick()
  const hands=agent.createHands(ctx)
  const view=await hands.perform('hp.lihat',{app:'jam'})
  assert.equal(adb.timings.dumps,1)
  const out=await hands.perform('hp.klik',{nomor:num(view,'tab Jam dunia')})
  assert.equal(hands.reused(),1,'the layout read with hp.lihat was reused for the tap');assert.equal(adb.timings.dumps,2)
  assert.deepEqual(adb.sent.at(-1),['tap',274,1512]);assert.match(out,/Jam dunia.*dipilih/)
  // The screen changes behind the model's back (another app comes up): a new dump, and nothing is tapped.
  adb.phone.app='com.transsion.calculator'
  await assert.rejects(hands.perform('hp.klik',{nomor:num(view,'tab Alarm')}),/sudah berubah/)
  assert.equal(adb.sent.filter(s=>s[0]==='tap').length,1)
})
test('a row that scrolled away is not tapped with the quick read either',async()=>{
  const {adb,ctx}=quick();adb.phone.app='com.whatsapp'
  const hands=agent.createHands(ctx)
  const view=await hands.perform('hp.lihat',{})
  await hands.perform('hp.gulir',{arah:'bawah'})
  await assert.rejects(hands.perform('hp.klik',{nomor:num(view,'Mama')}),/sudah berubah/)
  assert.equal(adb.sent.filter(s=>s[0]==='tap').length,0)
})
test('a bubble another app floats over the screen is a tappable item that always asks',async()=>{
  const {ctx,cards}=quick()
  const hands=agent.createHands(ctx)
  const view=await hands.perform('hp.lihat',{app:'jam'})
  assert.match(view,/\[\d+\] gelembung melayang dari com\.shopee\.foody\.driver\.id/)
  await hands.perform('hp.klik',{nomor:num(view,'gelembung')})
  assert.match(cards.at(-1).title,/Ketuk/)
  const w=adbTools.readWindows('mCurrentFocus=Window{1 u0 com.x/.A}\n  Window #2 Window{1 u0 com.x/.A}:\n    package=com.x\n    Frames: parent=[0,80][720,1554] frame=[0,80][720,1554]\n  Window #5 Window{9 u0 com.bca}:\n    package=com.bca\n    ty=APPLICATION_OVERLAY\n    frame=[0,0][50,50]\n    isVisible=true')
  assert.deepEqual(w.frame,[0,80,720,1554]);assert.equal(w.floating[0].pkg,'com.bca')
  assert.equal(agent.parseScreen(screen([]),{}).items.length,0)
})
test('the signed-in account becomes [akun] for an online model and stays for the laptop model',async()=>{
  const xml=screen([{pkg:'com.android.chrome',cls:'android.widget.ImageButton',click:true,id:'com.android.chrome:id/avatar_button',desc:'Login sebagai Rizka Amalia rizka.amalia@example.com Akun dan setelan.',bounds:'[600,90][700,170]'},{pkg:'com.android.chrome',text:'Halo, Rizka',bounds:'[0,300][600,360]'}])
  const online=setup({pkg:'com.android.chrome',xml});const local=setup({pkg:'com.android.chrome',xml})
  const said=await online.hands.perform('hp.lihat',{})
  assert.ok(!/Rizka|amalia@/i.test(said),said);assert.match(said,/Login sebagai \[akun\]/)
  const localHands=agent.createHands({...local.hands&&{},adb:local.adb,serial:'X',signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,small:true,ask:async()=>true})
  assert.match(await localHands.perform('hp.lihat',{}),/rizka\.amalia@example\.com/)
})
test('the laptop model is out of RAM: an online model takes over, with its own card',async()=>{
  const {adb}=fakeAdb(),cards=[],used=[]
  const lane=async({provider,use:runTool})=>{used.push(provider);await runTool('hp.lihat',{});return {text:'ok'}}
  const result=await agent.run({task:'buka whatsapp di hp',models:[{provider:'local',label:'Otak lokal',use:()=>{throw Error('RAM kosong kurang untuk otak lokal, perlu sekitar 4 GB.')}}],fallback:[{provider:'groq',label:'Groq'}],lane,
    ctx:{adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async c=>{cards.push(c.info);return true}}})
  assert.equal(result.model.provider,'groq');assert.deepEqual(used,['groq']);assert.ok(cards.some(c=>/Groq/.test(c)))
  await assert.rejects(agent.run({task:'buka whatsapp di hp',models:[{provider:'local',label:'Otak lokal',use:()=>{throw Error('RAM kosong kurang untuk otak lokal')}}],lane,ctx:{adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true}}),/RAM/)
})
test('“di wa” opens WhatsApp by its package instead of hunting for the icon',async()=>{
  const a=setup({task:'cek chat di wa'})
  await a.hands.start('buka chat budi di wa')
  assert.deepEqual(a.sent[0],['launch','com.whatsapp'])
  assert.match(agent.rules('x'),/hp_lihat dengan app/)
})
test('an app that leaves its bottom bar out of the layout: the lost rows are cut per tab and read by OCR once',async()=>{
  const {decodePng}=require('./phone-training/decode-png.cjs')
  const img=decodePng(fs.readFileSync(path.join(__dirname,'phone-training','fixtures','tecno-clock-timer.png')))
  const strip={w:img.w,h:80,y:1474,rgba:img.rgba.subarray(1474*img.w*4,1554*img.w*4)}
  const calls=[]
  // Stands in for Windows OCR: one line per stacked tab picture, plus an icon read as “O”.
  const ocr=async picture=>{calls.push(picture.length);return ['Alarm','Jam dunia','Timer','Stopwatch'].flatMap((text,n)=>[{text:'O',left:10,top:n*184+20,width:10,height:20},{text,left:10,top:n*184+110,width:60,height:24}])}
  const parts=await agent.readStrip(strip,ocr)
  assert.deepEqual(parts.map(p=>[p.text,p.x]),[['Alarm',100],['Jam dunia',273],['Timer',446],['Stopwatch',620]])
  assert.equal(calls.length,1);assert.equal(agent.png(1,1,Buffer.from([0,0,0,255])).subarray(1,4).toString(),'PNG')
})

test('a phone that drops off mid-task ends the task with one clear message, without asking the next model',async()=>{
  const adb=createStandin({speed:0}),tried=[];let out=false
  const run=adbTools.createAdb({file:'adb',pause:async()=>{},run:async()=>{throw Error("device 'X' not found")}})
  for(const name of ['snapshot','glance','tap','state','layout','shell','launch']){const real=adb[name];adb[name]=(...a)=>out?run[name](...a):real(...a)}
  await assert.rejects(agent.run({task:'buka whatsapp di hp',models:[{provider:'groq',label:'Groq'},{provider:'gemini',label:'Gemini'}],
    lane:async({provider,use:step})=>{tried.push(provider);out=true;await step('hp.lihat',{});return {text:'selesai'}},
    ctx:{adb,signal:AbortSignal.timeout(20000),valid:()=>true,settle:0,opening:0,ask:async()=>true}}),/Sambungan ke HP terputus/)
  assert.deepEqual(tried,['groq'])
})
