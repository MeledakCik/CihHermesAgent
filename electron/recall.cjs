const {randomUUID}=require('node:crypto')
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
function context(history,query,max=7600){
  const pairs=[],q=vector(query)
  for(const turn of history.slice(-96)){
    if(turn.role==='user')pairs.push({turns:[turn],order:pairs.length})
    else if(turn.role==='assistant'&&pairs.at(-1)?.turns.length===1)pairs.at(-1).turns.push(turn)
  }
  const newest=pairs.at(-1)
  for(const pair of pairs){
    const [goal,reply]=pair.turns
    pair.score=pair===newest?2:Math.max(similarity(q,vector(goal.text)),reply?.text?similarity(q,vector(reply.text))*.72:0)
  }
  const picks=[]
  let room=max
  for(const pair of pairs.sort((a,b)=>b.score-a.score||b.order-a.order)){
    if(room<4||picks.length===4)break
    if(pair.score<.08&&pair.order<newest.order-1)continue
    const cap=pair===newest?Math.min(2400,Math.floor(max*.38)):Math.min(900,Math.floor(room/pair.turns.length))
    const turns=pair.turns.map(t=>{
      const text=t.text.length<=cap?t.text:t.text.slice(0,cap-1)+'…'
      room-=text.length
      return {...t,text}
    })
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
const sensitive=/(?:password|sandi|token|cookie|rahasia|secret|api[ _-]?key|authorization|bearer|otp|private key|password|\bpin\b|https?:\/\/|[\w.+-]+@[\w.-]+|\d{8}|[a-z0-9_-]{32})/i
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
    return hits.length?'**Catatan proyek**\n\n'+hits.map(row=>'    '+row.text).join('\n\n'):'Tidak ada catatan yang cocok di proyek ini.'
  }
  if(cmd.text.length>360||cmd.text.length<3||sensitive.test(cmd.text))return 'Gunakan catatan singkat (3–360 karakter), tanpa data akun, tautan atau kunci akses.'
  check()
  if(rows.some(r=>r.text.toLowerCase()===cmd.text.toLowerCase()))return 'Keputusan ini sudah tersimpan.'
  if(!await ask({kind:'desktop',title:'Simpan catatan proyek?',info:'Tersimpan lokal untuk akun dan proyek aktif. Cari dengan “cari catatan” di chat berikutnya.',detail:cmd.text,button:'Simpan catatan'}))return 'Catatan tidak disimpan.'
  await learning.editNotes(list=>{
    check()
    if(list.length>=80)throw Error('Batas 80 catatan tercapai. Pilih catatan untuk dilupakan lewat Ctrl+K.')
    if(!list.some(r=>r.text.toLowerCase()===cmd.text.toLowerCase()))list.unshift({id:randomUUID(),text:cmd.text,time:Date.now()})
  })
  return 'Catatan tersimpan di proyek ini. Gunakan **cari catatan** di chat baru.'
}
module.exports={context,vector,similarity,rank,command,handle,selectMemory}
