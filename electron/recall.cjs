const {randomUUID,createHash}=require('node:crypto')
const fs=require('node:fs/promises')
const path=require('node:path')
const {protectedFile}=require('./workspace-tools.cjs')
// Sparse word + character n-gram vectors. Only explicit notes are retained across sessions.
const synonyms=[
 ['javascript','js','nodejs'],['typescript','ts'],['python','py'],['dependensi','paket','dependencies','pustaka','library'],
 ['test','tests','pengujian','tes','uji','testing'],['antarmuka','tampilan','ui','interface'],['basisdata','database','db','penyimpanan'],
 ['pilihan','pilih','keputusan','keputusannya','memilih'],['desain','design'],['masuk','login','signin'],['autentikasi','authentication','auth'],
 ['warna','palet','color','colours','colors'],['fitur','feature'],['mesin','engine'],['galat','kesalahan','error','bug','gagal'],
 ['perbaikan','solusi','atasi','memperbaiki','mengatasi','fix'],['berkas','file','files'],['harga','biaya','cost'],['tenggat','deadline'],
 ['toko','shop','store'],['laporan','report'],['jadwal','schedule'],['tugas','task','tasks'],['folder','direktori','directory'],
 ['skrip','script','scripts'],['gelap','dark'],['utama','primary'],['pelanggan','client','customer'],['sumber','referensi','reference']
]
const index=new Map(synonyms.flatMap(g=>g.map(v=>[v,g[0]])))
const ignore=new Set('apa yang bagaimana kemarin untuk akan itu ini dan atau dari ke dengan pada buat di ada tolong bisa tadi pakai gunakan lihat cari saya kita kamu coba mana ya dong tentang seperti apakah catatan proyek project apa saja berapa the a of in and is was our for this'.split(' '))
function vector(text){
  const v=new Map()
  const add=(k,n)=>v.set(k,(v.get(k)||0)+n)
  const words=String(text).slice(0,3000).normalize('NFKC').toLowerCase().replace(/\bbasis data\b/g,'basisdata').match(/[\p{L}\d]+/gu)||[]
  for(const token of new Set(words)){
    if(ignore.has(token)||token.length<2)continue
    const w=index.get(token)||token
    add(w,1)
    if(w.length>4)for(let i=0;i<w.length-2;i++)add('#'+w.slice(i,i+3),.18)
  }
  const length=Math.hypot(...v.values())||1
  for(const [k,n] of v)v.set(k,n/length)
  return v
}
function similarity(left,right){
  let n=0
  for(const [k,value] of left)n+=value*(right.get(k)||0)
  return n
}
function rank(notes,text){
  const q=vector(text)
  return notes.map(note=>({note,score:similarity(q,vector(note.text))})).filter(r=>r.score>.11)
    .sort((a,b)=>b.score-a.score||b.note.time-a.note.time).map(r=>r.note)
}
// What the model sees of the chat so far: the last three exchanges always (a follow-up like “yang kedua” or “cari
// lagu lain” only makes sense from them), plus up to three older exchanges that match the new request. Short
// requests are kept whole; long answers are cut, the newest least.
function context(history,query,max=7600){
  const pairs=[],q=vector(query)
  for(const turn of history.slice(-96)){
    if(turn.role==='user')pairs.push({turns:[turn],order:pairs.length})
    else if(turn.role==='assistant'&&pairs.at(-1)?.turns.length===1)pairs.at(-1).turns.push(turn)
  }
  if(!pairs.length)return []
  const newest=pairs.at(-1),recent=pairs.slice(-3)
  for(const pair of pairs){
    const [goal,reply]=pair.turns
    pair.score=pair===newest?3:recent.includes(pair)?2:Math.max(similarity(q,vector(goal.text)),reply?.text?similarity(q,vector(reply.text))*.72:0)
  }
  const picks=[]
  let room=max,older=0
  for(const pair of [...pairs].sort((a,b)=>b.score-a.score||b.order-a.order)){
    if(room<4||picks.length===6)break
    const old=!recent.includes(pair)
    if(old&&(pair.score<.08||older===3))continue
    const share=pair===newest?Math.min(2400,Math.floor(max*.34)):recent.includes(pair)?Math.min(1100,Math.floor(max*.16)):Math.min(700,Math.floor(max*.1))
    const turns=pair.turns.map(t=>{
      const cap=t.role==='user'?Math.max(share,Math.min(600,room)):share
      const text=t.text.length<=cap?t.text:t.text.slice(0,cap-1)+'…'
      room-=text.length
      return {...t,text}
    })
    if(old)older++
    picks.push({turns,order:pair.order})
  }
  return picks.sort((a,b)=>a.order-b.order).flatMap(x=>x.turns)
}
function selectMemory(text,query){
  if(text.length<=2600)return text
  const parts=text.split(/\n+|(?<=[.!?])\s+/).flatMap(p=>p.match(/.{1,440}/g)||[]).map((text,i)=>({text,time:-i}))
  const keep=new Set([parts[0],...rank(parts,query).slice(0,5)].filter(Boolean))
  return parts.filter(p=>keep.has(p)).map(p=>p.text).join('\n').slice(0,2600)
}
const {noteText}=require('./privacy.cjs')
// A note that names project files remembers how those files looked. When one changes, the note may be out of date.
async function fingerprint(folder,file){
  const rel=String(file).replace(/\\/g,'/').replace(/^\.\//,'')
  if(!folder||!rel||rel.split('/').some(part=>part==='..'||protectedFile(part)))return null
  try{
    const root=await fs.realpath(folder),full=await fs.realpath(path.join(root,rel))
    if(!full.startsWith(root+path.sep))return null
    const stat=await fs.stat(full)
    if(!stat.isFile()||stat.size>20_000_000)return null
    return createHash('sha256').update(await fs.readFile(full)).digest('hex').slice(0,16)
  }catch{return null}
}
async function filesOf(text,folder){
  const names=[...new Set(String(text).match(/[\w@.-]*[\w-]\/[\w@./-]*\.[a-z0-9]{1,6}\b|\b[\w-]+\.(?:[cm]?[jt]sx?|py|json|md|css|html|go|rs|java|kt|php|sql|ya?ml|toml)\b/gi)||[])].slice(0,6)
  const rows=[]
  for(const name of names){const hash=await fingerprint(folder,name);if(hash)rows.push({path:name,hash})}
  return rows
}
async function staleness(rows,folder){
  return Promise.all(rows.map(async row=>{
    if(!Array.isArray(row.files)||!row.files.length)return row
    const changed=[]
    for(const file of row.files.slice(0,6))if(await fingerprint(folder,file.path)!==file.hash)changed.push(file.path)
    return changed.length?{...row,stale:changed}:row
  }))
}
const shown=row=>row.text+(row.stale?.length?'\n    ⚠ Mungkin kedaluwarsa: '+row.stale.join(', ')+' sudah berubah sejak catatan ini dibuat.':'')

function command(value){
  const q=value.trim()
  const save=/^(?:ingat|simpan|catat) (?:catatan|keputusan|solusi)(?: proyek)?(?:\s*[:=-]\s*|\s+)(.+)$/i.exec(q)
  if(save)return {kind:'write',text:save[1].trim()}
  const find=/^(?:cari|lihat|tampilkan|baca) (?:catatan|keputusan|solusi)(?: proyek)?(?:\s+(?:tentang )?(.+))?$/i.exec(q)
  if(find)return {kind:'read',text:find[1]||''}
  const question=/^(?:apa (?:saja )?)?(?:keputusan|catatan) (?:tentang )?(.{2,120}?)(?: (?:di )?proyek ini)? (?:apa|apa saja|yang disimpan|yang tercatat)[?.]?$/i.exec(q)
  if(question)return {kind:'read',text:question[1]}
}
async function handle(cmd,ctx){
  const {learning,ask,signal,valid}=ctx
  const check=()=>{signal.throwIfAborted();if(!valid())throw Error('Proyek berubah.')}
  const rows=await learning.notes()
  if(!rows)return 'Aktifkan Training dan memori proyek terlebih dahulu.'
  if(cmd.kind==='read'){
    const hits=(cmd.text?rank(rows,cmd.text):rows).slice(0,6)
    const checked=await staleness(hits,ctx.folder)
    return checked.length?'**Catatan proyek**\n\n'+checked.map(row=>'    '+shown(row)).join('\n\n'):'Tidak ada catatan yang cocok di proyek ini.'
  }
  if(!noteText(cmd.text))return 'Gunakan catatan singkat (3–360 karakter), tanpa data akun, tautan atau kunci akses.'
  check()
  if(rows.some(r=>r.text.toLowerCase()===cmd.text.toLowerCase()))return 'Keputusan ini sudah tersimpan.'
  const sync=await learning.sharesMemory?.()===true
  const files=await filesOf(cmd.text,ctx.folder)
  if(!await ask({kind:'desktop',title:'Simpan catatan proyek?',info:(sync?'Tersimpan di perangkat ini dan ikut tersinkron terenkripsi ke akunmu.':'Tersimpan di perangkat ini.')+' Model AI yang kamu pilih akan membacanya saat tugasnya terkait.',detail:cmd.text,button:'Simpan catatan'}))return 'Catatan tidak disimpan.'
  await learning.editNotes(list=>{
    check()
    if(list.length>=80)throw Error('Batas 80 catatan tercapai. Pilih catatan untuk dilupakan lewat Ctrl+K.')
    if(!list.some(r=>r.text.toLowerCase()===cmd.text.toLowerCase()))list.unshift({id:randomUUID(),text:cmd.text,time:Date.now(),use:true,...(files.length?{files}:{}),...(sync?{sync:true}:{})})
  })
  return 'Catatan tersimpan di proyek ini. Gunakan **cari catatan** di chat baru.'
}
module.exports={context,vector,similarity,rank,command,handle,selectMemory,staleness,shown,filesOf}
