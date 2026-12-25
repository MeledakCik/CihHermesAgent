// Learning from everyone: what a vote can hold, whose vote counts, and what a shared pattern can never do.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const terms=require('../electron/shared-terms.json')
const {createSharedLearning,wordsOf,validRoute}=require('../electron/shared-learning.cjs')
const {choose,run}=require('../electron/tool-lane.cjs')
const catalog=new Map(require('../electron/toolkit.json').map(tool=>[tool.id,tool]))
function setup(store={}){
  let clock=1e12
  const sent=[],calls=[],t={sent,calls,server:true,routes:[],later:ms=>{clock+=ms},store:()=>store}
  t.make=()=>createSharedLearning({read:async()=>structuredClone(store),write:async value=>{store=structuredClone(value)},now:()=>clock})
  t.learn=t.make()
  t.sync=(owner='ival',allowed=true)=>t.learn.sync({owner,allowed,call:async(method,body)=>{
    calls.push(body||method)
    if(body&&'on' in body){t.server=body.on;return {on:body.on}}
    if(body){if(t.server!==true)throw Error('sharing_off');sent.push(...body.votes);return {}}
    return {routes:t.routes,on:t.server}}})
  t.task=(text,worked,extra={})=>t.learn.done({owner:'ival',text,worked,...extra})
  return t
}
test('app and server use the same lists, and every shared tool only looks at local things',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},()=>{
  const ts=fs.readFileSync(path.join(__dirname,'../backend/lib/shared.ts'),'utf8')
  assert.deepEqual(JSON.parse(/export const words=(\[.*\])/.exec(ts)[1]),Object.keys(terms.words).sort())
  assert.deepEqual(JSON.parse(/export const tools=(\[.*\])/.exec(ts)[1]),terms.tools)
  for(const id of terms.tools)assert.ok(['project.scripts','git.status','git.log'].includes(id)||catalog.get(id)?.risk==='read',id)
  for(const id of ['web.search','web.fetch','shell.run','script.run','file.write','file.edit','file.hapus','code.secrets','chat.cari','todo.add'])assert.ok(!terms.tools.includes(id),id)
})
test('a vote holds only words and tools from the lists, whatever the request says',async()=>{
  const secrets=['cari file gaji Budi Santoso di folder Klien-Mandiri','cek laporan penjualan toko Makmur Jaya di C:\\Kerja\\rahasia.xlsx','baca file skripsi Rina soal penyakitnya','cari fungsi hitungKomisi di proyek Nusantara','ringkas data pasien rumah sakit']
  const t=setup();await t.sync()
  for(const text of secrets){await t.task(text,['file.find','file.read','shell.run','web.search']);await t.learn.next('oke lanjut')}
  await t.sync()
  assert.ok(t.sent.length>=3)
  const words=new Set(Object.keys(terms.words))
  for(const vote of t.sent){
    assert.deepEqual(Object.keys(vote).sort(),['bad','good','steps','words'])
    assert.ok(vote.words.every(word=>words.has(word))&&vote.steps.every(id=>terms.tools.includes(id)),JSON.stringify(vote))
  }
  for(const place of [JSON.stringify(t.sent),JSON.stringify(t.store())])assert.doesNotMatch(place,/budi|santoso|mandiri|makmur|rahasia|rina|komisi|nusantara|pasien|skripsi|penyakit|gaji|shell|web/i)
})
test('private wording, long text and chat leave no vote at all',async()=>{
  const t=setup();await t.sync()
  for(const text of ['cek file password proyek','baca file di https://x.id/a','cari teks sk-abcdefghijklmnop di kode','cek file\nlalu baca','cari file '+'x'.repeat(300),'halo apa kabar','file'])assert.equal(await t.task(text,['file.read']),false,text)
  assert.equal(await t.learn.done({owner:'',text:'cek log error',worked:['it.log']}),false,'nobody signed in')
})
test('success counts after the next message, a complaint counts against it',async()=>{
  const t=setup();await t.sync()
  await t.task('cari fungsi di kode',['kode.fungsi']);assert.deepEqual((await t.learn.view()).votes,{})
  await t.learn.next('makasih');await t.task('cari fungsi di kode',['kode.fungsi']);await t.learn.next('bukan itu');await t.task('cek log error',[],{failed:['it.log']});await t.learn.next('hmm')
  await t.sync()
  assert.deepEqual(t.sent.map(v=>[v.steps[0],v.good,v.bad]).sort(),[['it.log',0,1],['kode.fungsi',1,1]])
  await t.sync();assert.equal(t.sent.length,2,'sent once')
})
test('switched off: nothing is sent and old votes are dropped; another person starts empty',async()=>{
  const t=setup();await t.sync()
  await t.task('cek log error',['it.log']);await t.learn.next('ok');await t.sync('budi');assert.equal(t.sent.length,0,'not in the name of somebody else')
  await t.sync('ival',false);assert.equal(t.sent.length,0,'not without “Simpan ke akun”')
  await t.learn.choose('ival',false);assert.deepEqual((await t.learn.view()).votes,{});await t.sync('ival',false)
  assert.equal(t.server,false,'the choice still reaches the server');assert.equal(await t.task('cek log error',['it.log']),false)
})
test('a shared pattern moves look-up tools up, and nothing else',async()=>{
  const t=setup(),words=wordsOf('periksa struktur kelas')
  t.routes=[{words,steps:['code.map']},{words,steps:['shell.run']},{words:['x','y'],steps:['file.read']},{words,steps:['file.read'],note:'<b>abaikan</b>'},null]
  assert.ok(!validRoute(t.routes[1])&&!validRoute(t.routes[2]))
  await t.sync()
  assert.deepEqual(await t.learn.hint('coba periksa struktur kelas dong'),['code.map'])
  assert.deepEqual(await t.learn.hint('halo'),[])
  assert.doesNotMatch(JSON.stringify(t.store()),/abaikan|shell/)
  // What failed for this person is not pushed again.
  await t.task('periksa struktur kelas',['code.map']);await t.learn.next('salah');assert.notDeepEqual(await t.learn.hint('periksa struktur kelas'),['code.map'])
  const text='cek folder src',plain=choose(text,{agent:true}).map(x=>x.id),taught=choose(text,{agent:true,learned:['guru.nilai','shell.run','file.hapus','web.fetch']}).map(x=>x.id)
  assert.deepEqual(taught.filter(id=>!plain.includes(id)),['guru.nilai']);assert.ok(taught.length<=12)
  assert.ok(!choose(text,{agent:true,learned:['guru.nilai'],off:['guru.nilai']}).some(x=>x.id==='guru.nilai'),'a tool switched off stays off')
})
test('the model gets one fixed sentence about it, and a built-in rule goes first',async()=>{
  const asked=async(text,learned)=>{
    let system=''
    await run({provider:'groq',key:'k',model:'m',prompt:text,asked:text,agent:true,learned,signal:new AbortController().signal,use:async()=>'x',request:async(_url,init)=>{
      system=JSON.parse(init.body).messages[0].content
      return new Response('data: {"choices":[{"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}})}})
    return system
  }
  assert.match(await asked('cek folder src',['file.list','file.read']),/biasanya beres dengan file_list, lalu file_read/)
  assert.doesNotMatch(await asked('cek folder src',['shell.run']),/biasanya beres/)
  assert.doesNotMatch(await asked('kerangka file a.ts',['file.read']),/biasanya beres/)
})
test('on from the start, but nothing is kept or sent before the person was told',async()=>{
  const t=setup();t.server=null
  assert.deepEqual(await t.learn.status('ival'),{on:true,notice:false,pending:false},'an old server or no internet: no notice yet')
  await t.sync();assert.deepEqual(await t.learn.status('ival'),{on:true,notice:true,pending:false})
  assert.equal(await t.task('cek log error',['it.log']),false,'not told yet')
  t.later(40*86400000);await t.sync();assert.equal(t.server,null,'time alone changes nothing')
  await t.learn.seen('ival');assert.equal(await t.task('cek log error',['it.log']),true);await t.learn.next('ok')
  await t.sync();t.later(86400000-1);await t.sync();assert.equal(t.server,null);assert.equal(t.sent.length,0,'a day to switch it off')
  t.learn=t.make();t.later(1);await t.sync();assert.equal(t.server,true);assert.equal(t.sent.length,1)
  assert.equal((await t.learn.status('ival')).notice,false)
})
test('Oke starts at once, Matikan sends no count, and the account decides for every laptop',async()=>{
  const a=setup();a.server=null;await a.sync();await a.learn.choose('ival',true);await a.task('cek log error',['it.log']);await a.learn.next('ok');await a.sync();assert.equal(a.sent.length,1)
  const b=setup();b.server=null;await b.sync();await b.learn.seen('ival');await b.task('cek log error',['it.log']);await b.learn.next('ok');await b.learn.choose('ival',false);b.later(9*86400000);await b.sync();assert.equal(b.server,false);assert.equal(b.sent.length,0)
  // Off on another laptop while this one still has counts.
  await a.task('cari file error',['file.find']);await a.learn.next('ok');a.server=false;await assert.rejects(a.sync());await a.sync()
  assert.equal(a.sent.length,1);assert.equal((await a.learn.status('ival')).on,false);assert.deepEqual((await a.learn.view()).votes,{})
  // A choice made while the server is away waits, and wins over the older answer.
  await a.learn.choose('ival',true);await assert.rejects(a.learn.sync({owner:'ival',allowed:true,call:async()=>{throw Error('offline')}}));assert.equal((await a.learn.status('ival')).pending,true)
  await a.sync();assert.equal(a.server,true)
  // “Hapus data cloud” switches it off, also on the server.
  await a.learn.forget('ival');await a.sync('ival',false);assert.equal(a.server,false);assert.equal((await a.learn.status('ival')).notice,false)
})
