// Short casual messages ("bro", "deym") are answered at once, and cik-base-v1 never starts the agent runtime.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {smallTalk}=require('../electron/recipes.cjs')
const {route}=require('./exercise-understanding.cjs')

test('calling out and reacting get a reply here, tasks that start the same way do not',()=>{
  for(const text of ['bro','deym','p','woi','bang','cik','yo bro','anjay','wkwkwk','hmm','keren','gila','bro?','oi oi','waduh','haha'])
    assert.ok(smallTalk(text,[],'Uji-Katalog',''),text)
  for(const text of ['bro tolong buka youtube','deym error lagi di build','tes','gila sih harga emas naik berapa','bang cek folder ini','p cek cuaca jakarta','hmm kenapa npm test gagal'])
    assert.equal(smallTalk(text,[],'Uji-Katalog',''),null,text)
  assert.equal(route('bro').got,'obrolan')
  assert.equal(route('deym').got,'obrolan')
  assert.match(smallTalk('bro',[{role:'assistant',text:'x'}],'X',''),/lanjut/)
})
test('a greeting never waits for a model, and the laptop model never falls back to the agent runtime',()=>{
  const main=fs.readFileSync(path.join(__dirname,'../electron/main.cjs'),'utf8')
  assert.match(main,/\n    if\(greeting\)\{\n      send\('provider','Cik Hermes lokal'\)/)
  assert.match(main,/if\(ownBrain&&\(!lane\|\|plainBrain\)\)\{lane='cik-lokal';laneWorks=false\}/)
  assert.match(main,/if\(error\.unsupported&&!cancelledRuns\.has\(requestId\)\)\{\n          if\(ownBrain\)plainBrain=true/)
})
test('error texts carry no raw ** marks',()=>{
  assert.doesNotMatch(require('../electron/base-brain.cjs').still,/\*\*/)
  assert.match(fs.readFileSync(path.join(__dirname,'../src/App.tsx'),'utf8'),/if \(!match\) return message\.replace\(\/\\\*\\\*/)
})
