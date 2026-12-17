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
  const result=await agent.run({task:'kerjakan',ctx,models:[{provider:'groq',label:'Groq'},{provider:'openrouter',label:'OpenRouter'}],lane:async o=>{used.push(o.provider);if(o.provider==='groq')throw Error('429 rate limit');return {text:'beres'}}})
  // With no app named, the laptop model asks instead of guessing (see test-v31), so the fallback here is another cloud model.
  assert.deepEqual(used,['groq','openrouter']);assert.equal(result.text,'beres')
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
test('the cursor moves like a hand and ends exactly where it should',()=>{
  const {humanPath,landing}=require('../electron/cursor-path.cjs')
  for(let i=0;i<300;i++){
    const to={x:Math.round(Math.random()*1900),y:Math.round(Math.random()*1000)},{ms,points}=humanPath({x:400,y:300},to)
    assert.deepEqual(points.at(-1),[to.x,to.y]);assert.ok(ms<=680)
    for(const [x,y] of points)assert.ok(x>-250&&y>-250&&x<2200&&y<1300)
    const p=landing(to,{width:80,height:24});assert.ok(Math.abs(p.x-to.x)<=16&&Math.abs(p.y-to.y)<=5)
  }
})
test('the cursor gets there before the step is sent, and positions stay out of what the model reads',async()=>{
  const order=[],a=setup({items:[item('a','tombol','Cari',{at:{x:4321,y:8765,width:90,height:30,covered:false}})]})
  const ctx={signal:AbortSignal.timeout(9000),valid:()=>true,activity(){},emit(){},open:async()=>true,where:'',ask:async()=>true,point:()=>{order.push('gerak');return 30},press:()=>order.push('tekan'),
    link:q=>({close(){},inspect:async()=>{if(q.action==='apps')return {items:[],apps:['Form']};if(q.action==='step'){order.push('klik');return {sent:true,changed:true}}return {handle:'1',title:'Form',host:'',text:'',items:[item('a','tombol','Cari',{at:{x:4321,y:8765,width:90,height:30}})]}}})}
  const hands=agent.createHands(ctx),text=await hands.perform('komputer.lihat',{app:'Form'})
  assert.doesNotMatch(text,/4321|8765/);assert.equal(a.sent.length,0)
  await hands.perform('komputer.klik',{nomor:1});assert.deepEqual(order,['gerak','tekan','klik'])
})
test('cik-base-v1 never leaves the laptop',()=>{
  const {plan,modeOf}=require('../electron/cik-hermes.cjs')
  const ready={codex:{available:true,authenticated:true},hermes:{available:true}},keys=['groq','gemini']
  assert.equal(modeOf('base'),'base')
  assert.deepEqual(plan({mode:'base',text:'halo',ready,keys,brain:true}).map(r=>r.id),['local'])
  for(const extra of [{brain:false},{brain:true,skip:['local']},{brain:true,interaction:true}])assert.deepEqual(plan({mode:'base',text:'halo',ready,keys,...extra}),[])
})
test('text search covers big logs and says which folders stay closed',async()=>{
  const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),toolkit=require('../electron/toolkit.cjs')
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-cari-'))
  try{
    for(const dir of ['logs','src','.cik','.git','node_modules'])fs.mkdirSync(path.join(folder,dir))
    const lines=Array.from({length:20000},(_,i)=>'2026-12-16 INFO permintaan '+i+' selesai dalam 20 ms')
    lines.splice(13377,0,'ANOMALI: disk penuh → simpul 7')
    fs.writeFileSync(path.join(folder,'logs/besar.log'),lines.join('\r\n'))
    fs.writeFileSync(path.join(folder,'src/auth.js'),'const a=process.env.TOKEN_ROTASI\n')
    fs.writeFileSync(path.join(folder,'.cik/rahasia.cfg'),'TOKEN_ROTASI=mingguan\n')
    fs.writeFileSync(path.join(folder,'.git/config'),'TOKEN_ROTASI\n')
    fs.writeFileSync(path.join(folder,'src/lama.txt'),Buffer.from([0xe9,0x20,0x54]))
    const ctx={folder,signal:new AbortController().signal,valid:()=>true,agent:true}
    const log=await toolkit.call('text.search',{text:'anomali:'},ctx)
    assert.match(log,/^1 baris di 1 file/);assert.match(log,/logs\/besar\.log:13378 {2}ANOMALI: disk penuh → simpul 7\n/)
    const token=await toolkit.call('text.search',{text:'TOKEN_ROTASI'},ctx)
    assert.match(token,/^1 baris/);assert.match(token,/Folder tertutup, tidak dicari: \.cik\n/);assert.match(token,/tidak terbaca, tidak dicari: src\/lama\.txt/)
    assert.doesNotMatch(token,/mingguan|\.git|node_modules/)
    await assert.rejects(toolkit.call('text.search',{text:'x1',folder:'.cik'},ctx),/tertutup/)
    await assert.rejects(toolkit.call('text.search',{text:'x1',folder:'tidakada'},ctx),/tidak ditemukan/)
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
})
test('asking for a website goes to a model that can write files',()=>{
  const {fits}=require('../electron/fast-lane.cjs'),direct=text=>fits({provider:'groq',kind:'normal',text})
  for(const text of ['buatkan website warung kopi','bikin landing page toko bunga','buatin situs portofolio','buat sebuah web kopi'])assert.equal(direct(text),false,text)
  for(const text of ['apa itu website','buatkan puisi tentang kopi'])assert.equal(direct(text),true,text)
})
