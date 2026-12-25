// Lessons in the account: two laptops of one person, two people on one laptop, no internet, and a cloud that lies.
const test=require('node:test')
const assert=require('node:assert/strict')
const {laptop}=require('./lesson-devices.cjs')
const {idOf}=require('../electron/lesson-sync.cjs')
const {keyOf}=require('../electron/self-learning.cjs')
// Newest change per lesson wins, as on the server.
function cloud(){
  const users=new Map(),seen=[]
  const post=async(user,rows)=>{
    seen.push(...structuredClone(rows))
    const mine=users.get(user)||new Map();users.set(user,mine)
    for(const row of rows)if(!(mine.get(row.id)?.at>=row.at))mine.set(row.id,structuredClone(row))
    return [...mine.values()].map(row=>structuredClone(row))
  }
  return {post,seen,all:user=>[...(users.get(user)?.values()||[])],set:(user,row)=>{const mine=users.get(user)||new Map();mine.set(row.id,row);users.set(user,mine)}}
}
const loud='berisik banget ini',hot='laptopku panas banget'
const wire=(said,means,at,extra={})=>({id:idOf({kind:'kalimat',key:keyOf(said)}),kind:'kalimat',said,means,taught:false,at,...extra})

test('a lesson reaches the other laptop, and undo there removes it everywhere, wording too',async()=>{
  const c=cloud(),a=laptop(c.post),b=laptop(c.post)
  await a.correct(loud,'kecilkan volume');await a.sync('ival');await b.sync('ival')
  assert.equal(await b.means(loud),'kecilkan volume')
  await b.learn.remove((await b.rows())[0].id);await b.sync('ival')
  assert.doesNotMatch(JSON.stringify(c.all('ival')),/berisik|volume/)
  await a.sync('ival');assert.equal(await a.means(loud),null)
  a.chats[0].updatedAt+=1e7;await a.learn.round();await a.sync('ival')
  assert.equal(await a.means(loud),null,'the old chat does not bring it back')
})
test('“bukan itu” and a deleted chat also reach the account',async()=>{
  const c=cloud(),a=laptop(c.post),b=laptop(c.post)
  await a.correct(loud,'kecilkan volume');const id=await a.correct(hot,'cek kondisi laptop')
  await a.sync('ival');await b.sync('ival')
  await a.means(loud);await a.learn.react('bukan itu');await a.learn.forgetChat(id);await a.sync('ival')
  assert.ok(c.all('ival').every(row=>row.gone&&!row.said));await b.sync('ival')
  assert.equal(await b.means(loud),null);assert.equal(await b.means(hot),null)
  assert.doesNotMatch(JSON.stringify(b.store()),/panas/,'a deleted chat leaves nothing on the other laptop')
})
test('offline everything keeps working, and the changes go out later',async()=>{
  const c=cloud(),a=laptop(c.post),b=laptop(c.post)
  a.online=false;await a.learn.account('ival');await a.correct(loud,'kecilkan volume')
  await assert.rejects(a.sync('ival'));assert.equal(await a.means(loud),'kecilkan volume')
  assert.equal(await a.learn.unsynced(true),true)
  const again=laptop(c.post,{store:a.store()});await again.sync('ival');await b.sync('ival')
  assert.equal(await b.means(loud),'kecilkan volume');assert.equal(await again.learn.unsynced(true),false)
  // Undone before the first upload was confirmed: the copy must still go.
  await again.learn.remove((await again.rows())[0].id);assert.equal(await again.learn.unsynced(false),true)
})
test('a second person on the same laptop neither sees, uses nor uploads the first person’s lessons',async()=>{
  const c=cloud(),a=laptop(c.post)
  await a.correct(loud,'kecilkan volume');await a.sync('ival')
  a.chats.push({id:'late',updatedAt:1,title:'x',messages:[]});await a.sync('budi')
  assert.equal(await a.means(loud),null);assert.deepEqual(await a.rows(),[]);assert.deepEqual(c.all('budi'),[])
  await a.learn.round();assert.deepEqual(await a.rows(),[],'chats from before are not read for the second person')
  await a.correct(loud,'matikan suara');await a.sync('budi');await a.sync('ival')
  assert.equal(await a.means(loud),'kecilkan volume');assert.equal(c.all('budi')[0].means,'matikan suara')
})
test('a changed cloud row cannot teach anything risky, private or mislabelled',async()=>{
  const c=cloud(),a=laptop(c.post),at=Date.now()
  for(const row of [wire('beresin yang itu','hapus file laporan.docx',at),wire('tidurin dulu dia','kunci laptop',at),wire('yang itu tadi','password wifiku rahasia',at),
    wire('kecilin volume','naikkan volume',at),{...wire(loud,'kecilkan volume',at),id:'a'.repeat(64)},{id:idOf({kind:'gaya',key:'bebas'}),kind:'gaya',key:'bebas',at},null,{id:3}])c.set('ival',row||{id:'x'+Math.random()})
  await a.sync('ival');assert.deepEqual(await a.rows(),[]);assert.equal(await a.learn.style(),'')
})
test('saving switched off sends only withdrawals, and a wiped account fills again after switching on',async()=>{
  const c=cloud(),a=laptop(c.post)
  await a.correct(loud,'kecilkan volume');await a.sync('ival');const before=c.seen.length
  await a.correct(hot,'cek kondisi laptop');await a.sync('ival',false);assert.equal(c.seen.length,before)
  await a.learn.remove((await a.rows()).find(row=>row.said===loud).id);await a.sync('ival',false)
  assert.deepEqual(c.seen.slice(before).map(row=>row.gone),[true])
  const d=cloud(),b=laptop(d.post,{store:a.store()});await b.learn.wiped('ival');await b.sync('ival')
  assert.equal(d.all('ival').filter(row=>!row.gone).length,1)
})
test('more than one batch, opposite styles, and a laptop clock that runs ahead',async()=>{
  const c=cloud(),a=laptop(c.post)
  const words=['meja','kursi','pintu','jendela','lampu','kipas','bantal','selimut','gelas','piring','sendok','garpu']
  for(const x of words)for(const y of words.slice(0,8))await a.learn.teach('kalau aku bilang '+x+' '+y+' hore maksudnya kecilkan volume')
  const count=(await a.rows()).length;assert.ok(count>60,'made '+count)
  await a.sync('ival');assert.equal(c.all('ival').length,count)
  const b=laptop(c.post);await b.sync('ival');assert.equal((await b.rows()).length,count)
  const t=Date.now()+1e6
  c.set('ival',{id:idOf({kind:'gaya',key:'singkat'}),kind:'gaya',key:'singkat',at:t});await b.sync('ival');assert.match(await b.learn.style(),/singkat/)
  c.set('ival',{id:idOf({kind:'gaya',key:'rinci'}),kind:'gaya',key:'rinci',at:t+1e6});await b.sync('ival');assert.doesNotMatch(await b.learn.style(),/singkat/)
})
