// Stability: a damaged local file is set aside instead of blocking the app on every start.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {readOrSetAside}=require('../electron/local-json.cjs')

test('damaged, missing and good local files',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cik-json-'))
  t.after(()=>fs.rm(dir,{recursive:true,force:true}))
  const file=path.join(dir,'settings.json'),decode=async c=>c.toString('utf8')
  assert.deepEqual(await readOrSetAside({fs,filePath:file,fallback:{a:1},decode}),{a:1})
  await fs.writeFile(file,'{"b":2}')
  assert.deepEqual(await readOrSetAside({fs,filePath:file,fallback:{},decode}),{b:2})
  await fs.writeFile(file,'{"b":2')
  const aside=[]
  assert.deepEqual(await readOrSetAside({fs,filePath:file,fallback:{fresh:true},decode,onSetAside:n=>aside.push(n)}),{fresh:true})
  const names=await fs.readdir(dir)
  assert.equal(aside.length,1)
  assert.ok(names.includes(aside[0])&&!names.includes('settings.json'),'kept aside, not deleted')
  assert.equal(await fs.readFile(path.join(dir,aside[0]),'utf8'),'{"b":2')
  // A key for another Windows account fails the same way.
  await fs.writeFile(file,'x')
  assert.deepEqual(await readOrSetAside({fs,filePath:file,fallback:[],decode:async()=>{throw Error('decrypt')}}),[])
})
