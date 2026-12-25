const test=require('node:test')
const assert=require('node:assert/strict')
const lane=require('../electron/tool-lane.cjs')
const sse=rows=>({ok:true,status:200,headers:new Headers(),body:(async function*(){for(const row of rows)yield Buffer.from('data: '+JSON.stringify(row)+'\n\n')})()})
const call={choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'it_ubah',arguments:'{"teks":"halo"}'}}]},finish_reason:'tool_calls'}]}
const empty={choices:[{delta:{content:''},finish_reason:'stop'}]}
const said=text=>({choices:[{delta:{content:text},finish_reason:'stop'}]})
const tool={id:'it.ubah',title:'Ubah',risk:'read',description:'Ubah teks.',schema:{type:'object',properties:{teks:{type:'string'}}}}

test('a model that goes quiet after a tool result is reminded once to answer from it',async()=>{
  const replies=[call,empty,said('Hasilnya aGFsbw==.')],sent=[],retries=[]
  const request=async(url,init)=>{sent.push(JSON.parse(init.body).messages.at(-1));return sse([replies.shift()])}
  const out=await lane.run({provider:'groq',key:'k',model:'m',asked:'ubah halo ke base64',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'aGFsbw==',onRetry:r=>retries.push(r.kind)})
  assert.equal(out.text,'Hasilnya aGFsbw==.')
  assert.match(sent.at(-1).content,/Jawab sekarang/)
  assert.deepEqual(retries,['empty'])
})

