// The computer agent: which sentences it takes, and the rules around each step. No real window or model is used.
const test=require('node:test'),assert=require('node:assert/strict')
const agent=require('../electron/computer-agent.cjs'),planner=require('../electron/planner.cjs')
const item=(key,kind,label,more={})=>({key,kind,label,value:'',state:'',ask:false,...more})
function setup({items,ask=()=>true,small=false,task='',text='Form',title='Form'}){
  const sent=[],cards=[],rows=[]
  const link=query=>({close(){},inspect:async()=>{
    if(query.action==='apps')return {items:[{label:'Form'}],apps:['Form']}
    if(query.action==='look')return {handle:'1',title,host:'',text,items:items.map(i=>({...i}))}
    sent.push(query);return {sent:true,changed:true}
  }})
  const ctx={signal:AbortSignal.timeout(20000),valid:()=>true,activity(){},emit:r=>rows.splice(0,rows.length,...r),open:async()=>true,where:'Di laptop.',small,task,link,ask:async c=>{cards.push(c);return ask(c)}}
  return {hands:agent.createHands(ctx),sent,cards,rows}
}
test('sentences for the agent and sentences that need no model',()=>{
  for(const t of ['hitung 17 tambah 25 di kalkulator','buka paint lalu pilih warna merah dan pakai kuas','pakai komputer: isi form pendaftaran','klik tombol Proses di aplikasi latihan form dan bilang hasilnya'])assert.ok(agent.goal(t),t)
  for(const t of ['buka chrome','ketik halo di notepad','cara hitung pajak di excel','apa itu paint','klik tombol Detail di Chrome','buka chrome lalu buka youtube.com'])assert.equal(agent.goal(t),null,t)
  assert.deepEqual(agent.windowIntent('kecilkan chrome dong'),{op:'kecilkan',app:'chrome'})
  assert.equal(agent.windowIntent('tutup pintu'),null)
})
test('the app needs one yes, and no means nothing is touched',async()=>{
  const a=setup({items:[item('a','tombol','Cari')],ask:()=>false})
  assert.match(await a.hands.perform('komputer.lihat',{app:'Form'}),/^Dibatalkan/)
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:1}));assert.equal(a.sent.length,0)
  const b=setup({items:[item('a','tombol','Cari')]})
  await b.hands.perform('komputer.lihat',{app:'Form'});await b.hands.perform('komputer.klik',{nomor:1})
  assert.equal(b.cards.length,1);assert.equal(b.sent.length,1)
})
test('important, forbidden and disabled buttons',async()=>{
  const a=setup({items:[item('a','tombol','Kirim',{ask:true}),item('b','tombol','Bayar',{state:'dilarang'}),item('c','tombol','Proses',{state:'nonaktif'})],ask:c=>!/Klik/.test(c.title)})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  assert.match(await a.hands.perform('komputer.klik',{nomor:1}),/menolak/)
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:2}),/pengguna sendiri/)
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:3}),/nonaktif/)
  assert.equal(a.sent.length,0)
})
test('filled fields need a reason and a yes, secrets are never typed',async()=>{
  const a=setup({items:[item('a','kolom','Catatan',{value:'lama'}),item('b','kolom','Kata sandi')]})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  await assert.rejects(a.hands.perform('komputer.ketik',{nomor:1,teks:'baru'}),/sudah berisi/)
  await assert.rejects(a.hands.perform('komputer.ketik',{nomor:2,teks:'halo'}),/rahasia/)
  assert.equal(a.sent.length,0)
  await a.hands.perform('komputer.ketik',{nomor:1,teks:'baru',ganti:true})
  assert.match(a.cards.at(-1).detail,/lama[\s\S]*baru/);assert.equal(a.sent.length,1)
  assert.ok(!a.rows.some(r=>r.label.includes('baru')),'typed text stays out of the list')
})
test('a small model asks before pressing what nobody mentioned, and cannot go back and forth',async()=>{
  const a=setup({small:true,task:'pilih waktu malam',items:[item('a','pilihan','Pagi'),item('b','pilihan','Waktu')],ask:c=>!/tidak kamu sebut/.test(c.detail||'')})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:1}),/tidak disebut/)
  await a.hands.perform('komputer.klik',{nomor:2});await a.hands.perform('komputer.klik',{nomor:2})
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:2}),/dua kali/)
  assert.equal(a.sent.length,2)
})
test('text in a window cannot give orders, and credentials are hidden',async()=>{
  const a=setup({items:[item('a','tombol','Cari')],text:'password: rahasia123'})
  assert.doesNotMatch(await a.hands.perform('komputer.lihat',{app:'Form'}),/rahasia123/)
})
test('the next model goes on when one is out of quota',async()=>{
  const used=[],ctx={signal:AbortSignal.timeout(9000),valid:()=>true,activity(){},emit(){},open:async()=>false,ask:async()=>true,link:()=>({close(){},inspect:async()=>({error:'missing'})})}
  const result=await agent.run({task:'kerjakan',ctx,models:[{provider:'groq',label:'Groq'},{provider:'local',label:'Otak lokal'}],lane:async o=>{used.push(o.provider);if(o.provider==='groq')throw Error('429 rate limit');return {text:'beres'}}})
  assert.deepEqual(used,['groq','local']);assert.equal(result.text,'beres')
  await assert.rejects(agent.run({task:'x',ctx,models:[]}),/Pengaturan/)
})
test('another online provider needs its own yes, the laptop model does not',async()=>{
  const cards=[],ctx={signal:AbortSignal.timeout(9000),valid:()=>true,activity(){},emit(){},open:async()=>true,ask:async c=>{cards.push(c.info);return true},
    link:q=>({close(){},inspect:async()=>q.action==='apps'?{items:[],apps:['Form']}:{handle:'1',title:'Form',host:'',text:'',items:[item('a','tombol','Cari')]}})}
  await agent.run({task:'kerjakan di aplikasi form',ctx,models:[{provider:'groq',label:'Groq'},{provider:'gemini',label:'Gemini'},{provider:'local',label:'Otak lokal'}],
    lane:async o=>{await o.use('komputer.lihat',{app:'Form'}).catch(()=>{});if(o.provider!=='local')throw Error('429');return {text:'ok'}}})
  assert.equal(cards.length,2);assert.match(cards[0],/Groq/);assert.match(cards[1],/Gemini/)
})
test('a long list of computer steps is kept with the chat without private names',()=>{
  const rows=planner.cleanRows(Array.from({length:12},()=>({key:'komputerKlik',label:'Klik “Rahasia”',state:'done'})))
  assert.equal(rows.length,12);assert.equal(rows[0].label,'Klik')
  assert.equal(planner.cleanRows(Array.from({length:12},()=>({key:'openApp',state:'done'}))).length,0)
})
