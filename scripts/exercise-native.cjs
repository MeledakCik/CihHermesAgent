const assert=require('node:assert/strict')
const {practiceNative}=require('../electron/native-practice.cjs')
const controller=new AbortController()
practiceNative(controller.signal,label=>console.log(label)).then(results=>{
  console.log(results)
  assert.equal(results.length,4)
  assert.ok(results.every(row=>row.ok))
}).catch(err=>{console.error(err);process.exitCode=1})
