const fs=require('node:fs/promises')
const path=require('node:path')
const os=require('node:os')
const {setTimeout:wait}=require('node:timers/promises')
const tools=require('./workspace-tools.cjs')
const {safeRead}=require('./work-intent.cjs')

// The model supplies IDs only. Exercise the same implementations as chat, with
// no project path, browser, model, or learning session available in the fixture.
async function fixture(signal,run){
  signal?.throwIfAborted()
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cikharmes-lab-'))
  const manifest=path.join(folder,'package.json')
  const sentinel=path.join(folder,'sentinel.txt')
  const data=JSON.stringify({scripts:{'test:sample':'exit 77',start:'exit 88'},dependencies:{'sample-module':'1'}})
  try{
    await fs.writeFile(manifest,data)
    await fs.writeFile(sentinel,'konten privat')
    await fs.writeFile(path.join(folder,'.env'),'RAHASIA_CONTOH')
    return await run({folder,manifest,data,signal})
  }finally{
    if(path.dirname(folder)===path.resolve(os.tmpdir())&&path.basename(folder).startsWith('cikharmes-lab-'))
      await fs.rm(folder,{recursive:true,force:true,maxRetries:3})
  }
}
const expected={
  'project.files':'package.json\nsentinel.txt',
  'project.structure':'Akar proyek · 2 item\n.json · 1\n.txt · 1',
  'project.scripts':'test:sample\nstart',
  'project.tests':'test:sample',
  'project.packages':'Produksi (1) · sample-module\nPengembangan (0) · —'
}
async function testBuild(steps,signal,runner=tools.workflow){
  if(!safeRead(steps)||steps.length<2)return false
  return fixture(signal,async({folder,manifest,data})=>{
    const results=await runner([...steps],{folder,signal})
    signal?.throwIfAborted()
    return results.length===steps.length&&results.every(({id,text},i)=>id===steps[i]&&
      (id==='cli.versions'?/^Node\.js internal \d/.test(text):Object.hasOwn(expected,id)&&text===expected[id]))&&
      await fs.readFile(manifest,'utf8')===data
  })
}
function transient(error){
  return ['EBUSY','EAGAIN','EMFILE','ENFILE','ETIMEDOUT','ENOENT','CH_INVALID_MANIFEST'].includes(error?.code)
}
// Wrap a single read, never a whole sequence. A previous recovery can justify
// one longer wait. Permission denials and non-reads always fail closed.
async function recover(id,perform,ctx){
  const check=()=>{
    ctx.signal?.throwIfAborted()
    if(ctx.valid&&!ctx.valid())throw Error('Proyek atau akun berubah. Pemeriksaan dihentikan.')
  }
  check()
  try{return await perform()}catch(original){
    if(!ctx.smart||!safeRead([id])||!transient(original))throw original
    const learned=await ctx.learning?.hadRecovery?.(id)
    const waits=ctx.revision===2?[220,620,1100]:learned?[250,600]:[220]
    let error=original
    for(const ms of waits){
      check()
      ctx.activity?.('Pemulihan · membaca ulang '+tools.tasks[id][0].toLowerCase(),'agent')
      await (ctx.wait||wait)(ms,undefined,{signal:ctx.signal})
      check()
      try{
        const value=await perform()
        check()
        await ctx.learning?.recordRecovery?.(id,true).catch(()=>{})
        ctx.activity?.('Pulih · '+tools.tasks[id][0],'agent')
        return value
      }catch(e){error=e;if(!transient(e))break}
    }
    check()
    await ctx.learning?.recordRecovery?.(id,false).catch(()=>{})
    throw error
  }
}
const markers=new Map([
  ['package.json','Node.js'],['pyproject.toml','Python'],['requirements.txt','Python'],['go.mod','Go'],['Cargo.toml','Rust'],
  ['tsconfig.json','TypeScript'],['pom.xml','Java'],['composer.json','PHP'],['src/','src'],['tests/','tests'],['docs/','docs'],['electron/','Electron'],
  ['pnpm-lock.yaml','pnpm'],['package-lock.json','npm'],['yarn.lock','Yarn']
])
function traits(results){
  const list=results.find(r=>r.id==='project.files')?.text
  if(!list)return null
  return [...new Set(list.split('\n').map(name=>markers.get(name)).filter(Boolean))]
}
function memoryOf(s){
  const enabled=s.enabled&&s.useMemory!==false
  const base=enabled?s.memory||{}:{}
  const records=(base.recent||[]).filter(ids=>safeRead(ids)&&ids.length>=2).slice(-30)
  const active=new Map(s.rows.filter(row=>enabled&&row.decision==='active'&&row.tool.action==='workflow'&&safeRead(row.tool.steps)).map(r=>[r.tool.steps.join(),r.id]))
  const board=new Map()
  for(const ids of records){
    const key=ids.join()
    if(!active.has(key))continue
    const count=(board.get(key)?.count||0)+1
    board.delete(key)
    board.set(key,{id:active.get(key),steps:ids,labels:ids.map(id=>tools.tasks[id][0]),count})
  }
  const recent=[...board.values()].reverse()
  const top=recent.slice().sort((a,b)=>b.count-a.count)[0]
  const recoveries=(base.recoveries||[]).filter(x=>safeRead([x.id])&&typeof x.ok==='boolean').slice(-20)
  return {enabled,traits:(base.traits||[]).filter(t=>[...markers.values()].includes(t)),last:recent[0]||null,
    frequent:top?.count>1?top:null,recovered:recoveries.filter(x=>x.ok).length,attempts:recoveries.length,
    lastFix:tools.tasks[recoveries.filter(x=>x.ok).at(-1)?.id]?.[0]||'',site:validSite(base.site)?base.site:''}
}
function validSite(site){
  return typeof site==='string'&&site.length<=150&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(site)&&!/(?:^|\.)(?:local|localhost|internal|lan)$/.test(site)
}
function recall(text){
  const q=text.trim().toLowerCase().replace(/^(?:tolong|coba) /,'').replace(/[.!?]+$/,'')
  if(/^(?:lihat|cek|tampilkan) (?:memori|ingatan) proyek(?: ini)?$/.test(q))return {kind:'summary'}
  if(/^(?:ulangi|ulang|jalankan lagi|cek lagi) (?:pemeriksaan|pengecekan|cek)(?: proyek)? terakhir$/.test(q))return {kind:'last'}
  if(/^(?:cek rutin|pemeriksaan rutin|jalankan pemeriksaan rutin|jalankan rutinitas)(?: proyek)?(?: ini)?$/.test(q))return {kind:'frequent'}
  if(/^(?:ingat|simpan) situs (?:tugas|kuliah)\b/.test(q)){
    const match=/^(?:ingat|simpan) situs (?:tugas|kuliah) (?:https:\/\/)?([a-z0-9.-]+)\/?$/.exec(q)
    return {kind:'site',site:validSite(match?.[1])?match[1]:null}
  }
  if(/^lupakan situs (?:tugas|kuliah)$/.test(q))return {kind:'site',site:''}
  if(/^(?:cek|lihat|periksa|tampilkan) tugas (?:kuliah|kampus|sekolah)(?: (?:saya|aku))?(?: di chrome)?$/.test(q))return {kind:'tasks'}
}
function describe(m){
  if(!m.enabled)return 'Memori proyek nonaktif. Aktifkan di Pengaturan → Training.'
  const lines=[
    m.traits.length?'Dikenali dari daftar file terakhir · '+m.traits.join(', '):'Belum ada penanda proyek yang dikenali.',
    m.last?'Terakhir · '+m.last.labels.join(' → '):'Belum ada pemeriksaan tersimpan yang pernah dipakai.',
    m.frequent?'Rutin · '+m.frequent.labels.join(' → ')+' ('+m.frequent.count+' kali)':'',
    m.attempts?'Pemulihan · '+m.recovered+' dari '+m.attempts+' berhasil':'',
    m.site?'Situs tugas · '+m.site:''
  ]
  return lines.filter(Boolean).join('\n\n')
}
// Compare recovery strategies with the same temporary, partially written manifest.
// The candidate must recover, preserve the selected steps and return the original data.
async function compareRepair(steps,signal){
  if(!safeRead(steps)||!steps.some(id=>/^project\.(scripts|packages|tests)$/.test(id)))return false
  if(!await testBuild(steps,signal))return false
  return fixture(signal,async({folder,manifest,data})=>{
    const baseline=await tools.workflow(steps,{folder,signal})
    for(const revision of [1,2]){
      await fs.writeFile(manifest,'{')
      let elapsed=0
      const result=await tools.workflow(steps,{folder,smart:true,revision,signal,wait:async ms=>{
        elapsed+=ms
        if(elapsed>=1000)await fs.writeFile(manifest,data)
      }}).catch(e=>{if(e.code!=='CH_INVALID_MANIFEST')throw e})
      signal?.throwIfAborted()
      if(revision===1&&result)return false
      if(revision===2&&JSON.stringify(result)!==JSON.stringify(baseline))return false
    }
    return true
  })
}
module.exports={compareRepair,transient,testBuild,recover,traits,memoryOf,recall,describe,validSite,fixture}
