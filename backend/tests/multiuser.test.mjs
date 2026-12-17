// Many accounts at once on one database: nobody reads, overwrites, limits or deletes another account's data.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {createClient} from '@libsql/client'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// A real file per test, so parallel writes go through SQLite's own locking.
function database(t){
  const dir=mkdtempSync(join(tmpdir(),'cik-multi-'))
  const db=createClient({url:'file:'+join(dir,'db.sqlite').replace(/\\/g,'/')})
  // Windows may hold the file a moment after close; a leftover temp file is not a failure.
  t.after(()=>{db.close();try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}})
  return db
}
import {createArchive} from '../.build/lib/training.js'

const project='c'.repeat(24),now=Date.now()
const users=Array.from({length:24},(_,i)=>'user-'+String(i).padStart(2,'0'))
const recordOf=i=>({project,readMemory:true,stats:{workflows:i,programs:1,uses:i,failures:0,reused:0,repairs:0},
  memory:{version:1,at:now+i,revision:randomUUID(),traits:['Node.js'],sequences:['012']},trials:[{at:now+i,passed:i%17,total:16+i%5}]})
const toolsOf=i=>({project,tools:[{id:String(i%10).repeat(64),kind:'program',name:'total js',source:'Pengguna',version:1,uses:i+1,passed:i+1,failed:0,last:now,active:true,
  definition:{program:{source:'files',filter:'suffix',value:'.js',mode:'count',order:'asc'}}}],results:[{tool:'file.read',runs:i+1,passed:i+1,last:now}],runs:[],removed:[]})

test('24 accounts syncing the same project key at the same time stay apart',async t=>{
  const db=database(t)
  const store=createArchive(db,randomBytes(32))
  const records=users.map((_,i)=>recordOf(i))
  // Every account writes twice in parallel, interleaved with the others.
  await Promise.all(users.flatMap((user,i)=>[store.sync(user,records[i]),store.sync(user,records[i])]))
  const back=await Promise.all(users.map(user=>store.sync(user,{project,readMemory:true,trials:[]})))
  back.forEach((row,i)=>{
    assert.deepEqual(row.stats,records[i].stats,users[i])
    assert.deepEqual(row.memory,records[i].memory,users[i])
    assert.deepEqual(row.trials,records[i].trials,users[i])
  })
  // The stored rows name no account and no memory content in plain text.
  const raw=JSON.stringify((await db.execute('SELECT * FROM codebase_memory')).rows)
  assert.doesNotMatch(raw,/user-\d\d|Node\.js/)
})

test('a payload moved to another account is refused, not read',async t=>{
  const db=database(t)
  const store=createArchive(db,randomBytes(32))
  await store.sync('alice',recordOf(1))
  await store.sync('bob',recordOf(2))
  const rows=(await db.execute('SELECT owner,payload FROM codebase_memory ORDER BY owner')).rows
  assert.equal(rows.length,2)
  await db.execute({sql:'UPDATE codebase_memory SET payload=? WHERE owner=?',args:[rows[0].payload,rows[1].owner]})
  const owners=rows.map(r=>r.owner)
  const victim=(await Promise.allSettled(['alice','bob'].map(u=>store.sync(u,{project,readMemory:true,trials:[]})))).map(r=>r.status)
  // Exactly the account whose row was overwritten fails; the other still reads its own data.
  assert.deepEqual(victim.sort(),['fulfilled','rejected'])
  assert.equal(new Set(owners).size,2)
})

test('saved tools, lessons, consent and limits are per account, and clearing one account leaves the rest',async t=>{
  const db=database(t)
  const store=createArchive(db,randomBytes(32))
  await Promise.all(users.slice(0,8).map((user,i)=>store.saveTools(user,toolsOf(i))))
  for(const [i,user] of users.slice(0,8).entries()){
    const mine=await store.listTools(user,project)
    assert.equal(mine.tools.length,1,user)
    assert.equal(mine.tools[0].uses,i+1,user)
  }
  await store.setConsent('user-00',true)
  assert.equal((await store.consent('user-01'))?.granted??false,false)
  for(let i=0;i<3;i++)await store.hit('user-00','training',3,60000,now)
  assert.equal(await store.hit('user-01','training',3,60000,now)>0,false,'another account is not limited by user-00')
  await store.clearAll('user-00')
  assert.equal((await store.listTools('user-00',project)).tools.length,0)
  assert.equal((await store.listTools('user-01',project)).tools.length,1)
  assert.deepEqual((await store.sync('user-01',{project,readMemory:true,trials:[]})).stats,undefined)
})