test('it is reminded only once, and an empty first reply without tools still fails plainly',async()=>{
  const replies=[call,empty,empty]
  const request=async()=>sse([replies.shift()])
  await assert.rejects(lane.run({provider:'groq',key:'k',model:'m',asked:'ubah',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x'}),/berhenti tanpa jawaban setelah 1 langkah/)
  const none=[empty]
  await assert.rejects(lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request:async()=>sse([none.shift()]),use:async()=>'x'}),/setelah 0 langkah/)
})

test('waiting for a per-minute limit is reported, so slow answers can be told apart from slow models',async()=>{
  let n=0;const retries=[]
  const request=async()=>++n===1?{ok:false,status:429,headers:new Headers({'retry-after':'2'}),text:async()=>'{"error":{"message":"rate limit"}}'}:sse([said('ok')])
  const out=await lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x',wait:async()=>{},onRetry:r=>retries.push(r)})
  assert.equal(out.text,'ok')
  assert.deepEqual(retries,[{kind:'rate',wait:2300}])
})

test('tool steps carry the mode\'s thinking effort, and none when there is none',async()=>{
  const bodies=[]
  const request=async(url,init)=>{bodies.push(JSON.parse(init.body));return sse([said('ok')])}
  await lane.run({provider:'groq',key:'k',model:'openai/gpt-oss-20b',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x',effort:'low'})
  await lane.run({provider:'groq',key:'k',model:'m',asked:'halo',prompt:'p',offered:[tool],signal:AbortSignal.timeout(5000),request,use:async()=>'x'})
  assert.equal(bodies[0].reasoning_effort,'low')
  assert.equal('reasoning_effort' in bodies[1],false)
  const {effortFor}=require('../electron/fast-lane.cjs')
  assert.equal(effortFor('groq','openai/gpt-oss-20b','flash'),'low')
  assert.equal(effortFor('gemini','gemini-2.5-flash','flash'),'')
})

test('a name is found however it is written, and plain text searches stay exact',async()=>{
  const os=require('node:os'),fs=require('node:fs'),path=require('node:path')
  const toolkit=require('../electron/toolkit.cjs')
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-search-'))
  fs.mkdirSync(path.join(folder,'src'))
  fs.writeFileSync(path.join(folder,'src','kuota.js'),'export const KUOTA_MINGGUAN = 3\n')
  fs.writeFileSync(path.join(folder,'src','atur.ts'),'const kuotaMingguan = load()\n')
  fs.writeFileSync(path.join(folder,'catatan.md'),'kuota-mingguan dipakai di dua tempat\nkuota bulanan beda lagi\n')
  const ctx={folder,signal:AbortSignal.timeout(5000),valid:()=>true,timeout:10000,ask:async()=>true,source:'test'}
  const out=await toolkit.call('text.search',{text:'kuotaMingguan'},ctx)
  for(const name of ['src/kuota.js','src/atur.ts','catatan.md'])assert.match(out,new RegExp(name.replace('.','\\.')))
  assert.match(out,/^3 baris di 3 file \(termasuk penulisan lain/)
  const phrase=await toolkit.call('text.search',{text:'kuota bulanan'},ctx)
  assert.match(phrase,/^1 baris di 1 file\n/)
})

test('asking who has not been answered only reads the chats; asking to reply still counts as sending',()=>{
  const {wantsSend}=require('../electron/computer-agent.cjs')
  for(const q of ['di wa siapa aja yang ngechat tapi belum aku bales','chat mana yang belum dibales di whatsapp laptop','siapa yang udah kubalas hari ini','ada yang kirim pesan ke aku belum di wa','cek chat yang belum dibaca','siapa aja yang belum ku balas dari tadi pagi','yang gak aku bales siapa aja'])
    assert.equal(wantsSend(q),false,q)
  for(const q of ['balesin chat dari Budi bilang oke','kirim pesan ke grup kelas: besok libur','bales yang belum aku bales, bilang nanti aku kabarin','reply ke Sari makasih ya','tolong kabarin Andi aku telat'])
    assert.equal(wantsSend(q),true,q)
})

test('a casual call such as woe or woy gets a friendly reply, not a worried one',()=>{
  const {smallTalk}=require('../electron/recipes.cjs')
  for(const q of ['woe','woy!','woee cik','oy','uy','wey bro'])assert.match(smallTalk(q,[],'Proyek')||'',/aku di sini/,q)
  assert.equal(smallTalk('woe aku lagi sedih banget',[],'Proyek'),null)
})

test('a long chat keeps the last three exchanges and an older one that matches, so follow-ups still make sense',()=>{
  const recall=require('../electron/recall.cjs')
  const chat=[['namaku Dimas, aku kerja di toko roti','Salam kenal Dimas!'],['buka yt lalu cari lagu tenang buat kerja','Sudah diputar: Lagu Tenang (Lo-fi).'],
    ...Array.from({length:20},(_,i)=>['soal '+i+' tentang matematika','jawaban '+i+' '+'x'.repeat(3000)]),
    ['rangkum tiga ide nama usaha','1. Roti Pagi 2. Remah Hangat 3. Adonan Kita'],['yang kedua kenapa bagus?','Karena hangat dan akrab.']].flatMap(([u,a])=>[{role:'user',text:u},{role:'assistant',text:a}])
  const kept=recall.context(chat,'ganti jadi lagu yang lebih semangat di yt',7600).map(t=>t.text)
  assert.ok(kept.includes('rangkum tiga ide nama usaha')&&kept.some(t=>/Remah Hangat/.test(t)),'the exchange before last stays')
  assert.ok(kept.includes('yang kedua kenapa bagus?'))
  assert.ok(kept.some(t=>/lagu tenang/.test(t)),'the earlier YouTube task is found again')
  assert.ok(kept.join('').length<=7600)
  const name=recall.context(chat,'siapa namaku dan aku kerja di mana',7600).map(t=>t.text)
  assert.ok(name.some(t=>/Dimas/.test(t)))
})

test('a short follow-up after a task on a site goes on on that site, and only then',()=>{
  const web=require('../electron/web-agent.cjs')
  const h=[{role:'user',text:'buka yt terus putar lagu santai buat masak'},{role:'assistant',text:'Sudah diputar.'}]
  for(const q of ['cari lagu Dewi Hujan','putar yang lain dong','terus cari video resep nasi goreng'])assert.match(web.goal(q,{history:h})?.url||'',/youtube/,q)
  for(const q of ['cari file catatan rapat','cari lagu di spotify','kenapa lagunya enak','cari lagu di hp'])assert.equal(web.goal(q,{history:h}),null,q)
  assert.equal(web.goal('cari lagu Dewi Hujan'),null)
})

test('a lesson written as Ajari: X => Y is saved, not answered as a lesson request',()=>{
  const {replyMode}=require('../electron/reply-mode.cjs')
  assert.equal(replyMode('Ajari: rekap mingguan => buka https://contoh.example/rekap'),'')
  assert.equal(replyMode('ajari aku cara nutup aplikasi yang macet'),'explain')
})

test('reading or pointing at the open page stays with the local readers, not the browser agent',()=>{
  const web=require('../electron/web-agent.cjs')
  for(const q of ['Sorot teks "Jadwal Ujian" di browser kerja','lihat tombol di browser kerja','tandai kolom email di browser kerja'])assert.equal(web.goal(q),null,q)
  assert.ok(web.goal('cari sepatu lari murah di tokopedia pakai browser kerja'))
})
