const {randomUUID}=require('node:crypto')
const tools=require('./workspace-tools.cjs')
const lab=require('./agent-lab.cjs')
const scan=require('./project-scan.cjs')
const {privateText}=require('./privacy.cjs')
const {phrase}=require('./recipes.cjs')
const sources=new Map([['tree','File proyek dan subfolder'],['files','File di akar proyek'],['folders','Folder di akar proyek'],['scripts','Skrip npm'],['tests','Skrip pengujian']])
const modes=new Map([['list','Daftar'],['count','Jumlah'],['extensions','Kelompok ekstensi']])
function command(text){
  const value=text.trim().replace(/\s+/g,' ').toLowerCase()
  const request=value.replace(/^(?:(?:tolong|coba|ada) )?/,'').replace(/^(?:berapa(?: banyak| jumlah)?|count) /,'hitung ').replace(/^list /,'daftar ').replace(/\b(?:files?|berkas)\b/,'file').replace(/ (?:di )?proyek ini[?!]?$/,'').replace(/[?!]$/,'')
  const target=scan.query(value)||simple(request)
  if(target&&target.filter==='suffix'&&!tools.protectedFile('x'+target.value))return {target}
  const create=/^(?:buat(?:kan)?|perbarui|ubah) tool ([a-z][a-z0-9 -]{1,37}?) untuk (.{3,380})$/.exec(value)
  if(create&&!value.includes('=>'))return {name:create[1].trim(),goal:create[2]}
  const call=/^(?:pakai|gunakan|jalankan) tool ([a-z][a-z0-9 -]{1,37})[.!]?$/.exec(value)
  if(call)return {name:call[1].trim()}
}
function parse(text){
  try{
    if(typeof text!=='string'||text.length>800)return
    const raw=JSON.parse(text.trim().replace(/^\x60{3}(?:json)?\s*|\s*\x60{3}$/g,''))
    if(!raw||Object.keys(raw).some(k=>!['source','filter','value','mode','order'].includes(k)))return
    const {source,filter='all',value='',mode,order='asc'}=raw
    if(!sources.has(source)||!modes.has(mode)||!['asc','desc'].includes(order)||mode==='extensions'&&source!=='files')return
    if(!['all','prefix','suffix','contains'].includes(filter)||typeof value!=='string'||(filter==='all'?value!=='':!/^[a-z0-9.][a-z0-9. _:-]{0,36}$/i.test(value)))return
    return {source,filter,value:value.toLowerCase(),mode,order}
  }catch{return}
}
function simple(goal){
  const local=scan.query(goal)
  if(local)return local
  const m=/^(?:meng)?(hitung|daftar(?:kan)?) (?:semua )?(file|berkas|folder|skrip tes|skrip npm)(?: (?:dengan ekstensi )?(\.[a-z0-9]{1,9}))?$/.exec(goal)
  if(!m||m[3]&&(tools.protectedFile('x'+m[3])||!['file','berkas'].includes(m[2])))return
  return parse(JSON.stringify({source:({'skrip npm':'scripts','skrip tes':'tests',folder:'folders'})[m[2]]||'files',
    mode:m[1]==='hitung'?'count':'list',filter:m[3]?'suffix':'all',value:m[3]||''}))
}
function prompt(goal){
  return 'Susun satu program deklaratif. Balas hanya JSON, tanpa tool, tanpa perintah, tanpa markdown. '+
  'Schema {"source":"files|folders|scripts|tests","filter":"all|suffix|prefix|contains","value":"","mode":"list|count|extensions","order":"asc|desc"}. '+
  'Satu pilihan per kolom. Hanya nama di akar proyek atau nama skrip npm. value adalah teks literal untuk filter, kosong jika all. extensions hanya untuk files. Jika di luar kemampuan, balas null. Permintaan pengguna '+JSON.stringify(goal)
}
function describe(p){
  const label={prefix:'diawali',suffix:'diakhiri',contains:'mengandung',all:'semua'}[p.filter]
  return [sources.get(p.source),label+(p.value?' “'+p.value+'”':''),modes.get(p.mode)+(p.mode==='count'?'':p.order==='asc'?' A–Z':' Z–A')].join(' → ')
}
function compute(p,names){
  const list=names.filter(name=>{
    const s=name.toLowerCase()
    return p.filter==='all'||(p.filter==='suffix'?s.endsWith(p.value):p.filter==='prefix'?s.startsWith(p.value):s.includes(p.value))
  })
  if(p.mode==='count')return String(list.length)
  let items=list
  if(p.mode==='extensions'){
    const groups=new Map()
    for(const name of list){
      const suffix=require('node:path').extname(name).toLowerCase()||'Tanpa ekstensi'
      groups.set(suffix,(groups.get(suffix)||0)+1)
    }
    items=Array.from(groups,([k,v])=>k+' · '+v)
  }
  items.sort((a,b)=>a.localeCompare(b))
  if(p.order==='desc')items.reverse()
  const sample=items.slice(0,50).join('\n')
  return sample.slice(0,3000)+(items.length>50||sample.length>3000?'\n…':'')||'Tidak ada yang cocok.'
}
async function run(p,ctx){
  ctx.signal.throwIfAborted()
  if(!ctx.valid())throw Error('Sesi berubah.')
  const isScript=['scripts','tests'].includes(p.source)
  let names,partial
  if(isScript){
    const [result]=await tools.workflow(['project.'+p.source],{folder:ctx.folder,signal:ctx.signal})
    names=/^(Tidak ada skrip tes yang dikenal|Belum ada skrip npm)\.$/.test(result.text)?[]:result.text.split('\n')
    partial=names.length>=40||result.text.length===2800
  }else if(p.source==='tree'){
    const data=await scan.scan(ctx)
    names=data.names
    partial=data.partial
  }else{
    const files=await tools.files(ctx.folder)
    names=files.filter(r=>r.dir===(p.source==='folders')).map(r=>tools.clean(r.name,{filename:true}))
    partial=files.length>=350
  }
  ctx.signal.throwIfAborted()
  if(!ctx.valid())throw Error('Sesi berubah.')
  return {output:compute(p,names),partial}
}
function overview(rows=[]){
  return rows.map(({id,name,versions,uses,source})=>({id,name,uses,source:source||'Pengguna',version:versions.at(-1).n,canRollback:versions.length>1,summary:describe(versions.at(-1).program),history:versions.slice().reverse().map(v=>({version:v.n,summary:describe(v.program),passed:v.passed||0,failures:v.failures||0,ms:v.passed?Math.round(v.elapsed/v.passed):0,last:v.last||0}))}))
}
function edit(rows,id,op){
  const index=rows.findIndex(x=>x.id===id)
  if(index<0)throw Error('Tool tidak ditemukan.')
  if(op==='remove')rows.splice(index,1)
  else if(op==='rollback'&&rows[index].versions.length>1)rows[index].versions.pop()
  else throw Error('Versi sebelumnya tidak tersedia.')
}
// Test on a sample project first, then save. These rules only list, count or group names.
async function store(name,p,digest,source,ctx,row,replace){
  const {learning,signal,activity}=ctx
  const check=()=>{signal.throwIfAborted();if(!ctx.valid())throw Error('Proyek atau sesi berubah.')}
  const active=row?.versions.at(-1)
  activity('Menguji aturan di proyek contoh','agent')
  await lab.fixture(signal,async({folder})=>{
    const names={tree:['sentinel.txt','package.json'],files:['sentinel.txt','package.json'],folders:[],tests:['test:sample'],scripts:['start','test:sample']}[p.source]
    const {output}=await run(p,{...ctx,folder})
    if(output!==compute(p,names)||output.includes('.env'))throw Error('Hasil contoh tidak konsisten.')
  })
  check()
  const n=Math.max(active?.n||0,row?.lastVersion||0)+1
  await learning.editPrograms(rows=>{
    check()
    const current=rows.find(r=>r.name===name)
    if(current?.versions.at(-1).key!==active?.key||current&&!replace)throw Error('Versi berubah. Tinjau ulang.')
    if(!current&&rows.length>=40)throw Error('Hapus tool yang tidak dipakai dari menu perintah.')
    const target=current||{id:randomUUID(),name,uses:0,versions:[]}
    target.source=source
    target.lastVersion=n
    target.versions=[...target.versions,{key:randomUUID(),n,program:p,digest}].slice(-5)
    if(!current)rows.unshift(target)
  })
  return n
}
// A rule offered by any model during normal work. Never replaces a tool that already exists.
async function learn(proposal,ctx,source){
  const name=typeof proposal?.name==='string'?proposal.name.trim().toLowerCase():''
  const p=parse(JSON.stringify(proposal?.program??null))
  if(!/^[a-z][a-z0-9 -]{1,37}$/.test(name)||!phrase(name)||!p||p.source==='tree'||p.filter!=='all'&&privateText(p.value))return false
  if(!ctx.agent||!await ctx.learning.enabled())return false
  const all=await ctx.learning.programs()
  if(all.length>=40||all.some(r=>r.name===name||JSON.stringify(r.versions.at(-1).program)===JSON.stringify(p)))return false
  await store(name,p,'',source,ctx)
  return name
}
async function handle(cmd,ctx,generate){
  const {learning,signal,activity}=ctx
  const check=()=>{signal.throwIfAborted();if(!ctx.valid())throw Error('Proyek atau sesi berubah.')}
  const all=await learning.programs()
  const sameAs=p=>all.find(r=>JSON.stringify(r.versions.at(-1).program)===JSON.stringify(p))
  const row=cmd.target?await learning.enabled()?sameAs(cmd.target):undefined:all.find(r=>r.name===cmd.name)
  if(!row&&!cmd.goal){
    if(!cmd.target)return
    if(!ctx.agent)return 'Pilih mode Agent untuk membaca nama file proyek.'
    check()
    activity('Membaca '+sources.get(cmd.target.source).toLowerCase(),'agent')
    const {output,partial}=await run(cmd.target,ctx)
    check()
    ctx.ran?.(cmd.target)
    return describe(cmd.target)+'\n\n    '+output.replace(/[\r\n]+/g,'\n    ')+(partial?'\n\nHasil sebagian. Batas pemindaian tercapai atau ada folder yang tidak dapat dibaca.':'')
  }
  if(!ctx.agent)return 'Pilih mode Agent untuk membuat atau menggunakan tool proyek.'
  if(!await learning.enabled())return 'Aktifkan Training di pengaturan proyek untuk menggunakan tool khusus.'
  const active=row?.versions.at(-1)
  check()
  if(cmd.goal){
    const digest=require('node:crypto').createHash('sha256').update(cmd.goal).digest('hex')
    const matching=all.find(r=>r.versions.at(-1).digest===digest)
    const p=simple(cmd.goal)||matching?.versions.at(-1).program||await generate(cmd.goal)
    if(p?.source==='tree'&&!simple(cmd.goal))throw Error('Minta pemindaian subfolder secara eksplisit.')
    if(!p)throw Error('Belum ada program yang valid. Coba “buat tool total js untuk hitung file .js”.')
    const equivalent=sameAs(p)
    if(equivalent)return 'Tool **'+equivalent.name+'** sudah tersimpan dengan aturan yang sama. Gunakan **pakai tool '+equivalent.name+'**.'
    check()
    const n=await store(cmd.name,p,digest,'Pengguna',ctx,row,true)
    return 'Tool **'+cmd.name+'** v'+n+' lulus uji dan tersimpan otomatis di proyek ini.\n\n'+describe(p)+'\n\nKetik **pakai tool '+cmd.name+'** di chat mana pun pada proyek ini.'
  }
  const p=parse(JSON.stringify(active.program))
  if(!p)throw Error('Aturan tidak valid.')
  activity('Memakai '+row.name+' · v'+active.n,'agent')
  const started=Date.now()
  let result
  try{result=await run(p,ctx)}
  catch(error){
    if(!signal.aborted&&ctx.valid())await learning.editPrograms(rows=>{
      const version=rows.find(r=>r.id===row.id)?.versions.at(-1)
      if(version?.key===active.key)version.failures=(version.failures||0)+1
    }).catch(()=>{})
    throw error
  }
  const {output,partial}=result
  await learning.editPrograms(rows=>{
    check()
    const target=rows.find(r=>r.id===row.id)
    if(target?.versions.at(-1).key!==active.key)throw Error('Tool sudah berubah.')
    const version=target.versions.at(-1)
    version.passed=(version.passed||0)+1
    version.elapsed=(version.elapsed||0)+Math.max(1,Date.now()-started)
    version.last=Date.now()
    target.uses++
  })
  if(cmd.target)ctx.ran?.(p)
  return '**'+row.name+'** · v'+active.n+' · lokal\n\n'+describe(p)+'\n\n    '+output.replace(/[\r\n]+/g,'\n    ')+(partial?'\n\nHasil sebagian. Batas pemindaian tercapai atau ada folder yang tidak dapat dibaca.':'')
}
module.exports={learn,run,describe,parse,command,simple,prompt,handle,overview,edit}
