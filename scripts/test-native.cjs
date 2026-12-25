const {test}=require('node:test')
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const path=require('node:path')
const os=require('node:os')
const {nativeIntent,runNative}=require('../electron/native-control.cjs')
const {createTraining}=require('../electron/training.cjs')
const sample='Ketik "Catatan: ujian di kelas" di kolom Pesan di Chrome #145 situs contoh.id'
test('native commands target an explicit window and exact field without hijacking browser work or ordinary text',()=>{
  assert.deepEqual(nativeIntent(sample),{app:'chrome',action:'type',label:'Pesan',content:'Catatan: ujian di kelas',hwnd:145,host:'contoh.id'})
  assert.equal(nativeIntent('ketik di kolom Catatan di Chrome: Selamat pagi').content,'Selamat pagi')
  assert.equal(nativeIntent('ketik "Halo" di Notepad').app,'notepad')
  assert.equal(nativeIntent('klik tombol Detail di Chrome situs web.local').host,'web.local')
  assert.equal(nativeIntent('lihat kontrol di aplikasi VS Code').app,'Code')
  assert.equal(nativeIntent('lihat kontrol di Google Chrome #24').hwnd,24)
  assert.equal(nativeIntent('ketik "browser kerja" di notepad').content,'browser kerja')
  for(const s of ['lihat tombol','klik tombol Detail di browser kerja','tulis artikel di blog','buka CMD','lihat tombol di tab aktif'])assert.equal(nativeIntent(s),null,s)
})
test('malformed typing and credentials cannot fall back to model or send keys',()=>{
  for(const text of ['ketik halo','ketik "a\nb" di Notepad','ketik "Halo" di Chrome #0','ketik "otp 1234" di Notepad','ketik "ok" di kolom Password di Chrome','ketik '+'x'.repeat(5000)+' di Chrome'])assert.ok(nativeIntent(text).error,text.slice(0,80))
})
function setup(){
  const events=[],ops=[],outcomes=[],writes=[],controller=new AbortController()
  const ctx={agent:true,signal:controller.signal,activity(){},update:op=>ops.push(op),ask:async op=>{ops.push(op);return true},outcome:async(...args)=>outcomes.push(args),
    response:{review:true,host:'contoh.id',handle:145,label:'Pesan'},result:{sent:true,verified:true},
    connect(query){
      events.push(query)
      return {inspect:async()=>ctx.response,apply:async s=>{writes.push(s);return ctx.result},close(){events.push('closed')}}
    }}
  return {ctx,events,ops,outcomes,writes,controller}
}
const options={skip:process.platform!=='win32'}
test('Chrome site is activated before control inspection and a mismatch blocks the action',options,async()=>{
  const {ctx,writes,events}=setup()
  ctx.check=async(target,op)=>{assert.equal(op,'focus-site');assert.equal(target.address,'https://contoh.id');return 'changed'}
  await assert.rejects(runNative(nativeIntent('klik tombol Detail di Chrome situs contoh.id'),ctx),/berubah/)
  assert.equal(events.length,0)
  assert.equal(writes.length,0)
})
test('only send reviewed content once over the existing channel after approval',options,async()=>{
  const {ctx,events,ops,outcomes,writes}=setup()
  const markers=[]
  ctx.response.point={x:150,y:225}
  ctx.point=(point,physical)=>markers.push([point,physical])
  assert.match(await runNative(nativeIntent(sample),ctx),/terverifikasi/)
  assert.deepEqual(markers,[[{x:150,y:225},true]])
  assert.doesNotMatch(JSON.stringify(ops),/150|225/)
  assert.deepEqual(writes,['Catatan: ujian di kelas'])
  assert.equal(ops[0].detail,writes[0])
  assert.equal(events.length,2)
  assert.doesNotMatch(JSON.stringify([events,outcomes]),/ujian/)
  assert.deepEqual(outcomes,[['chromeType',true]])
})
test('full access skips routine desktop approval but still respects native safety blocks',options,async()=>{
  const {ctx,writes,ops,events}=setup()
  ctx.fullAccess=true
  ctx.ask=async()=>assert.fail('routine approval should be skipped in full access')
  assert.match(await runNative(nativeIntent(sample),ctx),/terverifikasi/)
  assert.deepEqual(writes,['Catatan: ujian di kelas'])
  assert.equal(ops.length,0)
  ctx.response={error:'unsafe'}
  const before=events.length,approvals=[]
  ctx.ask=async card=>{approvals.push(card);return true}
  ctx.connect=query=>{
    events.push(query)
    return {inspect:async()=>query.allowRisky?{review:true,host:'contoh.id',handle:145,label:'Simpan'}:{error:'unsafe'},apply:async action=>{writes.push(action);return {sent:true,verified:true}},close(){}}
  }
  assert.match(await runNative(nativeIntent('klik tombol Simpan di Chrome'),ctx),/Klik dilakukan sekali/)
  assert.equal(approvals.length,1)
  assert.match(approvals[0].info,/ditandai berisiko/)
  assert.equal(events.at(-1).allowRisky,true)
  assert.deepEqual(writes,['Catatan: ujian di kelas','click'])
})
test('plan, cancellation, rejection and occupied field have zero writes',options,async()=>{
  const {ctx,writes,events,controller}=setup()
  ctx.agent=false
  await assert.rejects(runNative(nativeIntent(sample),ctx),/mode Agent/)
  assert.equal(events.length,0)
  ctx.agent=true
  ctx.ask=async()=>false
  assert.match(await runNative(nativeIntent(sample),ctx),/dibatalkan/)
  ctx.response={error:'occupied'}
  await assert.rejects(runNative(nativeIntent(sample),ctx),/sudah berisi/)
  ctx.response={error:'duplicate'}
  await assert.rejects(runNative(nativeIntent(sample),ctx),/lebih dari satu/)
  ctx.response={review:true,label:'Pesan',handle:145}
  ctx.ask=async()=>{controller.abort();return true}
  await assert.rejects(runNative(nativeIntent(sample),ctx),{name:'AbortError'})
  assert.equal(writes.length,0)
  assert.equal(events.at(-1),'closed')
})
test('no click replay on changed identity or missing evidence',options,async()=>{
  const {ctx,writes,outcomes}=setup()
  const intent=nativeIntent('klik tombol Detail di Chrome')
  ctx.result={error:'changed'}
  await assert.rejects(runNative(intent,ctx),/berubah/)
  ctx.result={sent:true,verified:false}
  assert.match(await runNative(intent,ctx),/Jadi tidak kuulang/)
  assert.deepEqual(writes,['click','click'])
  assert.deepEqual(outcomes,[['chromeClick',false],['chromeClick',false]])
})
test('ambiguous controls have no shortcut, approved targets remain scoped to the same handle and site',options,async()=>{
  const {ctx,ops,writes}=setup()
  ctx.response={handle:145,host:'contoh.id',items:[{kind:'type',label:'Catatan'},{kind:'click',label:'Cari'},{kind:'click',label:'Cari'}]}
  await runNative(nativeIntent('lihat kontrol di Chrome'),ctx)
  assert.deepEqual(ops[0].controls.map(c=>c.draft),['Ketik "" di kolom “Catatan” di Chrome #145 situs contoh.id','',''])
  ctx.response={error:'windows',windows:[{handle:13},{handle:14}]}
  assert.match(await runNative(nativeIntent(sample),ctx),/beberapa jendela/)
  assert.equal(writes.length,0)
})
test('native training prioritizes failure per project, skips unattempted tasks and never stores payloads',async()=>{
  const root=path.join(os.tmpdir(),randomUUID()),store=new Map()
  const open=()=>createTraining({root,read:async(k,d)=>structuredClone(store.get(k)||d),write:async(k,v)=>store.set(k,v),serialize:fn=>fn()})
  const session=open()('a','owner')
  await session.recordNative([{key:'chromeType',ok:false,issue:'private data'},{key:'windowsType',ok:true},{key:'chromeClick',skipped:true,ok:false},{key:'test',ok:true}])
  assert.doesNotMatch(JSON.stringify([...store.values()]),/private data/)
  const later=open()('a','owner')
  assert.deepEqual(await later.nativePlan(),['chrome','windows'])
  assert.deepEqual(await open()('b','owner').nativePlan(),['windows','chrome'])
  assert.equal((await later.snapshot()).adaptive.total,2)
  await later.action('enabled',false)
  assert.equal(await later.recordNative([{key:'chromeType',ok:true}]),false)
  assert.deepEqual(await later.nativePlan(),['windows','chrome'])
  assert.equal((await later.snapshot()).adaptive.total,2)
})
