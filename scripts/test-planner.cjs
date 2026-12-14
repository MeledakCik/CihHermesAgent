const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {planIntent,cleanRows,history,pause,runPlan}=require('../electron/planner.cjs')
const {createTraining}=require('../electron/training.cjs')
const {runNative,nativeIntent}=require('../electron/native-control.cjs')
const ctx=()=>{
  const controller=new AbortController()
  const events=[],steps=[],records=[]
  const context={id:randomUUID(),events,steps,records,controller,signal:controller.signal,agent:true,valid:()=>true,smart:true,emit:event=>events.push(event),
    execute:async s=>{steps.push(s.key);return {text:s.key}},learning:{observe:async()=>{},planHistory:async()=>null,recordPlan:async(keys,failed)=>records.push({keys,failed})}}
  return context
}
test('route goals, ordered commands, literal punctuation and sensitive plans without partial execution',()=>{
  assert.deepEqual(planIntent('cek kesiapan proyek').steps.map(s=>s.key),['project.files','project.scripts','cli.versions'])
  assert.deepEqual(planIntent('Uji proyek sebelum rilis').steps.map(s=>s.key),['check','test','build'])
  assert.deepEqual(planIntent('Pilih tab 2 di Chrome lalu lihat kontrol di Chrome').steps.map(s=>s.key),['chromeTab','chromeList'])
  const privatePlan=planIntent('ketik "coba, lalu lihat; ok" di Notepad kemudian cek cli')
  assert.equal(privatePlan.steps[0].native.content,'coba, lalu lihat; ok')
  assert.equal(privatePlan.masked,true)
  assert.ok(planIntent('daftar file lalu rm -rf demo').error)
  assert.ok(planIntent('cek cli lalu ketik "demo" di Chrome lalu perintah bebas').masked)
  assert.ok(planIntent(Array(8).fill('cek cli').join(' lalu ')).error)
  assert.equal(planIntent('buat tool kombinasi => daftar file lalu cek cli'),null)
  assert.equal(planIntent('ketik "lihat lalu jalan" di notepad'),null)
  assert.equal(planIntent('jelaskan tujuan lalu berikan contoh'),null)
})
test('plan mode never acts and state serialization only uses trusted labels',async()=>{
  const context=ctx()
  context.agent=false
  const intent=planIntent('ketik "contoh pribadi" di Notepad lalu cek cli')
  await runPlan(intent,context)
  assert.equal(context.steps.length+context.records.length,0)
  assert.doesNotMatch(JSON.stringify(context.events),/contoh pribadi/)
  const rows=cleanRows([{key:'windowsClick',label:'raw name',state:'active'},{key:'check',state:'pending'}],true)
  assert.equal(rows[0].state,'stopped')
  assert.equal(rows[0].label,'Klik di Windows')
})
test('incomplete typing commands are never split into an application name or passed to a provider',()=>{
  for(const text of ['ketik "contoh di Chrome lalu uji proyek','ketik “contoh" di Notepad lalu cek cli','ketik isi” di Chrome']){
    assert.match(nativeIntent(text).error,/kutip/)
    const plan=planIntent('cek cli lalu '+text)
    assert.match(plan.error,/kutip/)
    assert.ok(plan.masked)
    assert.doesNotMatch(JSON.stringify(plan),/contoh/)
  }
  assert.ok(planIntent('pilih tab 2 di Chrome #123 lalu klik tombol Detail di Chrome #456').error)
  assert.equal(planIntent('cek cli lalu ketik “teks lalu tes” di Notepad').steps.at(-1).native.content,'teks lalu tes')
  assert.ok(planIntent('ketik '+ 'a'.repeat(6100)+' di Chrome').masked)
})
test('only unfinished, approved command types can populate a recovery draft',async()=>{
  const {recoveryDraft}=await import('../src/recovery.ts')
  const c=ctx()
  c.execute=async s=>{if(s.key==='test')throw Error('missing');return {text:'previous result'}}
  await assert.rejects(runPlan(planIntent('cek cli lalu npm test lalu build proyek'),c),/missing/)
  const state=c.events.at(-1)
  assert.equal(state.partial,'previous result')
  const draft=recoveryDraft(cleanRows(state.rows,true))
  assert.equal(draft,'npm run test lalu build proyek')
  assert.equal(planIntent(draft).steps[0].command.explicit,true)
  assert.equal(recoveryDraft([{key:'project.files',state:'pending'},{key:'test',state:'failed'}]),'daftar file lalu uji proyek')
  for(const key of ['shopCreate','chromeClick','windowsType','browser.summary','__proto__']){
    assert.equal(recoveryDraft([{key,state:'done'},...state.rows]),'')
  }
})
test('pause, resume, abort and refusal never replay an earlier step',async()=>{
  const plan=planIntent('cek cli lalu uji proyek')
  for(const op of ['abort','resume','decline']){
    const c=ctx()
    c.execute=async s=>{
      c.steps.push(s.key)
      if(c.steps.length===1){
        if(op==='decline')return {text:'cancel',stop:true}
        assert.equal(pause(c.id,true),true)
        setImmediate(()=>op==='abort'?c.controller.abort():pause(c.id,false))
      }
      return {text:'ok'}
    }
    if(op==='abort')await assert.rejects(runPlan(plan,c),{name:'AbortError'})
    else await runPlan(plan,c)
    if(op==='abort'){
      assert.equal(c.events.at(-1).partial,'ok')
      assert.deepEqual(c.events.at(-1).rows.map(r=>r.state),['done','stopped'])
    }
    assert.equal(c.steps.length,op==='resume'?2:1)
    assert.equal(c.records.length,op==='resume'?1:0)
    assert.equal(pause(c.id,false),false)
  }
})
test('failure teaches preflight, preserves the order of explicit steps, and stays local to the workspace',async()=>{
  const store=new Map()
  const open=createTraining({root:process.cwd(),read:async(k,d)=>structuredClone(store.get(k)||d),write:async(k,v)=>store.set(k,v),serialize:f=>f()})
  const c=ctx()
  c.learning=open('a','one')
  const plan=planIntent('daftar file lalu uji proyek lalu build proyek')
  c.execute=async s=>{c.steps.push(s.key);if(s.key==='test')throw Error('failed');return {text:'ok'}}
  await assert.rejects(runPlan(plan,c),/failed/)
  assert.deepEqual(c.steps,['project.files','test'])
  assert.deepEqual(c.events.at(-1).rows.map(r=>r.state),['done','failed','pending'])
  c.preflight=async s=>{assert.equal(s.key,'test');throw Error('missing script')}
  await assert.rejects(runPlan(plan,c),/missing script/)
  assert.equal(c.steps.length,2)
  assert.equal((await c.learning.snapshot()).plans.total,2)
  c.preflight=async s=>{assert.equal(s.key,'test')}
  c.execute=async s=>{c.steps.push(s.key);return {text:'ok'}}
  await runPlan(plan,c)
  assert.deepEqual(c.steps.slice(2),['project.files','test','build'])
  assert.equal((await open('b','one').snapshot()).plans.total,0)
  assert.equal((await open('a','two').snapshot()).plans.total,0)
  assert.equal(history([{keys:['chromeClick','untrusted'],failed:-1}]).total,0)
  await c.learning.action('resetAdaptive',c.learning.scope)
  await c.learning.action('enabled',false)
  await c.learning.recordPlan(['test','build'],-1)
  assert.equal((await c.learning.snapshot()).plans.total,0)
})
test('changed window between two steps blocks the second review', {skip:process.platform!=='win32'},async()=>{
  const c=ctx()
  let count=0
  const intent=planIntent('klik tombol Tes di Chrome lalu klik tombol Detail di Chrome')
  const targets=new Map()
  const mock={...c,targets,activity(){},update(){},outcome:async()=>{},ask:async()=>{count++;return true},
    connect:query=>({inspect:async()=>({review:true,stamp:query.label,handle:123,label:query.label}),apply:async()=>({sent:true,verified:true}),close(){}})}
  c.execute=async s=>({text:await runNative(s.native,mock)})
  await assert.rejects(runPlan(intent,c),/berubah/)
  assert.equal(count,1)
})
