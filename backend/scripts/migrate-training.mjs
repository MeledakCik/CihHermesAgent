import {archive} from '../.build/lib/training.js'
import {randomBytes,randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
if(process.env.VERCEL_ENV==='production'||process.argv.includes('--check')){
  const db=archive()
  if(!db)throw Error('Training database unavailable')
  const user='smoke-'+randomUUID(),project=randomBytes(12).toString('hex')
  const empty={project,trials:[],readMemory:true}
  const data={...empty,trials:[{at:Date.now(),passed:1,total:1}],memory:{version:1,revision:randomUUID(),at:Date.now(),traits:['Node.js'],sequences:['01']},stats:{workflows:1,programs:1,uses:1,failures:0,reused:0,repairs:0}}
  await db.ready()
  try{
    await db.sync(user,data)
    const got=await db.sync(user,empty)
    assert.deepEqual(got.trials,data.trials)
    assert.deepEqual(got.stats,data.stats)
    assert.deepEqual(got.memory,data.memory)
    assert.equal((await db.sync('other-'+user,empty)).trials.length,0)
  }finally{await db.clear(user,project)}
  assert.equal((await db.sync(user,empty)).trials.length,0)
  console.log('PASS: Turso encrypted results, tool stats and project memory, isolated users and cleanup')
}
