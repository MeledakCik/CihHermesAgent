const fs=require('node:fs/promises')
const lab=require('./agent-lab.cjs')
const {workflow}=require('./workspace-tools.cjs')
const {analyze,verifyPlan}=require('./work-intent.cjs')

const brain=require('./brain.cjs')
const programs=require('./programs.cjs')
const recall=require('./recall.cjs')
const crew=require('./crew.cjs')
const {chooseDisplay}=require('./vision.cjs')
const names={
  intentJs:'Kenali permintaan JavaScript',nested:'Pisahkan akar dan subfolder',negative:'Tolak permintaan ambigu',
  recall:'Cari keputusan lintas bahasa',contextLong:'Pilih konteks lama yang relevan',schedule:'Pahami jadwal lokal',
  domains:'Klasifikasikan pengujian tanpa menjalankan kode',displays:'Pilih monitor pada tata letak bertingkat',
  context:'Cocokkan permintaan lintas bahasa',rules:'Uji aturan dan tolak perintah asing',resume:'Pulihkan evaluasi dengan data baru',icon:'Kenali ikon ganda',build:'Uji tool di proyek sementara',intent:'Cegah langkah tambahan',memory:'Panggil ulang alur dari memori',heal:'Pulihkan pembacaan tanpa mengulang langkah pertama'}
const steps=['project.files','project.scripts']
const exercises={
  intentJs:async()=>programs.command('Total file JavaScript ada berapa?')?.target?.value==='.js',
  nested:async()=>programs.command('hitung file .js termasuk subfolder')?.target?.source==='tree'&&programs.command('hitung file .js')?.target?.source==='files',
  negative:async()=>!programs.command('jangan hitung file .js')&&!programs.command('hitung file .js dan hapus'),
  recall:async()=>recall.rank([{text:'Warna biru'},{text:'Basis data PostgreSQL'}],'database')[0]?.text==='Basis data PostgreSQL',
  contextLong:async()=>{
    const rows=Array.from({length:24},(_,i)=>({role:'user',text:i?'topik lain '+i:'desain utama biru'}))
    return brain.context(rows,'design').at(0)?.text==='desain utama biru'
  },
  schedule:async()=>crew.parse('jadwalkan inventaris subfolder dalam 15 menit')?.delay===15,
  domains:async()=>crew.samples(['app.js','tests/spec.ts','data.csv']).tests===1,
  displays:async()=>chooseDisplay({getAllDisplays:()=>[{id:1,bounds:{x:0,y:0}},{id:2,bounds:{x:-1280,y:0}}]},1).id===2,
  context:async()=>brain.semantics('Show files and test scripts').steps?.join()==='project.files,project.tests'&&
    !brain.semantics('jangan cek berkas dan skrip tes').steps,
  rules:async()=>!!programs.simple('hitung file .js')&&!programs.parse('{"source":"files","mode":"list","execute":true}'),
  resume:signal=>lab.fixture(signal,async({folder,manifest})=>{
    let saved
    const ctx={folder,signal,valid:()=>true}
    const initial=await brain.evaluate(ctx,undefined,row=>{saved=row})
    await fs.writeFile(manifest,'{}')
    const next=await brain.evaluate(ctx,saved)
    return initial.hasTests&&!next.hasTests
  }),
  icon:async()=>{
    const pattern=Buffer.alloc(12*12*4,255)
    for(let i=0;i<12;i++)pattern.writeUInt32LE(0xff000000,i*13*4)
    return require('./icons.cjs').search(Buffer.concat([pattern,pattern]),12,24,pattern,12,12).length===2
  },
  build:signal=>lab.testBuild(['project.files','project.tests','project.packages'],signal),
  intent:async()=>analyze('Cukup jelaskan cara cek file dan skrip, jangan baca berkas.').protected&&
    !verifyPlan('CIK_RUN ["project.files","project.scripts","cli.versions"]',steps),
  memory:async()=>{
    const entry={decision:'active',id:'example',tool:{action:'workflow',steps}}
    const state={enabled:true,rows:[entry],memory:{recent:[steps,steps]}}
    const routine=lab.memoryOf(state).frequent
    entry.decision='rejected'
    return routine?.count===2&&routine.id==='example'&&!lab.memoryOf(state).last
  },
  heal:signal=>lab.fixture(signal,async({folder,manifest,data})=>{
    await fs.writeFile(manifest,'{')
    let retries=0,files=0
    const result=await workflow(steps,{folder,signal,smart:true,
      // Repair only the synthetic manifest while the failed read is waiting.
      wait:async()=>{retries++;await fs.writeFile(manifest,data)},
      activity:label=>{if(label==='Daftar file')files++}})
    return files===1&&retries===1&&result[1].text==='test:sample\nstart'
  })
}
function score(rows=[]){
  const last=rows.filter(r=>Object.hasOwn(names,r?.id)&&typeof r.ok==='boolean').slice(-Object.keys(names).length)
  return {passed:last.filter(r=>r.ok).length,total:last.length,items:last.map(r=>({id:r.id,title:names[r.id],ok:r.ok}))}
}
async function practice(signal,previous,activity){
  const failed=score(previous).items.filter(r=>!r.ok).map(r=>r.id)
  const results=[]
  for(const id of new Set([...failed,...Object.keys(names)])){
    signal.throwIfAborted()
    activity(names[id])
    let ok=false
    try{ok=await exercises[id](signal)===true}catch{signal.throwIfAborted()}
    results.push({id,ok})
  }
  signal.throwIfAborted()
  const report=score(results)
  return {results,text:'Latihan agent · '+report.passed+'/'+report.total+' lulus\n\n'+report.items.map(r=>'- '+r.title+' · '+(r.ok?'Lulus':'Gagal')).join('\n')}
}
module.exports={practice,score}
