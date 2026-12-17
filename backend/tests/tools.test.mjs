import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {createClient} from '@libsql/client'
import {createArchive} from '../.build/lib/training.js'
import {validToolSet} from '../.build/lib/tools.js'
import {catalog} from '../.build/lib/catalog.js'
import handler from '../.build/api/tools.js'
import baseHandler from '../.build/api/base.js'
import {base} from '../.build/lib/base.js'
import {merge} from '../.build/api/base.js'
const project='a'.repeat(24),now=Date.now()
const rule={id:'b'.repeat(64),kind:'program',name:'total js',source:'Pengguna',version:1,uses:2,passed:2,failed:0,last:now,active:true,
  definition:{program:{source:'files',filter:'suffix',value:'.js',mode:'count',order:'asc'}}}
const set={project,tools:[rule],results:[{tool:'file.read',runs:3,passed:2,last:now}],runs:[{kind:'tools',at:now,passed:9,total:9}],removed:[]}
test('tool saves refuse private words, paths, unknown tools and extra fields',()=>{
  assert.equal(validToolSet(set),true)
  const tool=extra=>({...set,tools:[{...rule,...extra}]})
  for(const bad of [{...set,owner:'alice'},{...set,project:'C:/x'},tool({name:'email a@b.id'}),tool({name:'C:\\Users\\x'}),tool({definition:{program:{...rule.definition.program,filter:'contains',value:'klien'}}}),
    {...set,results:[{tool:'asing',runs:1,passed:1,last:now}]},{...set,results:[{tool:'file.read',runs:1,passed:2,last:now}]},{...set,tools:[rule,rule]}])assert.equal(validToolSet(bad),false)
})
test('saved tools are encrypted, kept per owner and cleared with the rest',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  await store.saveTools('alice',set)
  await store.saveTools('alice',set)
  const mine=await store.listTools('alice',project)
  assert.equal(mine.tools.length,1)
  assert.equal(mine.tools[0].name,'total js')
  assert.equal(mine.runs.length,1)
  assert.deepEqual((await store.listTools('bob',project)).tools,[])
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM saved_tools')).rows),/alice|total js|aaaaaaaa/)
  await store.saveTools('alice',{...set,tools:[],removed:[rule.id]})
  assert.deepEqual((await store.listTools('alice',project)).tools,[])
  await store.saveTools('alice',set)
  await store.clear('alice',project)
  const left=await store.listTools('alice',project)
  assert.deepEqual([left.tools,left.results,left.runs],[[],[],[]])
  await store.seedCatalog()
  assert.equal((await store.listCatalog()).length,catalog.length)
  await db.execute("UPDATE tool_catalog SET enabled=0 WHERE id='shell.run'")
  await store.seedCatalog()
  assert.deepEqual((await store.listCatalog()).filter(r=>!r.enabled).map(r=>r.id),['shell.run'])
})
test('the base knowledge is filled once, keeps edits and works when one database is away',async t=>{
  const db=createClient({url:'file::memory:'})
  t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32))
  await store.seedBase()
  assert.equal((await store.listBase()).length,base.length)
  await db.execute("UPDATE base_knowledge SET answer='Baru.',enabled=0 WHERE id='privasi'")
  await store.seedBase()
  const there=await store.listBase(),row=there.find(r=>r.id==='privasi')
  assert.deepEqual([row.answer,row.enabled],['Baru.',false])
  const here=[{...row,answer:'Supabase.',enabled:true}]
  assert.deepEqual(merge(here,there).filter(r=>r.id==='privasi').map(r=>[r.answer,r.enabled]),[['Supabase.',false]])
  assert.equal(merge([],there).length,base.length)
  const url='https://unit.example/api/base'
  for(const [method,status] of [['OPTIONS',204],['GET',401],['POST',405]]){
    assert.equal((await baseHandler.fetch(new Request(url,{method}))).status,status)
  }
})
test('tool saves need a signed-in account',async()=>{
  for(const method of ['GET','POST'])assert.equal((await handler.fetch(new Request('https://unit.example/',{method}))).status,401)
})
