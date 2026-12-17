// Codebase Memory 2.0: a map of which files use which, and notes that notice when their files changed.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const toolkit=require('../electron/toolkit.cjs'),recall=require('../electron/recall.cjs')

function project(files){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-peta-'))
  for(const [name,text] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(folder,name)),{recursive:true});fs.writeFileSync(path.join(folder,name),text)}
  return folder
}
const ctx=folder=>({folder,signal:new AbortController().signal,valid:()=>true,agent:true})

test('sentences that ask for the code map',()=>{
  assert.deepEqual(toolkit.parse('peta kode'),{id:'code.map',args:{}})
  assert.deepEqual(toolkit.parse('lihat peta dependensi proyek ini'),{id:'code.map',args:{}})
  assert.deepEqual(toolkit.parse('peta kode src/App.tsx'),{id:'code.map',args:{path:'src/App.tsx'}})
  assert.deepEqual(toolkit.parse('siapa saja yang memakai lib/db.ts'),{id:'code.map',args:{path:'lib/db.ts'}})
  assert.ok(!toolkit.parse('apa itu peta'))
})

test('the map follows relative imports in JavaScript, TypeScript and Python',async()=>{
  const folder=project({
    'src/main.ts':"import {db} from './lib/db.js'\nimport App from './App'\nimport 'react'\n",
    'src/App.tsx':"import {db} from './lib/db'\nexport default function App(){}\n",
    'src/lib/db.ts':"import {log} from '../util/log'\nexport const db=1\n",
    'src/util/log.ts':"export const log=()=>{}\n",
    'tools/a.cjs':"const b=require('./b.cjs')\n",
    'tools/b.cjs':"const a=require('./a.cjs')\n",
    'py/app.py':'from .models import User\nimport helpers\n',
    'py/models.py':'class User: pass\n',
    'helpers.py':'x=1\n',
    'node_modules/x/index.js':"require('./y')\n",
    '.env':'SECRET=1\n',
  })
  try{
    const all=await toolkit.call('code.map',{},ctx(folder))
    assert.match(all,/^Peta kode · 9 file, 8 hubungan impor/)
    assert.match(all,/Paling banyak dipakai:\n {2}src\/lib\/db\.ts · 2 file/)
    assert.match(all,/Titik awal[^\n]*\n(?: {2}\S+\n)* {2}src\/main\.ts\n/)
    assert.match(all,/Impor melingkar:\n {2}tools\/a\.cjs → tools\/b\.cjs → tools\/a\.cjs/)
    assert.doesNotMatch(all,/node_modules|\.env|react/)
    const one=await toolkit.call('code.map',{path:'src/util/log.ts'},ctx(folder))
    assert.match(one,/Dipakai langsung oleh 1 file:\n {2}src\/lib\/db\.ts/)
    assert.match(one,/Ikut terdampak kalau diubah: 3 file \(termasuk tidak langsung\)/)
    const py=await toolkit.call('code.map',{path:'py/app.py'},ctx(folder))
    assert.match(py,/Memakai 2 file:\n {2}helpers\.py\n {2}py\/models\.py/)
    await assert.rejects(toolkit.call('code.map',{path:'tidak/ada.ts'},ctx(folder)),/tidak ditemukan/)
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
})

test('a note about a file says when that file has changed since',async()=>{
  const folder=project({'src/auth.ts':'export const ttl=60\n','.env':'KEY=1\n'})
  try{
    let notes=[]
    const learning={notes:async()=>notes,editNotes:async fn=>fn(notes),sharesMemory:async()=>false}
    const controls={learning,folder,ask:async()=>true,signal:new AbortController().signal,valid:()=>true}
    await recall.handle({kind:'write',text:'Masa berlaku sesi diatur di src/auth.ts, jangan di .env'},controls)
    assert.deepEqual(notes[0].files.map(f=>f.path),['src/auth.ts'])
    assert.doesNotMatch(await recall.handle({kind:'read',text:'sesi'},controls),/kedaluwarsa/)
    fs.writeFileSync(path.join(folder,'src/auth.ts'),'export const ttl=120\n')
    assert.match(await recall.handle({kind:'read',text:'sesi'},controls),/Mungkin kedaluwarsa: src\/auth\.ts sudah berubah/)
    assert.match(await toolkit.call('note.find',{query:'sesi'},{...ctx(folder),learning}),/Mungkin kedaluwarsa/)
    // Paths outside the project and closed files are never read.
    assert.deepEqual(await recall.filesOf('lihat ../luar/rahasia.ts dan .env',folder),[])
  }finally{fs.rmSync(folder,{recursive:true,force:true})}
})
