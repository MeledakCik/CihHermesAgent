import {archive} from '../.build/lib/training.js'
import {base} from '../.build/lib/base.js'
import learned from '../.build/api/learned.js'
import shared from '../.build/api/shared.js'
import {catalog} from '../.build/lib/catalog.js'
import {randomBytes,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
if(process.env.VERCEL_ENV==='production'||process.argv.includes('--check')){
  const db=archive()
  if(!db)throw Error('Training database unavailable')
  const user='smoke-'+randomUUID(),project=randomBytes(12).toString('hex')
  const empty={project,trials:[],readMemory:true}
  const data={...empty,trials:[{at:Date.now(),passed:1,total:1}],memory:{version:1,revision:randomUUID(),at:Date.now(),traits:['Node.js'],sequences:['01']},stats:{workflows:1,programs:1,uses:1,failures:0,reused:0,repairs:0}}
  const knowledge={version:1,at:Date.now()-1000,revision:randomUUID(),outcomes:{build:[1,1]},routes:{},notes:[],gone:[]}
  await db.ready()
  await db.seedCatalog()
  await db.seedBase()
  const entries=new Set((await db.listBase()).map(row=>row.id))
  assert.ok(base.every(row=>entries.has(row.id)))
  console.log('Bantuan Turso: '+entries.size+' entri')
  try{
    await db.sync(user,{...data,knowledge})
    const got=await db.sync(user,empty)
    assert.deepEqual(got.trials,data.trials)
    assert.deepEqual(got.stats,data.stats)
    assert.deepEqual(got.memory,data.memory)
    assert.deepEqual(got.knowledge.outcomes,knowledge.outcomes)
    const other=await db.sync('other-'+user,empty)
    assert.equal(other.trials.length,0)
    assert.equal(other.knowledge,undefined)
    const saved={id:randomUUID(),kind:'program',name:'uji',source:'Pengguna',version:1,uses:1,passed:1,failed:0,last:Date.now(),active:true,definition:{program:{source:'files',filter:'all',value:'',mode:'count',order:'asc'}}}
    await db.saveTools(user,{project,tools:[saved],results:[{tool:'file.read',runs:1,passed:1,last:Date.now()}],runs:[{kind:'tools',at:Date.now(),passed:1,total:1}],removed:[]})
    const kept=await db.listTools(user,project)
    assert.deepEqual(kept.tools[0].definition,saved.definition)
    assert.equal(kept.results.length+kept.runs.length,2)
    assert.equal((await db.listTools('other-'+user,project)).tools.length,0)
    const listed=new Set((await db.listCatalog()).map(t=>t.id))
    assert.ok(catalog.every(t=>listed.has(t.id)))
    console.log('Katalog Turso: '+listed.size+' tool')
    const example={id:createHash('sha256').update(user).digest('hex'),text:'cek file',action:'steps',steps:['project.files'],ok:true,source:'local',at:Date.now()}
    assert.equal(await db.addExamples(user,[example]),0)
    await db.setConsent(user,true)
    assert.equal(await db.addExamples(user,[example]),1)
    await db.setConsent(user,false)
    assert.equal((await db.consent(user)).granted,false)
    assert.equal(await db.hit(user,'smoke',1,60000),0)
    assert.ok(await db.hit(user,'smoke',1,60000)>0)
    await db.listReports(1)
    // Lessons through the real endpoint. Only the sign-in answer is made up, for the same throwaway accounts.
    const web=globalThis.fetch,lesson={id:createHash('sha256').update('lesson'+user).digest('hex'),at:Date.now()-1000,kind:'kalimat',said:'berisik banget ini',means:'kecilkan volume',taught:false}
    globalThis.fetch=async(input,init)=>{
      const url=new URL(input instanceof Request?input.url:String(input))
      if(url.origin!==new URL(process.env.SUPABASE_URL).origin)return web(input,init)
      const who=new Headers(input instanceof Request?input.headers:init?.headers).get('authorization').slice(7)
      return Response.json(url.pathname==='/auth/v1/user'?{id:JSON.parse(Buffer.from(who.split('.')[1],'base64url')).who,aud:'authenticated'}:[{access_status:'active'}])
    }
    // Only the shape is checked before the session service, which is the made-up answer above.
    const part=value=>Buffer.from(JSON.stringify(value)).toString('base64url')
    const tokenOf=who=>part({alg:'ES256'})+'.'+part({sub:randomUUID(),exp:Math.floor(Date.now()/1000)+600,who})+'.c2ln'
    try{
      const send=async(who,rows)=>{
        const res=await learned.fetch(new Request('https://smoke.example/api/learned',{method:'POST',headers:{authorization:'Bearer '+tokenOf(who)},body:JSON.stringify({rows})}))
        assert.equal(res.status,200)
        return (await res.json()).data.rows
      }
      assert.deepEqual(await send(user,[lesson]),[lesson])
      assert.deepEqual(await send('other-'+user,[]),[])
      const gone={id:lesson.id,at:lesson.at+1,gone:true}
      assert.deepEqual(await send(user,[gone]),[gone])
      console.log('PASS: learned lessons saved, isolated and withdrawn')
      const share=async(who,body)=>{
        const res=await shared.fetch(new Request('https://smoke.example/api/shared',{method:body?'POST':'GET',headers:{authorization:'Bearer '+tokenOf(who)},body:body&&JSON.stringify(body)}))
        return {status:res.status,data:(await res.json()).data}
      }
      const votes={votes:[{words:['error','log'],steps:['it.log'],good:1,bad:0}]}
      assert.equal((await share(user)).data.on,null)
      assert.equal((await share(user,votes)).status,403)
      assert.equal((await share(user,{on:true})).status,200)
      assert.equal((await share(user,votes)).data.saved,1)
      assert.equal((await share(user,{votes:[{...votes.votes[0],text:'x'}]})).status,400)
      assert.equal((await share('other-'+user)).data.on,null)
      assert.equal((await share(user,{on:false})).status,200)
      assert.equal((await share(user)).data.on,false)
      console.log('PASS: shared patterns need the choice, refuse free text and are withdrawn')
    }finally{globalThis.fetch=web;await db.forgetLimits('other-'+user)}
  }finally{await db.forgetLimits(user);await db.clearAll(user);await db.clearAll('other-'+user);await db.forgetChoice(user)}
  assert.equal((await db.sync(user,empty)).trials.length,0)
  assert.equal((await db.learned(user,[])).length,0)
  console.log('PASS: Turso encrypted results, tool stats and project memory, saved tools, tool catalog, consent, request limits, isolated users and cleanup')
}
