const test=require('node:test')
const assert=require('node:assert/strict')
const {createGoogle,parseClient,SCOPES}=require('../electron/google-account.cjs')
const {googleIntent,createGoogleWork}=require('../electron/google-work.cjs')
const {routineIntent,createRoutines}=require('../electron/routines.cjs')
const {findCity,forecast}=require('../electron/weather.cjs')
const client=JSON.stringify({installed:{client_id:'123456789012-abc.apps.googleusercontent.com',client_secret:'rahasia'}})
const now=new Date(2026,11,16,6,30).getTime()
function account({grant=Object.values(SCOPES).join(' '),tamper=false}={}){
  let store={},opened
  const calls=[]
  const request=async(url,init={})=>{
    const body=init.body instanceof URLSearchParams?Object.fromEntries(init.body):init.body
    calls.push({url,body,auth:init.headers?.authorization,method:init.method})
    if(url.includes('/token'))return Response.json(body.grant_type==='refresh_token'&&store.dead?{error:'invalid_grant'}:{access_token:'akses',refresh_token:'segar',expires_in:3600,scope:grant},{status:store.dead?400:200})
    if(url.includes('/revoke'))return new Response('')
    if(url.includes('/events')&&init.method==='POST')return Response.json({id:'x'})
    if(url.includes('/events'))return Response.json({items:[{summary:'Rapat *tim*',location:'Zoom',start:{dateTime:new Date(2026,11,16,9).toISOString()},end:{dateTime:new Date(2026,11,16,10).toISOString()}},{summary:'Libur',start:{date:'2026-12-16'},end:{date:'2026-12-17'}},{status:'cancelled',start:{date:'2026-12-16'}}]})
    if(url.endsWith('/send'))return Response.json({id:'y'})
    if(/messages\?/.test(url))return Response.json({messages:[{id:'m1'}]})
    return Response.json({snippet:'Mohon cek &lt;b&gt; lampiran',internalDate:String(now),payload:{headers:[{name:'From',value:'"Bank" <cs@bank.id>'},{name:'Subject',value:'Tagihan'}]}})
  }
  const google=createGoogle({read:async()=>store,write:async value=>{store=value},now:()=>now,request,open:async url=>{
    opened=new URL(url)
    const back=opened.searchParams.get('redirect_uri')
    if(tamper)assert.equal((await fetch(back+'/?state=palsu&code=jahat')).status,404)
    void fetch(back+'/?code=kode&state='+opened.searchParams.get('state')).then(r=>r.text())
  }})
  return {google,calls,url:()=>opened,kill(){store={...store,dead:true}},store:()=>store}
}
test('Google sign-in uses PKCE and a state, and keeps only what was granted',async()=>{
  const a=account({grant:SCOPES.calendar,tamper:true})
  assert.throws(()=>parseClient('{"web":{}}'),/Desktop app/)
  await assert.rejects(a.google.connect(),/file client/)
  await a.google.importClient(client)
  const state=await a.google.connect()
  assert.deepEqual([state.connected,state.calendar,state.mail,state.send],[true,true,false,false])
  assert.equal(a.url().searchParams.get('code_challenge_method'),'S256')
  assert.equal(a.calls[0].body.code,'kode');assert.ok(a.calls[0].body.code_verifier.length>=43)
  await assert.rejects(a.google.api('mail','https://gmail.googleapis.com/gmail/v1/users/me/messages'),/belum diberikan/)
  await assert.rejects(a.google.api('calendar','https://evil.example/calendar/v3/'),/tidak dikenal/)
  assert.equal((await a.google.disconnect()).connected,false)
})
test('the calendar and mail are read, and writing needs a yes',async()=>{
  const a=account(),work=createGoogleWork({google:a.google,now:()=>now})
  await assert.rejects(work.run({op:'agenda'}),/belum tersambung/)
  await a.google.importClient(client);await a.google.connect()
  const agenda=await work.run(googleIntent('jadwal hari ini'))
  assert.match(agenda,/09\.00–10\.00 · \*\*Rapat tim\*\*, Zoom/);assert.match(agenda,/Sepanjang hari · \*\*Libur\*\*/)
  assert.match(await work.run(googleIntent('cek email penting')),/\*\*Tagihan\*\* dari Bank[\s\S]+Mohon cek b lampiran/)
  const add=googleIntent('tambah jadwal rapat tim besok jam 10 pagi',new Date(now)),posts=()=>a.calls.filter(c=>c.method==='POST'&&/googleapis\.com\/(?:calendar|gmail)/.test(c.url))
  assert.equal(await work.run(add),null,'no card, no change')
  assert.match(await work.run(add,{ask:async()=>false}),/tidak ditambahkan/);assert.equal(posts().length,0)
  let card
  assert.match(await work.run(add,{ask:async c=>{card=c;return true}}),/Ditambahkan/)
  assert.match(card.info,/Rapat tim.+besok jam 10\.00/);assert.equal(JSON.parse(posts()[0].body).summary,'Rapat tim')
  const send=googleIntent('kirim email ke a@b.com subjek Halo isi Besok jadi ya')
  assert.match(await work.run(send,{ask:async c=>{card=c;return true}}),/terkirim ke a@b\.com/)
  assert.match(card.info+card.detail,/a@b\.com[\s\S]+Halo[\s\S]+Besok jadi ya/)
  const raw=Buffer.from(JSON.parse(posts()[1].body).raw,'base64url').toString()
  assert.match(raw,/^To: a@b\.com\r\nSubject: Halo\r\n/)
})
test('sentences about other schedules and mail code are left to the model',()=>{
  for(const text of ['jadwal kereta hari ini','jadwal sholat bandung','buat fungsi validasi email','tulis email lamaran kerja','buatkan jadwal piket kelas','apa itu gmail api','buat tabel jadwal'])assert.equal(googleIntent(text),null,text)
  for(const text of ['mode gelap','bikin mode kerja di aplikasi react','kota terbesar di indonesia','apa itu mode kerja','cuaca ekstrem itu kenapa'])assert.equal(routineIntent(text),null,text)
})
function routines(){
  let store={},time=now,on=false
  const did=[],notes=[]
  const r=createRoutines({read:async()=>store,write:async value=>{store=structuredClone(value)},now:()=>time,pause:async()=>{},notify:note=>notes.push(note.text),
    quick:async action=>{if(action.name==='hilang')return null;did.push(action.op+':'+(action.name||action.key||action.value));return 'Membuka **'+(action.name||'')+'**.'},
    quiet:async op=>{if(op!=='get'){on=op==='on';did.push('quiet:'+op)}return {ok:true,on}},
    weather:{findCity:async name=>name==='atlantis'?null:{name:'Bandung',region:'Jawa Barat',lat:-6.9,lon:107.6},forecast:async()=>'Hari ini cerah.'},
    agenda:async()=>'**Jadwal hari ini**\n\n- 09.00 · **Rapat**',mail:async()=>{throw Error('Putus.')},reminders:async()=>[{title:'Minum obat',at:now+3600000},{title:'Besok',at:now+90000000}],name:async()=>'Ival'})
  const say=text=>r.run(routineIntent(text,{now:new Date(time)}))
  return {r,say,did,notes,set quiet(value){on=value},set time(value){time=value},get store(){return store}}
}
test('a mode opens its apps, turns on Do Not Disturb and gives it back',async()=>{
  const x=routines()
  assert.match(await x.say('mode kerja'),/belum diatur/)
  assert.match(await x.say('atur mode kerja: buka vscode, hilang, putar musik di spotify, jangan ganggu'),/tersimpan/)
  const reply=await x.say('mode kerja')
  assert.match(reply,/aktif[\s\S]+Gagal buka hilang/)
  assert.deepEqual(x.did,['open:vscode','open:spotify','media:play','quiet:on'])
  assert.match(await x.say('selesai kerja'),/seperti semula/);assert.equal(x.did.at(-1),'quiet:off')
  x.quiet=true;await x.say('mode kerja')
  assert.match(await x.say('selesai mode kerja'),/Tidak ada yang perlu/,'it was already on before')
  assert.equal(x.did.filter(d=>d==='quiet:off').length,1)
})
test('the morning summary joins what can be read, once a day',async()=>{
  const x=routines()
  await x.say('kotaku Bandung')
  const text=await x.say('ringkasan pagi')
  for(const part of [/Selamat pagi, Ival/,/Cuaca Bandung[\s\S]+cerah/,/Rapat/,/Minum obat/,/Belum bisa dibaca/])assert.match(text,part)
  assert.doesNotMatch(text,/Besok/)
  await x.say('ringkasan pagi jam 7')
  await x.r.tick();assert.equal(x.notes.length,0)
  x.time=now+31*60000;await x.r.tick();await x.r.tick();assert.equal(x.notes.length,1)
  x.time=now+86400000+10*3600000;await x.r.tick();assert.equal(x.notes.length,1,'too late to be a morning summary')
  x.r.stop()
})
test('weather sends only the city and a rounded position',async()=>{
  const urls=[],request=async url=>{urls.push(url);return Response.json(url.includes('geocoding')?{results:[{name:'Bandung',country_code:'ID',admin1:'Jawa Barat',latitude:-6.92222,longitude:107.60694}]}:{current:{temperature_2m:23.4,weather_code:3},daily:{weather_code:[61,0,95],temperature_2m_max:[29,30,31],temperature_2m_min:[19,20,21],precipitation_probability_max:[70,5,90]}})}
  const city=await findCity('bandung',{request})
  assert.equal(await forecast(city,{request}),'Sekarang 23°, berawan. Hari ini hujan, 19 sampai 29°, peluang hujan 70%.')
  assert.match(await forecast(city,{day:2,request}),/^Lusa hujan petir/)
  assert.match(urls[1],/latitude=-6\.92&longitude=107\.61/)
})
