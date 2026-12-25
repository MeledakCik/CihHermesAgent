// Which everyday sentences are work in an app, without “komputer:” in front, and what is asked before private chats are read.
const test=require('node:test'),assert=require('node:assert/strict')
const intent=require('../electron/computer-intent.cjs'),agent=require('../electron/computer-agent.cjs')
const {sessionIntent}=require('../electron/session-intent.cjs')
const sets=['cases','fresh','third','final'].map(name=>require('./computer-intent-'+name+'.json'))
const item=(key,kind,label,more={})=>({key,kind,label,value:'',state:'',ask:false,...more})
function setup(app,items,ask=()=>true,host='',task='lihat chat'){
  const sent=[],cards=[],rows=[]
  const link=query=>({close(){},inspect:async()=>query.action==='apps'?{items:[],apps:[app]}:query.action==='look'?{handle:'1',title:app,host,text:'',items}:(sent.push(query),{sent:true,changed:true})})
  const hands=agent.createHands({signal:AbortSignal.timeout(20000),valid:()=>true,activity:text=>rows.push(text),emit:r=>rows.push(...r.map(x=>x.label)),open:async()=>true,where:'Isi jendela dikirim ke Groq.',task,link,ask:async c=>{cards.push(c);return ask(c)}})
  return {hands,sent,cards,rows}
}
test('everyday sentences are matched by what they ask',()=>{
  for(const set of sets){
    for(const t of set.komputer)assert.ok(intent.match(t),t)
    for(const t of set.bukan)assert.equal(intent.match(t),null,t)
  }
  for(const t of ['buka chrome','buka chrome lalu buka youtube.com'])assert.equal(intent.match(t),null,t)
})
test('a program from the Start menu counts when it is named in full',()=>{
  assert.equal(intent.match('cek proyek terakhir di KincoBuilder'),null)
  assert.equal(intent.match('lihat rekaman terakhir di Macro Recorder',{installed:['Macro Recorder']}).app,'Macro Recorder')
})
test('a short follow-up goes on in the app of the turn before it',()=>{
  const history=[{role:'user',text:'lihat siapa aja yang chat di WA'},{role:'assistant',text:'Ada Rizky dan Ibu.'}]
  assert.equal(intent.match('kalau di telegram?',{history}).app,'Telegram')
  assert.equal(intent.match('balas yang pertama: otw',{history}).app,'WhatsApp')
  for(const t of ['makasih ya','buat itu jadi tabel','siapa presiden pertama'])assert.equal(intent.match(t,{history}),null,t)
  assert.equal(intent.match('balas yang pertama: otw'),null)
  assert.equal(intent.match('balas yang pertama: otw',{history:[...history,{role:'user',text:'apa itu fotosintesis'}]}),null)
})
test('a new message is not a sign-in',()=>{
  assert.equal(sessionIntent('cek wa ada pesan masuk dari dosen ga'),null)
  assert.equal(sessionIntent('cek sudah masuk akun gmail belum'),'check')
})
test('banks, wallets and password managers stay closed',async()=>{
  const ctx={signal:AbortSignal.timeout(9000),valid:()=>true,activity(){},emit(){},ask:async()=>assert.fail('no card'),link:()=>({close(){},inspect:async()=>({items:[],apps:[]})})}
  for(const t of ['cek saldo bca dong','lihat mutasi di m-banking']){
    const task=agent.goal(t);assert.ok(task,t)
    assert.match((await agent.run({task:task.task,ctx,models:[]})).text,/kerjakan sendiri/)
  }
  const a=setup('chrome',[item('a','tombol','Saldo')],()=>true,'ibank.klikbca.com')
  await assert.rejects(a.hands.perform('komputer.lihat',{app:'chrome'}),/Aplikasi bank/);assert.equal(a.cards.length,0)
})
test('private chats are read only after a yes that says so',async()=>{
  const no=setup('WhatsApp',[item('a','item','Ibu, sudah makan belum')],()=>false)
  assert.match(await no.hands.perform('komputer.lihat',{app:'WhatsApp'}),/^Dibatalkan/)
  assert.match(no.cards[0].title,/chat pribadimu di WhatsApp/);assert.match(no.cards[0].info,/Groq/)
})
test('opening a chat is asked, and its text stays out of the steps',async()=>{
  const a=setup('WhatsApp',[item('a','item','Ibu, sudah makan belum')],c=>!/Buka chat/.test(c.title))
  await a.hands.perform('komputer.lihat',{app:'WhatsApp'})
  assert.match(await a.hands.perform('komputer.klik',{nomor:1}),/menolak/);assert.equal(a.sent.length,0)
  assert.ok(!a.rows.some(r=>/makan/.test(r)))
})
test('a send button press alone is not proof of delivery and cannot be retried',async()=>{
  const items=[item('a','tombol','Kirim',{ask:true})],say='balas chat Rizky bilang otw'
  const no=setup('WhatsApp',items,c=>!/Klik/.test(c.title),'',say)
  await no.hands.perform('komputer.lihat',{app:'WhatsApp'});await no.hands.perform('komputer.klik',{nomor:1})
  assert.match(no.hands.truth('Sudah terkirim.'),/belum terkirim/);assert.equal(no.sent.length,0)
  const yes=setup('WhatsApp',items,()=>true,'',say)
  await yes.hands.perform('komputer.lihat',{app:'WhatsApp'});await yes.hands.perform('komputer.klik',{nomor:1})
  assert.match(yes.hands.truth('Sudah terkirim.'),/belum terverifikasi/);assert.equal(yes.cards.length,2)
  await assert.rejects(yes.hands.perform('komputer.klik',{nomor:1}),/Jangan kirim ulang/)
  assert.equal(yes.sent.length,1)
})
test('a reply waits for the right chat, and the card names who gets what',async()=>{
  const items=[item('a','item','Rizky, jadi futsal jam berapa'),item('b','kolom','Tulis pesan'),item('c','tombol','Kirim',{ask:true})]
  const a=setup('WhatsApp',items,()=>true,'','balas chat Rizky bilang otw')
  await a.hands.perform('komputer.lihat',{app:'WhatsApp'})
  await assert.rejects(a.hands.perform('komputer.ketik',{nomor:2,teks:'otw'}),/orang yang salah/)
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:3}),/orang yang salah/);assert.equal(a.sent.length,0)
  await a.hands.perform('komputer.klik',{nomor:1});await a.hands.perform('komputer.ketik',{nomor:2,teks:'otw'});await a.hands.perform('komputer.klik',{nomor:3})
  assert.match(a.cards.at(-1).detail,/Ke: Rizky[\s\S]*Isi: otw/)
})
test('unread chats are counted by the app, not by the model',async()=>{
  const a=setup('WhatsApp',[item('a','item','Rizky, 2 pesan belum dibaca'),item('b','item','Ibu, sudah makan')])
  assert.match(await a.hands.perform('komputer.lihat',{app:'WhatsApp'}),/Bertanda belum dibaca: 1 chat, yaitu \[1\]/)
})
test('reading a Chrome page stays with its own reader, unless the computer is asked for by name',()=>{
  for(const text of ['Ringkas https://a.example:8444 di Chrome','cek tugas di https://a.example pakai Chrome yang sudah terbuka','cari "anggrek" di tab aktif Chrome','cek tugas di tab aktif Chrome','ringkas https://a.example dan https://b.example di Chrome','fokus chrome'])assert.equal(agent.goal(text),null,text)
  for(const text of ['cari resep soto di chrome','pakai komputer: cek tugas di tab aktif Chrome','cek email baru di chrome'])assert.ok(agent.goal(text),text)
})
test('reading who has not been answered keeps the answer; it is never turned into a send report',async()=>{
  const items=[item('a','item','Kontak Satu, 08.10'),item('b','item','Kontak Dua, kemarin')]
  const read=setup('WhatsApp',items,()=>true,'','di wa siapa aja yang ngechat tapi belum aku bales')
  await read.hands.perform('komputer.lihat',{app:'WhatsApp'})
  assert.equal(read.hands.truth('Yang belum kamu balas: Kontak Satu.'),'Yang belum kamu balas: Kontak Satu.')
  const send=setup('WhatsApp',items,()=>true,'','balesin Kontak Satu bilang nanti ya')
  await send.hands.perform('komputer.lihat',{app:'WhatsApp'})
  assert.match(send.hands.truth('Sudah.'),/belum terkirim/)
})
