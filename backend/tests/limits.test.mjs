import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {createClient} from '@libsql/client'
import {createArchive,quota} from '../.build/lib/training.js'
import {validReport} from '../.build/lib/reports.js'
import {addressWait,limits,userWait} from '../.build/lib/limit.js'
import errors from '../.build/api/errors.js'
import usage from '../.build/api/usage.js'

const report=(extra={})=>({version:'0.8.0',os:'win32 10.0.26300',kind:'main',name:'TypeError',frames:['electron/main.cjs:10:5'],count:1,...extra})
const memory=t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  return {db,store:createArchive(db,randomBytes(32))}
}
test('each account has its own counter, parallel requests cannot pass it and it resets',async t=>{
  const {db,store}=memory(t)
  const now=1e12
  const waits=await Promise.all(Array.from({length:12},()=>store.hit('alice','api',10,60000,now)))
  assert.equal(waits.filter(w=>w===0).length,10)
  assert.ok(waits.filter(Boolean).every(w=>w===60))
  assert.equal(await store.hit('bob','api',10,60000,now),0)
  assert.equal(await store.hit('alice','remove',10,60000,now),0)
  assert.equal(await store.hit('alice','api',10,60000,now+60000),0)
  // Deleting cloud data must not reset the counter.
  await store.clearAll('alice')
  const {rows}=await db.execute('SELECT * FROM request_limits')
  assert.equal(rows.length,3)
  assert.doesNotMatch(JSON.stringify(rows),/alice|bob/)
})
test('without Turso the in-memory counter still limits an account',async()=>{
  for(let i=0;i<limits.remove.max;i++)assert.equal(await userWait('carol','remove'),0)
  assert.ok(await userWait('carol','remove')>0)
  assert.equal(await userWait('dave','remove'),0)
})
test('address limit answers 429 before the session service is called',async t=>{
  const send=ip=>new Request('https://x.example/api/usage',{method:'POST',headers:{'x-real-ip':ip,authorization:'Bearer palsu'},body:'{}'})
  for(let i=0;i<300;i++)addressWait(send('203.0.113.9'))
  t.mock.method(globalThis,'fetch',()=>assert.fail('no upstream call'))
  const res=await usage.fetch(send('203.0.113.9'))
  assert.equal(res.status,429)
  assert.ok(Number(res.headers.get('retry-after'))>0)
  assert.equal(addressWait(send('203.0.113.10')),0)
  assert.equal(addressWait(send('203.0.113.9'),Date.now()+61000),0)
})
test('crash reports have no room for text, paths or accounts',()=>{
  assert.equal(validReport(report()),true)
  assert.equal(validReport(report({kind:'renderer-gone',name:'Error',code:'oom',frames:[]})),true)
  for(const bad of [{message:'sandi 123'},{user:'a'},{frames:['C:/Users/orang/rahasia.txt:1:1']},{frames:['electron/../x.cjs:1:1']},{name:'Budi'},{code:'budi@contoh.id'},{os:'win32 LAPTOP-BUDI'},{version:'x'},{count:0},{kind:'lain'}])
    assert.equal(validReport(report(bad)),false,JSON.stringify(bad))
})
test('equal crashes are counted together and the table cannot grow without limit',async t=>{
  const {db,store}=memory(t)
  await store.saveReports([report(),report({count:4}),report({version:'0.8.1'})])
  const rows=await store.listReports()
  assert.deepEqual(rows.map(r=>[r.version,r.hits]),[['0.8.0',5],['0.8.1',1]])
  const before=quota.reports
  quota.reports=2
  t.after(()=>{quota.reports=before})
  await store.saveReports([report({version:'0.9.0'}),report()])
  assert.deepEqual((await store.listReports()).map(r=>r.hits),[6,1])
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM error_reports')).rows),/owner|user/)
  assert.equal((await errors.fetch(new Request('https://x.example/api/errors',{method:'POST',body:'{}'}))).status,401)
})
test('one account cannot fill the database, other accounts are unaffected',async t=>{
  const {store}=memory(t)
  const before={...quota}
  Object.assign(quota,{projects:2,lessons:2})
  t.after(()=>Object.assign(quota,before))
  const record=c=>({project:c.repeat(24),readMemory:true,trials:[{at:Date.now()-1000,passed:1,total:1}]})
  await store.sync('alice',record('a'));await store.sync('alice',record('b'))
  await assert.rejects(store.sync('alice',record('c')),/quota_exceeded/)
  await store.sync('alice',record('a'))
  await store.sync('bob',record('c'))
  const lesson=n=>({user_id:'alice',workspace_path:'p',pattern:'p'+n,instruction:'x',success:true,uses:1,updated_at:new Date().toISOString()})
  await store.saveLessons([lesson(1)])
  await assert.rejects(store.saveLessons([lesson(2),lesson(3)]),/quota_exceeded/)
})
