import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@libsql/client'
import {createOverflow,capacityFailure,mergeLessons} from '../.build/lib/overflow.js'

test('capacity only, per-user Turso reads, retries, recovery and deletion',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createOverflow(db)
  for(const code of ['53100','25006','53400']) assert.equal(capacityFailure({code}),true)
  for(const code of ['42501','401','403','23505']) assert.equal(capacityFailure({code}),false)
  const row={user_id:'alice',workspace_path:'p',pattern:'s',instruction:'hello',uses:1,success:true,updated_at:'2026-01-01T00:00:00Z'}
  await store.save([row,{...row,user_id:'bob'},{...row,workspace_path:'other'}])
  await store.save([{...row,uses:2,updated_at:'2026-02-01T00:00:00Z'}])
  await store.save([row])
  const rows=await store.list('alice','p')
  assert.equal(rows.length,1)
  assert.equal(mergeLessons([row],rows)[0].uses,2)
  assert.equal(mergeLessons([{...row,updated_at:'2026-03-01T00:00:00Z'}],rows)[0].uses,1)
  await store.remove('alice','p','s')
  assert.equal((await store.list('alice','p')).length,0)
  assert.equal((await store.list('bob','p')).length,1)
})
