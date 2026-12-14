import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {createClient} from '@libsql/client'
import {createArchive,validate,consentVersion} from '../.build/lib/training.js'
import {validExample,validKnowledge} from '../.build/lib/knowledge.js'
import consent from '../.build/api/consent.js'

const project='c'.repeat(24),at=Date.now()-5000
const note=(text,time=at)=>({id:randomUUID(),text,time})
const base=(extra={})=>({version:1,at,revision:randomUUID(),outcomes:{},routes:{},notes:[],gone:[],...extra})
const profile={languages:[['TypeScript',12]],stack:['react','vite'],scripts:['build','test'],layout:['src'],managers:['npm'],tests:3,size:'small'}
const record=knowledge=>({project,trials:[],readMemory:true,...(knowledge?{knowledge}:{})})
const example=(text,extra={})=>({id:createHash('sha256').update(text).digest('hex'),text,action:'steps',steps:['project.files'],ok:true,source:'codex',at,...extra})

test('knowledge only accepts the public vocabulary',()=>{
  assert.equal(validKnowledge(base({profile,outcomes:{build:[2,3]},routes:{'deep/codex':[1,1]}})),true)
  for(const bad of [{profile:{...profile,stack:['my-private-lib']}},{profile:{...profile,path:'C:/x'}},{profile:{...profile,languages:[['TypeScript',-1]]}},
    {outcomes:{build:[4,3]}},{outcomes:{'npm run secret':[1,1]}},{routes:{'deep/other':[1,1]}},{code:'x'},{gone:['1']},{notes:[{id:'x',text:'hello',time:at}]}])
    assert.equal(validKnowledge(base(bad)),false,JSON.stringify(bad))
  assert.equal(validate({...record(base()),readMemory:false}),false)
})
test('devices keep each other\'s notes, deletions win and private notes are dropped',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  const one=note('Pakai PostgreSQL untuk data utama'),two=note('Warna utama biru',at+1)
  const first=(await store.sync('alice',record(base({profile,notes:[one],outcomes:{build:[1,1]}})))).knowledge
  const second=(await store.sync('alice',record(base({at:at-100,notes:[two,note('password admin adalah kucing'),note('hubungi budi@contoh.id')],outcomes:{build:[4,5]}})))).knowledge
  assert.deepEqual(second.notes.map(n=>n.text),['Warna utama biru','Pakai PostgreSQL untuk data utama'])
  assert.deepEqual(second.outcomes.build,[4,5])
  assert.deepEqual(second.profile,profile)
  assert.ok(second.at>first.at)
  // Sending the merged copy back does not create endless revisions.
  assert.equal((await store.sync('alice',record(second))).knowledge.revision,second.revision)
  const third=(await store.sync('alice',record(base({at:second.at+5,gone:[one.id]})))).knowledge
  assert.deepEqual(third.notes.map(n=>n.id),[two.id])
  assert.deepEqual((await store.sync('alice',record(base({notes:[one]})))).knowledge.notes.map(n=>n.id),[two.id])
  assert.equal((await store.sync('bob',record())).knowledge,undefined)
  assert.equal((await store.sync('alice',{...record(),readMemory:false})).knowledge,undefined)
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM project_knowledge')).rows),/PostgreSQL|alice|react/)
})
test('examples need current consent and disappear when it is withdrawn',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  assert.equal((await store.consent('alice')).granted,false)
  assert.equal(await store.addExamples('alice',[example('cek file')]),0)
  await store.setConsent('alice',true)
  assert.equal(await store.addExamples('alice',[example('cek file'),example('hitung file js',{action:'program',steps:undefined,program:{source:'files',filter:'suffix',value:'.js',mode:'count',order:'asc'}})]),2)
  assert.equal(await store.addExamples('alice',[example('cek file')]),0)
  await store.setConsent('bob',true)
  await store.addExamples('bob',[example('cek file')])
  const rows=await store.exportExamples()
  assert.equal(rows.length,2)
  assert.doesNotMatch(JSON.stringify(rows),/alice|bob|owner|"at"|source":"codex/)
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM training_examples')).rows),/alice|cek file/)
  await store.setConsent('alice',false)
  assert.equal((await store.exportExamples()).length,1)
  await db.execute("UPDATE training_consent SET version='old'")
  assert.equal((await store.consent('bob')).granted,false)
  assert.equal((await store.exportExamples()).length,0)
  for(const bad of [{text:'token saya abc'},{text:'buka www.contoh.id'},{text:'telepon 0812 3456 7890'},{steps:['rm -rf']},{extra:1},{steps:undefined,action:'program',program:{source:'files',filter:'suffix',value:'budi',mode:'list',order:'asc'}}])
    assert.equal(validExample({...example('cek file'),...bad}),false,JSON.stringify(bad))
})
test('lessons are encrypted in Turso and account deletion clears everything for that account only',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  const row={user_id:'alice',workspace_path:'p',pattern:'s',instruction:'halo',uses:1,success:true,updated_at:'2026-01-01T00:00:00.000Z'}
  await store.saveLessons([row,{...row,user_id:'bob'},{...row,workspace_path:'q'}])
  await store.saveLessons([{...row,uses:2,updated_at:'2026-02-01T00:00:00.000Z'}])
  await store.saveLessons([row])
  assert.equal((await store.listLessons('alice','p'))[0].uses,2)
  assert.equal((await store.listLessons('alice',null)).length,2)
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM training_lessons')).rows),/alice|halo/)
  await store.removeLessons('alice','q','s')
  assert.equal((await store.listLessons('alice',null)).length,1)
  await store.sync('alice',record(base({profile})))
  await store.setConsent('alice',true)
  await store.clearAll('alice')
  assert.equal((await store.listLessons('alice',null)).length,0)
  assert.equal((await store.sync('alice',record())).knowledge,undefined)
  assert.equal((await store.consent('alice')).at,0)
  assert.equal((await store.listLessons('bob','p')).length,1)
})
test('consent endpoint refuses anonymous requests',async()=>{
  assert.match(consentVersion,/^\d{4}-\d\d-\d\d$/)
  for(const method of ['GET','POST','PUT'])assert.equal((await consent.fetch(new Request('https://unit.example/',{method}))).status,401)
})
