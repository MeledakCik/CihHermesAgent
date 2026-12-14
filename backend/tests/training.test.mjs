import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {createClient} from '@libsql/client'
import {createArchive,validate} from '../.build/lib/training.js'
import handler from '../.build/api/training.js'
const project='a'.repeat(24)
const empty={project,trials:[],readMemory:true}
const stats={workflows:5,programs:3,uses:2,failures:0,reused:1,repairs:0}
const memory={version:1,at:Date.now(),revision:randomUUID(),traits:['Node.js'],sequences:['012']}
const record={...empty,stats,memory,trials:[{at:Date.now(),passed:14,total:16}]}
test('no raw text, project paths, malformed scores, disallowed sequence or supplied owner',()=>{
  assert.equal(validate(record),true)
  for(const extra of [{project:'C:/private'},{owner:'alice'},{prompt:'hello'},{readMemory:false},{memory:{...memory,traits:['secret']}},{memory:{...memory,sequences:['111']}},{stats:{...stats,file:'hi'}},{trials:[{at:1,passed:20,total:16}]}])assert.equal(validate({...record,...extra}),false)
})
test('isolated encrypted snapshots, monotonic memory, opt-out read, tamper detection and scoped delete',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  await store.sync('alice',record)
  await store.sync('alice',record)
  const row=await store.sync('alice',empty)
  assert.deepEqual(row.trials,record.trials)
  assert.deepEqual(row.stats,stats)
  assert.deepEqual(row.memory,memory)
  assert.equal((await store.sync('alice',{...empty,readMemory:false})).memory,undefined)
  assert.equal((await store.sync('bob',empty)).memory,undefined)
  assert.equal((await store.sync('alice',{...empty,project:'b'.repeat(24)})).memory,undefined)
  assert.deepEqual((await store.sync('alice',{...record,memory:{...memory,at:memory.at-50,traits:[]}})).memory,memory)
  const result=await db.execute('SELECT * FROM codebase_memory')
  assert.equal(result.rows.length,1)
  assert.doesNotMatch(JSON.stringify(result.rows),/alice|Node\.js|aaaaaaa|sequences/)
  await db.execute("UPDATE codebase_memory SET payload='tampered'")
  await assert.rejects(store.sync('alice',empty))
  await store.sync('bob',record)
  await store.clear('alice',project)
  assert.deepEqual((await store.sync('alice',empty)).trials,[])
  assert.deepEqual((await store.sync('bob',empty)).trials,record.trials)
})
test('training endpoint requires authentication for writes and deletion',async()=>{
  for(const method of ['POST','DELETE'])assert.equal((await handler.fetch(new Request('https://unit.example/',{method}))).status,401)
})
