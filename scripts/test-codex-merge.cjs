// Repairs taken over from the Codex work of December 2026.
const test=require('node:test'),assert=require('node:assert/strict')
const {asyncCatalog}=require('../electron/model-sources.cjs')
const {createToolRegistry,limits}=require('../electron/tool-registry.cjs')
const {cleanLine}=require('../electron/agent-terminal.cjs')

test('two questions for the model list share one check, and an error keeps the last good list',async()=>{
  let calls=0,at=100
  const get=asyncCatalog(async()=>{if(++calls>1)throw Error('timeout');return ['model']},()=>at)
  assert.deepEqual(await Promise.all([get(),get()]),[['model'],['model']])
  assert.equal(calls,1)
  at+=600001
  assert.deepEqual(await get(),['model'])
  assert.deepEqual(await get(),['model'])
  assert.equal(calls,2)
})
test('saved tool results stay small: old, oversized and surplus ones go, newest first kept',async()=>{
  let disk={}
  const registry=createToolRegistry({file:'x',readLocalJson:async()=>structuredClone(disk),writeLocalJson:async(_f,v)=>{disk=structuredClone(v)}})
  await registry.setInvocation('besar',{a:1},'x'.repeat(limits.entry+1),60000)
  assert.equal(await registry.getInvocation('besar',{a:1}),null)
  await registry.setInvocation('kecil',{a:1},'isi',60000)
  assert.equal(await registry.getInvocation('kecil',{a:1}),'isi')
  const row=Object.values(disk.invocations)[0]
  for(let i=0;i<600;i++)disk.invocations['lama'+i]={...row,createdAt:i,expires:Date.now()+60000}
  disk.invocations.basi={...row,expires:1}
  await registry.prune()
  assert.equal(Object.keys(disk.invocations).length,limits.count)
  assert.equal(disk.invocations.basi,undefined);assert.equal(disk.invocations.lama0,undefined);assert.ok(disk.invocations.lama599)
  assert.equal(await registry.getInvocation('kecil',{a:1}),'isi')
})
test('a very long terminal line is cut and a normal one stays',()=>{
  assert.equal(cleanLine('a b '.repeat(4000)),'[baris panjang dipotong]')
  assert.equal(cleanLine('Build selesai dalam 3 detik'),'Build selesai dalam 3 detik')
})
