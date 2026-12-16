// Which everyday sentences are work in an app, without “komputer:” in front, and what is asked before private chats are read.
const test=require('node:test'),assert=require('node:assert/strict')
const intent=require('../electron/computer-intent.cjs'),agent=require('../electron/computer-agent.cjs')
const {sessionIntent}=require('../electron/session-intent.cjs')
const sets=['cases','fresh','third','final'].map(name=>require('./computer-intent-'+name+'.json'))
const item=(key,kind,label,more={})=>({key,kind,label,value:'',state:'',ask:false,...more})
function setup(app,items,ask=()=>true,host=''){
  const sent=[],cards=[],rows=[]
  const link=query=>({close(){},inspect:async()=>query.action==='apps'?{items:[],apps:[app]}:query.action==='look'?{handle:'1',title:app,host,text:'',items}:(sent.push(query),{sent:true,changed:true})})
  const hands=agent.createHands({signal:AbortSignal.timeout(20000),valid:()=>true,activity:text=>rows.push(text),emit:r=>rows.push(...r.map(x=>x.label)),open:async()=>true,where:'Isi jendela dikirim ke Groq.',task:'lihat chat',link,ask:async c=>{cards.push(c);return ask(c)}})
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
