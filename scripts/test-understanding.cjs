const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const os=require('node:os')
const path=require('node:path')
const {EventEmitter}=require('node:events')
const {route,judge,read}=require('./exercise-understanding.cjs')
const {explains}=require('../electron/phrasing.cjs')
const {readBattery,answerBase}=require('../electron/base-brain.cjs')
const {createLocalBrain}=require('../electron/local-brain.cjs')
const {quickIntent}=require('../electron/quick-actions.cjs')

// The practice sentences are a guard against going backwards. They were used to write the rules, so they prove nothing new.
test('practice sentences keep reaching the right place',()=>{
  const rows=read(path.join(__dirname,'understanding-practice.txt'))
  const wrong=rows.filter(([want,text])=>!['benar','boros'].includes(judge(want,route(text))))
  assert.ok(wrong.length<=2,wrong.map(row=>row.join(' | ')).join('\n'))
})
test('an explanation is told apart from an order',()=>{
  for(const text of ['cara hapus akun','kenapa upload gagal','tolong jelasin apa itu deploy','lagi bingung mau upload ke mana'])assert.equal(explains(text),true,text)
  for(const text of ['bingung nih tolong hapus folder src','kenapa ga kamu hapus aja','jelasin lalu deploy','gimana kalau hapus aja','hapus folder src'])assert.equal(explains(text),false,text)
})
test('everyday words around a quick action change nothing, and other sentences are left alone',()=>{
  assert.deepEqual(quickIntent('aku mau suara lebih kecil ya, bisa tolong aturin?'),{op:'volume',mode:'down',value:10})
  assert.deepEqual(quickIntent('maaf bro, aku mau atur volume laptopnya biar gak terlalu keras'),{op:'volume',mode:'down',value:10})
  assert.equal(quickIntent('stop dulu lagunya')?.key,'stop')
  assert.equal(quickIntent('skip ke lagu berikutnya')?.key,'next')
  for(const text of ['volume kubus berapa','buat tombol volume lebih besar di halaman','bikin fungsi skip lagu'])assert.equal(quickIntent(text),null,text)
})
test('laptop tools are offered for real requests only',()=>{
  const offered=text=>route(text).offered||[]
  assert.ok(offered('aku lupa, kita pernah ngobrolin kabel pompa ga').includes('chat.cari'))
  // Politeness words no longer hide the request, so this one now goes straight to the tool.
  assert.ok(route('ambil teks dari gambar ini dong').got==='gambar.baca'||offered('ambil teks dari gambar ini dong').includes('gambar.baca'))
  assert.ok(offered('laptopku lemot, program apa yang bikin berat').includes('proses.daftar'))
  for(const text of ['yuk ngobrol sama kamu','kamu pernah bikin puisi ga'])assert.ok(!offered(text).includes('chat.cari'),text)
})
test('the battery is part of the laptop answer when Windows reports one',async()=>{
  const run=out=>(_file,_args,_options,done)=>done(null,out)
  assert.deepEqual(await readBattery({run:run('{"EstimatedChargeRemaining":63,"BatteryStatus":2}')}),{level:63,charging:true})
  assert.deepEqual(await readBattery({run:run('{"EstimatedChargeRemaining":40,"BatteryStatus":1}')}),{level:40,charging:false})
  assert.equal(await readBattery({run:run('')}),null)
  assert.match(await answerBase({op:'pc'},{battery:async()=>({level:63,charging:true})}),/Baterai: 63%, sedang diisi/)
  assert.equal(route('liat dulu sisa simpanannya di laptop ini').got,'dasar')
  assert.notEqual(route('kenapa ram laptop cepat penuh').got,'dasar')
})
async function brain(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'brain-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  const folder=path.join(root,'local-brain','e')
  await fs.mkdir(folder,{recursive:true})
  await fs.writeFile(path.join(folder,'llama-server.exe'),'x');await fs.writeFile(path.join(root,'local-brain','m.gguf'),Buffer.alloc(100))
  const started=[]
  const launch=(_exe,args)=>{const child=new EventEmitter();child.kill=()=>{child.dead=true;child.emit('exit')};started.push({child,layers:args[args.indexOf('--n-gpu-layers')+1]});return child}
  const made=createLocalBrain({root,launch,idle:20,request:async()=>new Response(''),engine:{name:'e',file:'e.zip',size:0,sha256:'',url:'https://github.com/e.zip'},model:{name:'M',file:'m.gguf',size:100,sha256:'',url:'https://huggingface.co/m.gguf'}})
  t.after(()=>made.stop())
  return {made,started}
}
const dropped=more=>Object.assign(Error('error 500 decode() failed: vk::Queue::submit: ErrorDeviceLost'),more)
test('when the graphics driver drops the model, the answer is made again on the processor',async t=>{
  const {made,started}=await brain(t)
  let n=0
  assert.equal(await made.use(async()=>{if(!n++)throw dropped();return 'jadi'}),'jadi')
  assert.deepEqual(started.map(row=>row.layers),['99','0'])
  assert.equal(started[0].child.dead,true)
  assert.equal(await made.use(async()=>'lagi'),'lagi')
  assert.equal(started.length,2)
})
test('a half finished answer is not started again, and other errors stay errors',async t=>{
  const {made,started}=await brain(t)
  await assert.rejects(made.use(async()=>{throw Error('timed out')}),/timed out/)
  let n=0
  await assert.rejects(made.use(async()=>{n++;throw dropped({text:'Halo'})}),/DeviceLost/)
  assert.equal(n,1)
  await made.use(async()=>{})
  assert.deepEqual(started.map(row=>row.layers),['99','0'])
})
