const test=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const fs=require('node:fs/promises')
const os=require('node:os')
const zip=require('jszip')
const {route}=require('./exercise-understanding.cjs')
const slides=require('../electron/presentation-task.cjs')

test('new slides are files, explicit remote tasks, edits, refusals and advice are not',()=>{
  for(const text of ['buatkan saya file ppt tentang dunia ini','Bikinin presentasi soal hujan','Tolong buat PPTX 4 slide tentang laut','bikin ppt tentang hutan, 3 slide'])
    assert.equal(route(text).got,'presentasi',text)
  assert.deepEqual(slides.match('bikin ppt tentang hutan, 3 slide'),{topic:'hutan',count:3})
  assert.ok(slides.match('buat ppt 33 slide tentang laut').clarify)
  for(const text of ['gimana cara buat ppt tentang hujan','jangan buat ppt tentang bumi','ubah file ppt tentang dunia ini','buka PowerPoint lalu klik New','buat ppt tentang tanah lalu kirim ke dosen','buat ppt tentang air dari file saya','ketik "buat ppt tentang air"','buat ppt tentang energi di aplikasi PowerPoint']){
    assert.equal(slides.match(text),null,text)
    assert.notEqual(route(text).got,'presentasi',text)
  }
})
const raw='1. Sumber air | Sungai menerima air dari hulu.\n2. Hilir | Aliran sungai mencapai laut.'
test('a proposed deck needs valid rows, permission, current workspace, and a verified fresh file',async t=>{
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cik-deck-'))
  t.after(()=>fs.rm(folder,{recursive:true,force:true}))
  const controller=new AbortController(),events=[]
  const ctx={agent:true,signal:controller.signal,valid:()=>true,folder,activity:s=>events.push(s),ask:async()=>false}
  const options={ctx,task:slides.match('buatkan file ppt tentang air 2 slide'),model:{label:'Test'},generate:async({onText})=>{onText(raw);return {text:raw}}}
  await assert.rejects(slides.run({...options,ctx:{...ctx,agent:false}}),/Agent/)
  await assert.rejects(slides.run({...options,generate:async()=>({text:'klik New'})}),/belum lengkap/)
  assert.throws(()=>slides.parse(raw.replace('Hilir','Sumber air'),2),/belum lengkap/)
  assert.match((await slides.run(options)).text,/Dibatalkan/)
  assert.deepEqual(await fs.readdir(folder),[])
  ctx.ask=async card=>{assert.match(card.detail,/Sumber air/);return true}
  const {file}=await slides.run(options)
  assert.equal(path.dirname(file),folder)
  const bytes=await fs.readFile(file)
  const doc=await zip.loadAsync(bytes,{checkCRC32:true})
  const entries=doc.file(/^ppt\/slides\/slide\d+\.xml$/)
  assert.equal(entries.length,2)
  assert.match(await entries[0].async('text'),/Sumber air/)
  assert.match(await entries[1].async('text'),/Aliran sungai mencapai laut/)
  assert.ok(events.includes('Menulis slide 2 dari 2'))
  ctx.ask=async()=>{ctx.valid=()=>false;return true}
  await assert.rejects(slides.run(options),/sesi berubah/)
  ctx.valid=()=>true
  ctx.ask=async()=>{controller.abort();return true}
  await assert.rejects(slides.run(options),{name:'AbortError'})
  assert.deepEqual(await fs.readdir(folder),[path.basename(file)])
  assert.deepEqual(await fs.readFile(file),bytes)
})
