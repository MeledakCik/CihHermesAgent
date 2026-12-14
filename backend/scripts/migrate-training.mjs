import {archive} from '../.build/lib/training.js'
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
    const example={id:createHash('sha256').update(user).digest('hex'),text:'cek file',action:'steps',steps:['project.files'],ok:true,source:'local',at:Date.now()}
    assert.equal(await db.addExamples(user,[example]),0)
    await db.setConsent(user,true)
    assert.equal(await db.addExamples(user,[example]),1)
    await db.setConsent(user,false)
    assert.equal((await db.consent(user)).granted,false)
    assert.equal(await db.hit(user,'smoke',1,60000),0)
    assert.ok(await db.hit(user,'smoke',1,60000)>0)
    await db.listReports(1)
  }finally{await db.forgetLimits(user);await db.clearAll(user);await db.clearAll('other-'+user)}
  assert.equal((await db.sync(user,empty)).trials.length,0)
  console.log('PASS: Turso encrypted results, tool stats and project memory, consent, request limits, isolated users and cleanup')
}
