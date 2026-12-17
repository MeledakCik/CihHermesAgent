const test=require('node:test')
const assert=require('node:assert/strict')
const {replyMode}=require('../electron/reply-mode.cjs')
const {route}=require('./exercise-understanding.cjs')
const phone=require('../electron/phone-agent.cjs')
const {createTraining}=require('../electron/training.cjs')
const {goal}=require('../electron/computer-agent.cjs')

test('drafts and how-to questions cannot use message, device or process tools',()=>{
  for(const sentence of ['Tolong bikin balasan WhatsApp untuk rekan tim','bantu bales WA teman, draf saja','tolong tulis email izin sakit','jangan kirim, susun pesan WA untuk adik']){
    assert.equal(replyMode(sentence),'draft',sentence)
    assert.equal(goal(sentence),null)
    assert.equal(route(sentence).got,'obrolan')
  }
  for(const sentence of ['gimana cara paksa tutup aplikasi','gimana cara menghapus chat WA','cara hapus aplikasi gimana?']){
    assert.equal(replyMode(sentence),'explain',sentence)
    assert.equal(goal(sentence),null)
    assert.ok(['obrolan','dasar'].includes(route(sentence).got))
  }
  for(const sentence of ['kirim WA ke ibu','buat pesan lalu kirim ke WA','lihat chat di telegram','buka WhatsApp lalu baca pesan','buat aplikasi chat','buat email dari file ini','cek berita terbaru'])assert.equal(replyMode(sentence),'',sentence)
})

test('battery uses the selected phone only, checks consent and never reads the screen',async()=>{
  const calls=[]
  const adb={devices:async()=>['one','two'].map(serial=>({state:'device',serial})),shell:async(id,command)=>{
    calls.push([id,command])
    return 'status: 3\r\n  level: 81\r\n  scale: 100\r\n'
  }}
  const options={adb,ask:async()=>true,signal:new AbortController().signal}
  assert.equal(phone.goal('cek baterai HP')?.battery,true)
  assert.equal(phone.goal('berapa baterai laptop?'),null)
  assert.ok(!phone.goal('cek baterai hp lalu buka kamera')?.battery)
  await assert.rejects(phone.battery(options),/Pilih HP/)
  await assert.rejects(phone.battery({...options,preferred:'absent'}),/Pilih HP/)
  options.preferred='two'
  assert.match(await phone.battery({...options,ask:async()=>false}),/dibatalkan/)
  assert.deepEqual(calls,[])
  assert.match(await phone.battery(options),/81%/)
  assert.deepEqual(calls,[['two','dumpsys battery']])
  for(const invalid of ['','level: 9','level: 0\nscale: 0','level: 150\nscale: 100']){
    adb.shell=async()=>invalid
    await assert.rejects(phone.battery(options),/belum terbaca/)
  }
})

test('cloud check distinguishes unavailable, empty and disabled memory without sending content',async()=>{
  const store=new Map(),requests=[]
  let archive=null
  const request=async(url,options)=>{
    if(url.includes('/tools?project='))return Response.json({data:{storage:'turso',runs:[],tools:[],results:[]}})
    assert.ok(url.endsWith('/training'))
    requests.push(JSON.parse(options.body))
    if(!archive)throw Error('offline')
    return Response.json({data:archive})
  }
  const create=createTraining({root:'unit',request,serialize:f=>f(),
    read:async(f,d)=>structuredClone(store.get(f)||d),write:async(f,data)=>store.set(f,structuredClone(data))})
  const device=create('private-project','alice')
  await assert.rejects(create('private-project').cloudCheck('test'),/Masuk/)
  assert.equal((await device.cloudCheck('test')).memory,'unknown')
  archive={storage:'turso'}
  assert.equal((await device.cloudCheck('test')).memory,'empty')
  archive.memory={traits:['private']}
  const result=await device.cloudCheck('test')
  assert.equal(result.memory,'unknown')
  assert.doesNotMatch(JSON.stringify(result),/private/)
  const project=(await device.snapshot()).key
  await device.action('shareMemory',false)
  assert.equal((await device.cloudCheck('test')).memory,'off')
  assert.equal(requests.length,3)
  for(const payload of requests)assert.deepEqual(payload,{project,readMemory:true,trials:[]})
})

test('chat shorthand is spelled out only outside the content part',()=>{
  const {casual}=require('../electron/casual.cjs')
  assert.equal(casual('skrg jam brp'),'sekarang jam berapa')
  assert.equal(casual('cuaca bandung besok gmn'),'cuaca bandung besok gimana')
  assert.equal(casual('ubah teks ke suara: yg penting brp'),'ubah teks ke suara: yg penting brp')
  assert.equal(casual('bales wa bilang "otw yg cepet"'),'bales wa bilang "otw yg cepet"')
  assert.equal(casual('baca file yg.js'),'baca file yg.js')
  assert.equal(casual('x'.repeat(201)),'x'.repeat(201))
})

test('volume said noun first and Bluetooth switch are quick actions',async()=>{
  const {quickIntent,runQuick}=require('../electron/quick-actions.cjs')
  assert.deepEqual(quickIntent('volume naikin dikit dong'),{op:'volume',mode:'up',value:10})
  assert.deepEqual(quickIntent('volume turunin 20'),{op:'volume',mode:'down',value:20})
  assert.deepEqual(quickIntent('kecilin volume jadi 30 persen'),{op:'volume',mode:'set',value:30})
  assert.deepEqual(quickIntent('matiin bluetooth'),{op:'bluetooth',mode:'off'})
  assert.deepEqual(quickIntent('cek bluetooth'),{op:'bluetooth',mode:'status'})
  const scripts=[]
  const powershell=async script=>{scripts.push(script);return JSON.stringify({access:'Allowed',found:true,state:'Off',result:'Allowed'})}
  assert.match(await runQuick({op:'bluetooth',mode:'off'},{powershell}),/dimatikan/)
  assert.match(scripts[0],/Kind -eq 'Bluetooth'/)
  assert.match(scripts[0],/SetStateAsync\('Off'\)/)
})

test('greetings in front and stretched letters do not change the request',()=>{
  const {casual}=require('../electron/casual.cjs')
  assert.equal(casual('bro, skrg jam brp'),'sekarang jam berapa')
  assert.equal(casual('kak bukain spotify donggg'),'bukain spotify')
  assert.equal(casual('buka dong obs plis'),'buka obs')
  assert.equal(casual('287 ditambah 27 jadi brp'),'287 ditambah 27 berapa')
  assert.equal(casual('drafnya aja ya'),'drafnya aja')
  assert.equal(casual('min 5 menit lagi ingetin'),'min 5 menit lagi ingetin')
  assert.equal(casual('berapaaa'),'berapa')
  assert.equal(casual('kirim: haaalo bro'),'kirim: haaalo bro')
})
