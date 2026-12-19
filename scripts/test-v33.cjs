// Browser agent: which sentences go to Cik Hermes' own browser, and what its hands refuse. The real page run is
// scripts/exercise-web-agent.cjs (npx electron).
const test=require('node:test')
const assert=require('node:assert/strict')
const web=require('../electron/web-agent.cjs')
const {route}=require('./exercise-understanding.cjs')

test('web tasks on a named site go to the own browser, apps and Chrome do not',()=>{
  for(const text of ['cari lagu dewa 19 di youtube lalu putar yang paling atas','cek harga iphone 15 di tokopedia','bandingkan harga laptop di shopee','cariin lowongan kerja di jobstreet.co.id','pakai browser kerja cari jadwal kereta','terjemahkan good morning di google translate']){
    assert.ok(web.goal(text),text)
    assert.equal(route(text).got,'browser',text)
  }
  for(const text of ['cari harga emas di chrome','klik tab Insert di Excel','apa itu youtube','buka youtube.com','buka klikbca.com lalu cek saldo','cari berita terbaru soal gempa','siapa aja yang ngechat di wa'])assert.ok(!web.goal(text),text)
  assert.equal(web.goal('cek harga di tokopedia').url,'https://www.tokopedia.com')
})
function fakePage(view){
  const sent=[],typed=[]
  const wc={isDestroyed:()=>false,isLoadingMainFrame:()=>false,getURL:()=>view.url,navigationHistory:{canGoBack:()=>false},
    sendInputEvent:e=>sent.push(e.type),insertText:async t=>{typed.push(t)},
    executeJavaScriptInIsolatedWorld:async(_w,[{code}])=>code.startsWith('(function snapshot')?view:true}
  return {wc,sent,typed}
}
const base={title:'Toko',url:'https://toko.contoh.id/',host:'toko.contoh.id',text:'Sandi',login:true,end:true,top:true,items:[
  {n:1,kind:'kolom cari',label:'Cari barang',value:'',secret:false,x:10,y:10},{n:2,kind:'kolom terkunci (diisi pengguna sendiri)',label:'Sandi',value:'',secret:true,x:10,y:40},
  {n:3,kind:'tombol',label:'Kirim pesanan',value:'',secret:false,x:10,y:70},{n:4,kind:'tautan',label:'Laptop A',value:'',secret:false,x:10,y:90}]}
