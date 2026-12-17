// cik-base-v1 on screen tasks: running a project is a terminal job, and the laptop model asks instead of guessing an app.
const test=require('node:test'),assert=require('node:assert/strict')
const {promptNeedsLocalInteraction}=require('../electron/local-interaction.cjs')
const agent=require('../electron/computer-agent.cjs')

test('running or testing the project needs no window',()=>{
  for(const s of ['jalankan dan tes agar saya lihat hasilnya','jalankan proyek ini','tolong jalanin server terus tes','run project ini'])assert.equal(promptNeedsLocalInteraction(s),false,s)
  for(const s of ['jalankan web ini di browser','buka chrome lalu login ke lms','jalankan whatsapp dan kirim pesan'])assert.equal(promptNeedsLocalInteraction(s),true,s)
})

const link=apps=>query=>({close(){},inspect:async()=>query.action==='apps'?{items:[],apps}:{handle:'1',title:apps[0]||'',host:'',text:'',items:[]}})
const ctx=more=>({signal:AbortSignal.timeout(20000),valid:()=>true,activity(){},emit(){},open:async()=>true,ask:async()=>true,...more})

test('the laptop model asks which app when none is named or earlier in the chat',async()=>{
  let called=0
  const local={provider:'local',label:'Otak lokal',use:async()=>{called++;return {text:'x'}}}
  const result=await agent.run({task:'jalankan dan tes agar saya lihat hasilnya',models:[local],ctx:ctx({link:link(['Notepad','Spotify'])}),lane:async()=>{called++;return {text:'x'}}})
  assert.match(result.text,/^Aplikasi mana yang mau dipakai\?.*Yang sedang terbuka: Notepad, Spotify/)
  assert.equal(called,0)
})

test('the app from the last turns is used, and a long small-model answer is cut to two sentences',async()=>{
  const looked=[]
  const lk=query=>({close(){},inspect:async()=>{
    if(query.action==='apps')return {items:[],apps:['Kalkulator']}
    looked.push(query.app);return {handle:'1',title:'Kalkulator',host:'',text:'0',items:[{key:'a',kind:'tombol',label:'Satu',value:'',state:'',ask:false}]}
  }})
  const long='Baik, saya mengerti. Hitungannya sudah selesai. Pengguna bisa melihatnya. Ada lagi yang lain.'
  const result=await agent.run({task:'tes hitung 1+1',models:[{provider:'local',label:'Otak lokal'}],lane:async()=>({text:long}),
    ctx:ctx({link:lk,history:[{role:'user',text:'buka kalkulator dong'},{role:'assistant',text:'Sudah.'}]})})
  assert.ok(looked.includes('Kalkulator'))
  assert.equal(result.text,'Baik, saya mengerti. Hitungannya sudah selesai.')
})
