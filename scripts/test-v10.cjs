const test=require('node:test')
const assert=require('node:assert/strict')
const os=require('node:os')
const path=require('node:path')
const fs=require('node:fs/promises')
const {quickIntent,runQuick,pickApp}=require('../electron/quick-actions.cjs')

test('plain Indonesian and English phrases become quick Windows actions',()=>{
  const cases=[
    ['volume 50',{op:'volume',mode:'set',value:50}],
    ['Tolong atur volume ke 30% dong',{op:'volume',mode:'set',value:30}],
    ['hey cik, volume 40 ya',{op:'volume',mode:'set',value:40}],
    ['volume 250',{op:'volume',mode:'set',value:100}],
    ['naikkan volume',{op:'volume',mode:'up',value:10}],
    ['volume naik 20',{op:'volume',mode:'up',value:20}],
    ['kecilin suara',{op:'volume',mode:'down',value:10}],
    ['bisukan suara',{op:'volume',mode:'mute'}],
    ['nyalakan suara',{op:'volume',mode:'unmute'}],
    ['volume sekarang berapa',{op:'volume',mode:'get'}],
    ['kecerahan 70',{op:'brightness',mode:'set',value:70}],
    ['redupkan layar',{op:'brightness',mode:'down',value:10}],
    ['terangkan layar',{op:'brightness',mode:'up',value:10}],
    ['matikan wifi',{op:'wifi',mode:'off'}],
    ['wifi on',{op:'wifi',mode:'on'}],
    ['wifi nyambung ke mana',{op:'wifi',mode:'status'}],
    ['putar musik',{op:'media',key:'play'}],
    ['jeda lagu',{op:'media',key:'play'}],
    ['lagu berikutnya',{op:'media',key:'next'}],
    ['lagu sebelumnya',{op:'media',key:'previous'}],
    ['ambil screenshot',{op:'screenshot'}],
    ['kunci pc',{op:'lock'}],
    ['tidurkan laptop',{op:'sleep'}],
    ['buka spotify',{op:'open',name:'spotify'}],
    ['jalankan aplikasi kalkulator',{op:'open',name:'kalkulator'}],
  ]
  for(const [text,want] of cases)assert.deepEqual(quickIntent(text),want,text)
})

test('chat-like sentences and project commands stay with the agent',()=>{
  for(const text of ['terangkan konsep ini','aku mau tidur','apa kabar','buka terminal','buka youtube.com','buka tab baru','buka folder src','jalankan npm test','buka chrome dan cari kucing','hentikan','x'.repeat(200),'volume 50\nrm -rf'])
    assert.equal(quickIntent(text),null,text)
})

test('single words only count in the mini bar, where they cannot mean “continue”',()=>{
  for(const word of ['next','pause','ss','lock','sleep','mute']){
    assert.equal(quickIntent(word),null,word)
    assert.ok(quickIntent(word,{loose:true}),word)
  }
})

test('app names match the Start menu in Indonesian or English and skip uninstallers',()=>{
  const apps=[{Name:'Kalkulator',AppID:'Microsoft.WindowsCalculator_8wekyb3d8bbwe!App'},{Name:'Pengaturan',AppID:'windows.immersivecontrolpanel_cw5n1h2txyewy!microsoft.windows.immersivecontrolpanel'},
    {Name:'Google Chrome',AppID:'Chrome'},{Name:'Uninstall Spotify',AppID:'x'},{Name:'Spotify',AppID:'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify'},{Name:'Visual Studio Code',AppID:'Microsoft.VisualStudioCode'}]
  assert.equal(pickApp('calculator',apps).Name,'Kalkulator')
  assert.equal(pickApp('settings',apps).Name,'Pengaturan')
  assert.equal(pickApp('chrome',apps).Name,'Google Chrome')
  assert.equal(pickApp('spotify',apps).Name,'Spotify')
  assert.equal(pickApp('vscode',apps).Name,'Visual Studio Code')
  assert.equal(pickApp('photoshop',apps),null)
})

test('quick actions report what changed and never pass free text to the helper',async()=>{
  const calls=[]
  const native=async args=>{calls.push(args);return args[0]==='brightness'?{ok:false,error:'unsupported'}:{ok:true,level:Number(args[2]??35),muted:false}}
  assert.equal(await runQuick({op:'volume',mode:'set',value:50},{native}),'Volume sekarang 50%.')
  assert.match(await runQuick({op:'volume',mode:'mute'},{native}),/dibisukan/)
  await assert.rejects(runQuick({op:'brightness',mode:'set',value:50},{native}),/tombol di monitor/)
  assert.match(await runQuick({op:'media',key:'next'},{native}),/berikutnya/)
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cik-quick-'))
  const order=[]
  const saved=await runQuick({op:'screenshot'},{native:async args=>{order.push('capture');calls.push(args);return {ok:true}},folder,beforeCapture:()=>order.push('hide'),afterCapture:()=>order.push('show')})
  assert.deepEqual(order,['hide','capture','show'])
  assert.match(saved,/Hanya tersimpan di PC ini/)
  assert.ok(calls.at(-1)[1].startsWith(folder)&&calls.at(-1)[1].endsWith('.png'))
  for(const args of calls)assert.ok(args.every(arg=>typeof arg==='string'&&arg.length<400))
  let launched
  const apps=async()=>[{Name:'Spotify',AppID:'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify'}]
  assert.equal(await runQuick({op:'open',name:'spotify'},{native,apps,launch:async id=>{launched=id}}),'Membuka **Spotify**.')
  assert.equal(launched,'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify')
  assert.equal(await runQuick({op:'open',name:'photoshop'},{native,apps,launch:async()=>assert.fail('no launch')}),null)
  await assert.rejects(runQuick({op:'open',name:'evil'},{native,apps:async()=>[{Name:'evil',AppID:'-x'}],launch:async()=>assert.fail('no launch')}),/tidak dapat dibuka/)
})

test('Wi-Fi changes go through the Windows radio switch and explain a refusal',async()=>{
  const reply=data=>async()=>JSON.stringify(data)
  assert.match(await runQuick({op:'wifi',mode:'off'},{native:async()=>({ok:true}),powershell:reply({access:'Allowed',found:true,state:'On',result:'Allowed'})}),/dimatikan/)
  assert.match(await runQuick({op:'wifi',mode:'status'},{native:async()=>({ok:true}),powershell:reply({access:'Allowed',found:true,state:'On'}),network:async()=>'Rumah'}),/\*\*Rumah\*\*/)
  await assert.rejects(runQuick({op:'wifi',mode:'on'},{native:async()=>({ok:true}),powershell:reply({access:'DeniedByUser',found:true,state:'Off'})}),/Privasi/)
  await assert.rejects(runQuick({op:'wifi',mode:'on'},{native:async()=>({ok:true}),powershell:reply({access:'Allowed',found:false})}),/tidak punya Wi-Fi/)
})
