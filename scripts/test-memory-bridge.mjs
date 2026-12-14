// Run after npm --prefix backend run build. All transports stay inside the process.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createClient } from '@libsql/client'
import training from '../electron/training.cjs'
import lab from '../electron/agent-lab.cjs'
import tools from '../electron/workspace-tools.cjs'
import {randomUUID} from 'node:crypto'

test('two devices use the backend handlers, overflow to real libSQL, and restore from primary after recovery',async t=>{
  process.env.SUPABASE_URL='https://unit.example'
  process.env.SUPABASE_PUBLISHABLE_KEY='mock'
  process.env.TURSO_DATABASE_URL='libsql://fixture.turso.io'
  process.env.TURSO_AUTH_TOKEN='mock'
  process.env.CIK_TRAINING_KEY=Buffer.alloc(32,4).toString('base64')
  const db=createClient({url:'file::memory:?cache=shared'})
  globalThis.testDb=db
  const hook=registerHooks({resolve(name,ctx,next){
    if(name==='@libsql/client/web'&&/\/lib\/(?:overflow|training)\.js$/.test(ctx.parentURL||''))
      return {url:'data:text/javascript,export const createClient=()=>globalThis.testDb',shortCircuit:true}
    return next(name,ctx)
  }})
  t.after(()=>{hook.deregister();db.close();delete globalThis.testDb})
  const owner=randomUUID(),primary=new Map()
  let full=true
  t.mock.method(globalThis,'fetch',async(input,init)=>{
    const req=new Request(input,init),u=new URL(req.url)
    assert.equal(u.hostname,'unit.example')
    assert.equal(req.headers.get('authorization'),'Bearer test')
    if(u.pathname==='/auth/v1/user')return Response.json({id:owner,aud:'authenticated'})
    if(u.pathname.endsWith('/portal_profiles'))return Response.json([{user_id:owner,access_status:'active'}])
    assert.match(u.pathname,/cloud_lessons$/)
    if(req.method==='GET')return Response.json([...primary.values()])
    if(full)return Response.json({code:'53100',message:'disk full'},{status:500})
    for(const row of await req.json())primary.set(row.pattern,row)
    return new Response(null,{status:204})
  })
  const routes={training:(await import('../backend/.build/api/training.js')).default,me:(await import('../backend/.build/api/me.js')).default,lessons:(await import('../backend/.build/api/lessons.js')).default}
  function device(folder){
    let saved
    return training.createTraining({root:'unit',serialize:f=>f(),read:async(_,base)=>structuredClone(saved||base),
      write:async(_,data)=>{saved=structuredClone(data)},request:(url,init)=>routes[new URL(url).pathname.split('/').pop()].fetch(new Request(url,init))
    })(folder,owner)
  }
  const a=device('one'),b=device('two')
  const steps=['project.files','project.tests']
  await b.action('link',(await a.snapshot()).key)
  await a.action('shareMemory',true)
  await b.action('shareMemory',true)
  assert.ok(await a.learnRead(steps))
  await lab.fixture(null,async({folder})=>{
    const data=await tools.workflow(steps,{folder})
    await a.rememberRead(data)
    await a.rememberRead(data)
  })
  await a.practiceAgent(new AbortController().signal,()=>{})
  await a.editNotes(notes=>notes.push({text:'PrivateNoteSentinel',time:Date.now()}))
  await a.sync('test')
  assert.equal((await a.snapshot()).archiveStatus,'ready')
  assert.equal((await a.snapshot()).archiveTrials,1)
  for(const table of ['codebase_memory','training_results','tool_stats']){
    const result=await db.execute('SELECT * FROM '+table)
    assert.equal(result.rows.length,1)
    assert.doesNotMatch(JSON.stringify(result.rows),/PrivateNoteSentinel|Node\.js|Skrip aplikasi/)
  }
  assert.equal((await a.snapshot()).status,'turso')
  assert.equal((await db.execute('select count(*) as n from training_overflow')).rows[0].n,2)
  await b.sync('test')
  assert.equal((await b.snapshot()).archiveTrials,1)
  const {rows}=await b.snapshot()
  assert.equal(rows.length,1)
  assert.equal(rows[0].decision,'pending')
  assert.equal((await b.memory()).last,null)
  await b.action('active',rows[0].id)
  assert.equal((await b.memory()).frequent.count,2)
  full=false
  await a.action('forgetMemory',a.scope)
  await a.sync('test')
  assert.equal((await a.snapshot()).status,'supabase')
  assert.equal(primary.size,1)
  await b.sync('test')
  assert.equal((await b.memory()).frequent,null)
  await a.practiceAgent(new AbortController().signal,()=>{})
  await a.sync('test')
  assert.equal((await a.snapshot()).archiveTrials,2)
  await a.action('cloud',false)
  await a.practiceAgent(new AbortController().signal,()=>{})
  await a.sync('test')
  assert.equal((await a.snapshot()).archiveTrials,2)
  assert.equal((await b.snapshot()).rows[0].decision,'active')
})
