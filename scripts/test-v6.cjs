const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const {fixture}=require('../electron/agent-lab.cjs')
const {createTraining}=require('../electron/training.cjs')
const {query,scan}=require('../electron/project-scan.cjs')
const {chooseDisplay,visualQuery,mapBox}=require('../electron/vision.cjs')
const crew=require('../electron/crew.cjs')
const programs=require('../electron/programs.cjs')
const recall=require('../electron/recall.cjs')
const {createBacklog}=require('../electron/backlog.cjs')
const signal=new AbortController().signal
const ctx={signal,valid:()=>true,agent:true,activity(){},ask:async()=>true}
function storage(library){
  const map=new Map()
  return createTraining({root:'isolated',library,serialize:fn=>fn(),read:async(file,otherwise)=>structuredClone(map.get(file)||otherwise),write:async(file,s)=>map.set(file,structuredClone(s))})
}
for(const [lang,ext] of Object.entries({JavaScript:'js',TypeScript:'ts',Python:'py',Rust:'rs',Kotlin:'kt',Markdown:'md',golang:'go',Java:'java',HTML:'html',CSS:'css',PHP:'php',CSV:'csv',PDF:'pdf',JSON:'json'})){
  const suffix={filter:'suffix',value:'.'+ext,order:'asc'}
  test('root only · '+lang,()=>{
    for(const text of ['Total file '+lang+' ada berapa?','How many '+lang+' files in this project?','bisa hitung semua berkas dengan ekstensi .'+ext+' dong?'])
      assert.deepEqual(programs.command(text)?.target,{...suffix,source:'files',mode:'count'})
  })
  test('subfolders · '+lang,()=>{
    for(const text of ['Tunjukkan berkas '+lang+' termasuk subfolder','list all '+lang+' files recursively','Daftar file .'+ext+' di semua subdirektori'])
      assert.deepEqual(programs.command(text)?.target,{...suffix,source:'tree',mode:'list'})
  })
  test('no action · '+lang,()=>{
    for(const text of ['Jangan hitung file '+lang,'Ceritakan cara hitung file '+lang,'Hapus file '+lang,'hitung file '+lang+' kecuali contoh'])
      assert.equal(programs.command(text),undefined)
  })
}
for(const q of ['.env','.key','.pem','.pfx','.secure','../','x.js','.js dan .ts','semua','utama']){
  test('scan rejects ambiguous or protected suffix '+q,()=>assert.equal(programs.command('hitung file '+q),undefined))
}
test('scan skips protected, vendor, generated and hidden items including subfolders',()=>fixture(signal,async({folder})=>{
  for(const dir of ['a/b','dist','vendor','.git','secrets','node_modules','a/coverage']){
    await fs.mkdir(path.join(folder,dir),{recursive:true})
    await fs.writeFile(path.join(folder,dir,'fresh.js'),'never read')
  }
  await fs.writeFile(path.join(folder,'a','private.key'),'private')
  const scope={folder,...ctx}
  const got=await scan(scope)
  assert.equal(got.partial,false)
  assert.deepEqual(got.names.sort(),['a/b/fresh.js','package.json','sentinel.txt'])
  assert.equal((await scan(scope,{depth:1})).partial,true)
  assert.equal((await scan(scope,{entries:1})).partial,true)
  await assert.rejects(scan({...scope,valid:()=>false}),/berubah/)
  await assert.rejects(scan({...scope,signal:AbortSignal.abort()}),{name:'AbortError'})
}))
test('cross-chat tool reuse is scope specific with live counts, no generation and no repeated version numbers',()=>fixture(signal,async({folder})=>{
  const library=require('../electron/tool-library.cjs').createLibrary(folder)
  assert.ok(library)
  const index=new (require('node:sqlite').DatabaseSync)(path.join(folder,'training','tools.sqlite'),{readOnly:true})
  try{
  const db=storage(library),learning=db(folder,'one')
  const run=(text,context={})=>programs.handle(programs.command(text),{folder,...ctx,learning,...context},assert.fail)
  await fs.mkdir(path.join(folder,'lib'))
  await fs.writeFile(path.join(folder,'lib','nested.js'),'')
  assert.match(await run('buat tool total js untuk hitung file .js'),/v1/)
  assert.match(await run('Total file JavaScript ada berapa?'),/v1[\s\S]+    0$/)
  assert.match(await run('hitung file .js termasuk subfolder'),/    1$/)
  assert.equal((await learning.programs())[0].uses,1)
  assert.match(await run('ubah tool total js untuk hitung file .js termasuk subfolder'),/v2/)
  await fs.writeFile(path.join(folder,'a.JS'),'')
  assert.match(await run('count JavaScript files recursively',{learning:db(folder,'one')}),/v2[\s\S]+    2$/)
  const [record]=programs.overview(await learning.programs())
  assert.deepEqual(record.history.map(h=>[h.version,h.passed]),[[2,1],[1,1]])
  const records=()=>index.prepare('SELECT id,version,uses FROM program_index WHERE scope=?').all(learning.scope).map(r=>({...r}))
  assert.deepEqual(records(),[{id:record.id,version:2,uses:2}])
  await learning.editPrograms(rows=>programs.edit(rows,record.id,'rollback'))
  assert.match(await run('ubah tool total js untuk hitung file .ts'),/v3/)
  assert.equal((await learning.snapshot()).ruleStats[0].uses,2)
  assert.equal((await db(folder,'two').programs()).length,0)
  assert.deepEqual(records(),[{id:record.id,version:3,uses:2}])
  }finally{index.close();library.close()}
}))
test('model suggestion cannot expand to recursive scan without an explicit goal',async()=>{
  const learning=storage()('folder','one')
  await assert.rejects(programs.handle({name:'abc',goal:'analisis'}, {...ctx,learning},async()=>query('hitung file .ts termasuk subfolder')),/eksplisit/)
  assert.equal((await learning.programs()).length,0)
})
test('notes are consented, deduplicated and scoped by project, memory switch and user',async()=>{
  const db=storage(),learning=db('project-a','one')
  const run=(text,opts={})=>recall.handle(recall.command(text),{...ctx,learning,...opts})
  const save='Simpan keputusan: basis data SQLite'
  assert.match(await run(save,{ask:async()=>false}),/tidak disimpan/)
  assert.match(await run(save),/tersimpan/)
  assert.match(await run(save,{ask:assert.fail}),/sudah tersimpan/)
  assert.match(await run('cari catatan database',{learning:db('project-a','one')}),/SQLite/)
  assert.match(await run('cari catatan db'),/SQLite/)
  assert.equal((await db('project-a','two').notes()).length,0)
  assert.equal((await db('project-b','one').notes()).length,0)
  assert.match(await run('Keputusan database proyek ini apa?'),/SQLite/)
  await learning.action('useMemory',false)
  assert.equal(await learning.notes(),null)
  await assert.rejects(learning.editNotes(()=>{}),/nonaktif/)
  await learning.action('useMemory',true)
  await learning.action('forgetMemory',learning.scope)
  assert.deepEqual(await learning.notes(),[])
})
for(const value of ['kode sandi','TOKEN rahasia','apI-key ABC','foo@example.org','https://example.org','12345678','Cookie login']){
  test('skip note before consent · '+value,async()=>{
    const learning=storage()('project','one')
    assert.match(await recall.handle(recall.command('catat solusi: '+value),{...ctx,learning,ask:assert.fail}),/tanpa data akun/)
    assert.deepEqual(await learning.notes(),[])
  })
}
test('conversation selection retains a relevant old pair and the latest pair within budget',()=>{
  const history=Array.from({length:30},(_,i)=>[{role:'user',text:i===0?'Basis data':'contoh '+i},{role:'assistant',text:i===0?'SQLite':'z'.repeat(9000)}]).flat()
  const turns=recall.context(history,'database',2000)
  assert.equal(turns[1].text,'SQLite')
  assert.equal(turns.at(-2).text,'contoh 29')
  assert.ok(turns.reduce((n,r)=>n+r.text.length,0)<=2000)
  assert.ok(turns.length<=8)
  assert.deepEqual(recall.context([],'abc'),[])
})
test('long project memory keeps only bounded matching passages',()=>{
  const text='Konteks proyek\n'+'lainnya\n'.repeat(900)+'basis data SQLite'
  const trimmed=recall.selectMemory(text,'database')
  assert.match(trimmed,/^Konteks proyek[\s\S]*SQLite/)
  assert.ok(trimmed.length<=2600)
})
test('numbered monitor order, cursor default and scale for negative screen origins',()=>{
  const displays=[{bounds:{x:10,y:0}},{bounds:{x:-1600,y:0}},{bounds:{x:10,y:-600}}]
  const screen={getAllDisplays:()=>displays,getDisplayNearestPoint:()=>displays[0],getCursorScreenPoint:()=>({x:25,y:25})}
  assert.equal(chooseDisplay(screen),displays[0])
  assert.equal(chooseDisplay(screen,1),displays[1])
  assert.equal(chooseDisplay(screen,2),displays[2])
  assert.throws(()=>chooseDisplay(screen,4),/tidak tersedia/)
  const mark=mapBox({left:40,top:60,width:40,height:40},{width:3200,height:1800},{x:-1600,y:0,width:1600,height:900})
  assert.deepEqual([mark.x,mark.y],[-1570,40])
  assert.equal(visualQuery('Sorot teks Simpan di layar 2').monitor,2)
  assert.equal(visualQuery('Sorot teks token di layar 2').op,'private')
})
for(const [q,kind,delay] of [['jadwalkan inventaris subfolder dalam 15 menit','inventory',15],['evaluasi proyek di latar belakang','project',0],['Antrekan kesiapan pengujian','readiness',0],['tinjau pengujian dalam 5 menit','readiness',5],['evaluasi proyek 60 menit lagi','project',60]]){
  test(q,()=>assert.deepEqual(crew.parse(q),{kind,delay,queued:true}))
}
test('cooperative inspections distinguish source and test files without executing either',()=>fixture(signal,async({folder})=>{
  await fs.writeFile(path.join(folder,'a.test.js'),'throw Error()')
  const steps=[]
  const report=await crew.evaluate({...ctx,folder,kind:'readiness'},null,async row=>steps.push(row.completed))
  assert.deepEqual(steps,[1,2])
  assert.match(crew.render(report),/1 file kode · 1 nama/)
  assert.match(crew.render(report),/1 skrip pemeriksaan npm/)
  await fs.writeFile(path.join(folder,'package.json'),'{')
  const invalid=await crew.evaluate({...ctx,folder,kind:'readiness'})
  assert.match(invalid.next,/Periksa JSON/)
  assert.equal(crew.parse('jangan evaluasi proyek'),undefined)
}))
test('FIFO runs due tasks first, no duplicate schedule, survives recreation, skips inactive mode',async()=>{
  const learning=storage()('project','one')
  let now=1000
  const current={learning,ready:false},hits=[]
  const make=()=>createBacklog(()=>current,async({kind})=>{hits.push(kind);return {details:[]}},()=>{},()=>now)
  const queue=make()
  await queue.enqueue(learning,'inventory',15)
  assert.equal((await queue.enqueue(learning,'inventory',15)).added,false)
  await queue.enqueue(learning,'readiness')
  await queue.enqueue(learning,'project')
  await assert.rejects(queue.enqueue(learning,'project',100),/valid/)
  await assert.rejects(queue.enqueue(learning,'shell',0),/valid/)
  await queue.tick()
  assert.deepEqual(hits,[])
  current.ready=true
  await queue.tick()
  await queue.tick()
  assert.deepEqual(hits,['readiness','project'])
  now+=900000
  await make().tick()
  assert.deepEqual(hits,['readiness','project','inventory'])
})
test('one delayed retry only for transient errors, then a single failure notification',async()=>{
  const learning=storage()('project','one')
  let now=1,calls=0
  const messages=[]
  const queue=createBacklog(()=>({learning,ready:true}),async()=>{calls++;throw Object.assign(Error(),{code:'EBUSY'})},r=>messages.push(r.state),()=>now)
  await queue.enqueue(learning)
  await queue.tick()
  await queue.tick()
  assert.deepEqual(messages,[])
  assert.equal(calls,1)
  now+=5000
  await queue.tick()
  await queue.tick()
  assert.equal(calls,2)
  assert.deepEqual(messages,['failed'])
})