test('hands click with real input events, ask before sending, never type a password',async()=>{
  const {wc,sent,typed}=fakePage(base),asked=[]
  const hands=web.createHands({signal:new AbortController().signal,page:()=>wc,open:async()=>{},ask:async c=>{asked.push(c.title);return false}})
  const first=await hands.perform('web.buka',{alamat:'toko.contoh.id'})
  assert.match(first,/\[3\] tombol Kirim pesanan/)
  assert.doesNotMatch(first,/\[2\][^\n]*Sandi/)
  assert.match(await hands.perform('web.klik',{nomor:4}),/Diklik/)
  assert.deepEqual(sent,['mouseMove','mouseDown','mouseUp'])
  assert.match(await hands.perform('web.klik',{nomor:3}),/menolak/)
  assert.equal(asked.length,1)
  assert.equal(sent.length,3)
  assert.match(await hands.perform('web.ketik',{nomor:2,teks:'rahasia'}),/Kolom sandi diisi sendiri/)
  assert.deepEqual(typed,[])
  assert.match(await hands.perform('web.ketik',{nomor:1,teks:'laptop',enter:true}),/Diketik lalu Enter/)
  assert.deepEqual(typed,['laptop'])
  assert.match(await hands.perform('web.buka',{alamat:'https://toko.contoh.id/checkout'}),/dibuka sendiri oleh pengguna/)
})
test('bank pages stop the task',async()=>{
  const {wc}=fakePage({...base,url:'https://ibank.klikbca.com/',host:'ibank.klikbca.com'})
  const hands=web.createHands({signal:new AbortController().signal,page:()=>wc,open:async()=>{},ask:async()=>true})
  await assert.rejects(hands.perform('web.buka',{alamat:'https://ibank.klikbca.com'}),/bank/)
})
test('the model loop opens the site first and returns its answer',async()=>{
  const {wc}=fakePage(base),opened=[]
  const result=await web.run({task:'cek harga laptop',url:'https://toko.contoh.id',models:[{provider:'groq',label:'Groq'}],
    ctx:{signal:new AbortController().signal,page:()=>wc,open:async u=>{opened.push(u)},ask:async()=>true},
    lane:async o=>{assert.match(o.prompt,/Halaman sekarang/);assert.ok(o.offered.some(t=>t.id==='web.klik'));await o.use('web.klik',{nomor:4});return {text:'Laptop A 7 juta.'}}})
  assert.deepEqual(opened,['https://toko.contoh.id'])
  assert.equal(result.text,'Laptop A 7 juta.')
  assert.ok(result.count>=2)
})
test('a brief typed while the agent works reaches it after its next step',async()=>{
  const {wc}=fakePage(base),briefs=['ambil yang paling murah saja']
  let seen=''
  await web.run({task:'cek harga laptop',url:'https://toko.contoh.id',models:[{provider:'groq',label:'Groq'}],
    ctx:{signal:new AbortController().signal,page:()=>wc,open:async()=>{},ask:async()=>true,steer:()=>briefs.splice(0)},
    lane:async o=>{seen=await o.use('web.lihat',{});const again=await o.use('web.lihat',{});assert.doesNotMatch(again,/paling murah/);return {text:'ok'}}})
  assert.match(seen,/Pesan tambahan dari pengguna[\s\S]*- ambil yang paling murah saja/)
})
test('main keeps one computer-use task on the desktop at a time and wires briefs to every agent',()=>{
  const main=require('node:fs').readFileSync(require('node:path').join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/const release=await desktopTurn\(controller\.signal/)
  assert.match(main,/\}finally\{preview\?\.close\(\);release\(\);await book\(\)\}/)
  assert.equal((main.match(/ctx:\{steer,/g)||[]).length,3)
  assert.match(main,/ipcMain\.handle\('chat:steer'/)
  for(const f of ['computer-agent','phone-agent','web-agent'])assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'../electron/'+f+'.cjs'),'utf8'),/ctx\.steer\?\.\(\)/,f)
})
test('“deep research:” and “riset mendalam:” go to the council research tools, also without the colon',()=>{
  for(const text of ['deep research: dampak AI ke pekerjaan guru di Indonesia','Riset mendalam: perbandingan Turso dan Supabase untuk aplikasi kecil','tolong riset mendalam soal harga beras lima tahun terakhir','Deep Research: apakah kerja 4 hari seminggu menaikkan produktivitas?']){
    const got=route(text)
    assert.equal(got.got,'tool',text)
    assert.equal(got.offered[0],'council.run',text)
    assert.ok(got.offered.includes('web.search')&&got.offered.includes('council.claim'),text)
  }
  const {chooseRelevantSkill}=require('../electron/skill-catalog.cjs')
  const council={id:'deep-research-council'}
  for(const text of ['Deep research: project','Riset mendalam: teknologi'])
    assert.equal(chooseRelevantSkill(text,[council]),council)
})
test('the new agent training pack ships as council guides with its credit',async()=>{
  const fs=require('node:fs'),path=require('node:path'),dir=path.join(__dirname,'../electron/council')
  const names=fs.readdirSync(dir).filter(n=>n.startsWith('agent-'))
  assert.ok(names.length>=20)
  assert.ok(names.includes('agent-curriculum.md')&&names.includes('agent-mcp-security-lab.md'))
  assert.match(fs.readFileSync(path.join(dir,'LICENSE'),'utf8'),/kasyaf-anugrah[\s\S]*agent-\*\.md training pack/)
  const cases=fs.readFileSync(path.join(__dirname,'agent-evals/cases.jsonl'),'utf8').trim().split('\n').map(JSON.parse)
  assert.equal(cases.length,48)
  const council=require('../electron/council.cjs')({locate(){},readText(){},denied(){},secretsIn:()=>[],git(){}})
  let found=await council['council.reference']({action:'search',query:'kill switch circuit breaker'},{})
  if(typeof found==='string')found=JSON.parse(found)
  assert.ok(found.matches.some(m=>m.document.startsWith('agent-')))
})
