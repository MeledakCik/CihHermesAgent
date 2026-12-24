// Google, weather and routines through the real app. Google and the weather service are stand-ins here, sign-in is
// answered without a browser, and no app is opened on this laptop.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const posts=[],opened=[],asked=[]
let quiet=false
function prepare({first}){
  const {dialog,shell}=require('electron'),cp=require('node:child_process')
  const file=path.join(path.dirname(first),'client.json')
  fs.writeFileSync(file,JSON.stringify({installed:{client_id:'123456789012-abc.apps.googleusercontent.com',client_secret:'x'}}))
  dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]})
  shell.openExternal=async url=>{const u=new URL(url);assert.equal(u.hostname,'accounts.google.com');void real(u.searchParams.get('redirect_uri')+'/?code=kode&state='+u.searchParams.get('state')).then(r=>r.text())}
  const real=globalThis.fetch
  globalThis.fetch=async(input,init={})=>{
    const url=String(input?.url||input)
    if(url.startsWith('https://oauth2.googleapis.com/token'))return Response.json({access_token:'a',refresh_token:'r',expires_in:3600,scope:Object.values(require('../electron/google-account.cjs').SCOPES).join(' ')})
    if(/^https:\/\/(?:www|gmail)\.googleapis\.com\//.test(url)){
      if(init.method==='POST'){posts.push(JSON.parse(init.body));return Response.json({id:'x'})}
      if(url.includes('/events')){const d=new Date();d.setHours(9,0,0,0);return Response.json({items:[{summary:'Rapat tim',location:'Zoom',start:{dateTime:d.toISOString()},end:{dateTime:new Date(+d+3600000).toISOString()}}]})}
      if(/messages\?/.test(url))return Response.json({messages:[{id:'m1'}]})
      return Response.json({snippet:'Batas pembayaran tanggal 20 Desember.',internalDate:String(Date.now()),payload:{headers:[{name:'From',value:'Kampus <info@kampus.ac.id>'},{name:'Subject',value:'Tagihan semester'}]}})
    }
    if(url.startsWith('https://api.groq.com/')){
      if(url.endsWith('/models'))return Response.json({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'}]})
      asked.push(init.body)
      return new Response('data: '+JSON.stringify({choices:[{delta:{content:'Halo juga.'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
    }
    if(url.includes('geocoding-api'))return Response.json({results:[{name:'Bandung',country_code:'ID',admin1:'Jawa Barat',latitude:-6.9,longitude:107.6}]})
    if(url.includes('api.open-meteo'))return Response.json({current:{temperature_2m:23,weather_code:3},daily:{weather_code:[61,3,3],temperature_2m_max:[29,29,29],temperature_2m_min:[20,20,20],precipitation_probability_max:[70,20,20]}})
    return real(input,init)
  }
  const {execFile}=cp
  cp.execFile=(file,args,options,done)=>{
    if(/CikQuick/.test(file)&&args[0]==='quiet'){if(args[1]!=='get')quiet=args[1]==='on';return done(null,JSON.stringify({ok:true,on:quiet}))}
    return execFile(file,args,options,done)
  }
  const quick=require('../electron/quick-actions.cjs'),run=quick.runQuick
  quick.runQuick=(action,options)=>action.op==='open'?(opened.push(action.name),Promise.resolve('Membuka **'+action.name+'**.')):run(action,options)
}
async function run({win,js,until,send,delay}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  // Settings sits in the account menu since 0.31.
  const click=async text=>{if(text==='Pengaturan'){await js('document.querySelector(".sb-account")?.click()');await new Promise(r=>setTimeout(r,200));return js('(()=>{const el=[...document.querySelectorAll(".sb-menu button")].find(e=>e.innerText.trim().startsWith("Pengaturan"));el?.click();return !!el})()')}return clickNow(text)}
  const clickNow=text=>js('(()=>{const el=[...document.querySelectorAll("button,[role=tab],summary")].find(e=>e.innerText.trim().startsWith('+JSON.stringify(text)+'));el?.click();return !!el})()')
  const decide=async name=>{await until(()=>js('!!document.querySelector(".accept-operation")'),'card');await shot(name);await js('document.querySelector(".accept-operation").click()')}
  assert.match(await send('jadwal hari ini'),/belum tersambung/)
  await click('Pengaturan');await delay(500);await click('Akun & model');await delay(600)
  await click('Cara menyiapkan');await js('[...document.querySelectorAll("b")].find(b=>b.innerText==="Google Calendar dan Gmail").scrollIntoView({block:"center"})');await shot('google')
  assert.ok(await click('Pilih file client'));await until(()=>js('document.body.innerText.includes("Tinggal login")'),'client stored')
  assert.ok(await click('Sambungkan'));await until(()=>js('document.body.innerText.includes("Tersambung. Coba")'),'Google connected')
  await click('Chat');await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'chat')
  assert.match(await send('jadwal hari ini'),/Rapat tim/)
  assert.match(await send('cek email penting'),/Tagihan semester/)
  assert.match(await send('tambah jadwal rapat besok jam 10 pagi',()=>decide('jadwal')),/Ditambahkan ke Google Calendar/)
  assert.match(await send('kirim email ke budi@contoh.com subjek Rapat isi Besok jadi jam 10 ya',()=>decide('email')),/terkirim/)
  assert.equal(posts.length,2)
  assert.match(await send('kotaku Bandung'),/Bandung/)
  assert.match(await send('atur mode kerja: buka vscode, chrome, jangan ganggu'),/tersimpan/)
  assert.match(await send('mode kerja'),/aktif/)
  assert.deepEqual(opened,['vscode','chrome']);assert.equal(quiet,true)
  assert.match(await send('selesai kerja'),/seperti semula/);assert.equal(quiet,false)
  assert.match(await send('ringkasan pagi jam 7'),/tiap hari jam 07/)
  const brief=await send('ringkasan pagi')
  for(const part of [/Cuaca Bandung/,/Rapat tim/,/Pengingat hari ini/,/Tagihan semester/])assert.match(brief,part)
  await shot('ringkasan')
  await js('window.hermes.saveSettings({provider:"hermes",modelProvider:"groq",modelId:"openai/gpt-oss-20b",apiKeys:{groq:"uji"}})')
  assert.match(await send('ceritakan lelucon singkat'),/Halo juga/)
  assert.equal(asked.length,1)
  assert.doesNotMatch(asked[0],/Tagihan|Rapat|budi@|Kampus/,'calendar and mail never reach a model')
  console.log('PASS: Google connected, calendar and mail read, event and mail only after a card, work mode and morning summary')
}
module.exports={prepare,run}
