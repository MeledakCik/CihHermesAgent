// The real client against the real store on a throwaway database file: the same engine and SQL as Turso.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {randomBytes} from 'node:crypto'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createClient} from '@libsql/client'
import {createArchive,quota} from '../.build/lib/training.js'
import {validBatch} from '../.build/lib/learned.js'
import learned from '../.build/api/learned.js'
const {laptop}=createRequire(import.meta.url)('../../scripts/lesson-devices.cjs')
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'cik-learned-')),db=createClient({url:'file:'+join(dir,'db.sqlite').replace(/\\/g,'/')})
  t.after(()=>{db.close();try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}})
  const store=createArchive(db,randomBytes(32))
  // What the app sends must pass the server's own check.
  const post=async(user,rows)=>{const sent=JSON.parse(JSON.stringify({rows}));assert.ok(validBatch(sent),JSON.stringify(rows));return JSON.parse(JSON.stringify(await store.learned(user,sent.rows)))}
  return {db,store,post,raw:async()=>JSON.stringify((await db.execute('SELECT * FROM learned_lessons')).rows)}
}
const loud='berisik banget ini'
test('two laptops share lessons, another account does not, and nothing is readable in the database',async t=>{
  const s=setup(t),a=laptop(s.post),b=laptop(s.post),other=laptop(s.post)
  await a.correct(loud,'kecilkan volume');await a.sync('ival');await b.sync('ival');await other.sync('budi')
  assert.equal(await b.means(loud),'kecilkan volume');assert.deepEqual(await other.rows(),[])
  assert.doesNotMatch(await s.raw(),/berisik|volume|ival/)
  await b.learn.remove((await b.rows())[0].id);await b.sync('ival')
  assert.deepEqual((await s.store.learned('ival',[])).map(row=>Object.keys(row).sort()),[['at','gone','id']],'only an id and a time are left')
  await a.sync('ival');assert.equal(await a.means(loud),null)
})
test('a clock that runs ahead does not block later changes',async t=>{
  const s=setup(t),fast=laptop(s.post,{skew:864e5}),b=laptop(s.post,{skew:2e6})
  await fast.correct(loud,'kecilkan volume');await fast.sync('ival');await new Promise(r=>setTimeout(r,5))
  await b.sync('ival');await b.learn.remove((await b.rows())[0].id);await b.sync('ival')
  assert.equal((await s.store.learned('ival',[]))[0].gone,true)
  await fast.sync('ival');assert.equal(await fast.means(loud),null)
})
test('a row moved to another account is refused, and deleting all cloud data takes lessons along',async t=>{
  const s=setup(t),a=laptop(s.post)
  await a.correct(loud,'kecilkan volume');await a.sync('ival');await a.sync('ival')
  await laptop(s.post).sync('budi');await s.store.learned('budi',[{id:'b'.repeat(64),at:5,gone:true}])
  const rows=(await s.db.execute('SELECT owner,payload FROM learned_lessons')).rows
  await s.store.clearAll('ival');assert.deepEqual(await s.store.learned('ival',[]),[]);assert.equal((await s.store.learned('budi',[])).length,1)
  for(const row of rows)await s.db.execute({sql:'UPDATE learned_lessons SET payload=? WHERE owner<>?',args:[row.payload,row.owner]})
  await assert.rejects(s.store.learned('budi',[]))
})
test('the oldest rows go when one account sends too many',async t=>{
  const s=setup(t),id=i=>i.toString(16).padStart(64,'0')
  for(let n=0;n<quota.learned+60;n+=60)await s.store.learned('ival',Array.from({length:60},(_,i)=>({id:id(n+i),at:n+i+1,gone:true})))
  const rows=await s.store.learned('ival',[]);assert.equal(rows.length,quota.learned);assert.ok(!rows.some(row=>row.id===id(0)))
})
test('the server refuses private text, unknown fields and requests without a session',async()=>{
  const ok={id:'a'.repeat(64),at:1,kind:'kalimat',said:loud,means:'kecilkan volume',taught:false}
  assert.ok(validBatch({rows:[ok]}))
  for(const row of [{...ok,said:'password wifiku abc'},{...ok,means:'buka https://x.id'},{...ok,note:'x'},{...ok,id:'x'},{...ok,at:0},{id:ok.id,at:1,gone:true,said:loud},{id:ok.id,at:1,kind:'gaya',key:'bebas'}])assert.equal(validBatch({rows:[row]}),false,JSON.stringify(row))
  assert.equal(validBatch({rows:Array(61).fill(ok)}),false)
  assert.equal((await learned.fetch(new Request('https://x.example/api/learned',{method:'POST',body:'{"rows":[]}'}))).status,401)
  assert.equal((await learned.fetch(new Request('https://x.example/api/learned'))).status,405)
})
