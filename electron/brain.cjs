const {analyze}=require('./work-intent.cjs')
const tools=require('./workspace-tools.cjs')
const crypto=require('node:crypto')
const aliases=[
  ['skrip tes',/\b(?:test scripts?|testing scripts?|perintah (?:untuk )?(?:tes|pengujian)|daftar pengujian|skrip pengujian|skrip uji|skrip tes|scripts? tes)\b/g],
  ['struktur proyek',/\b(?:susunan (?:folder|direktori|proyek)|project structure|struktur direktori|struktur folder|peta folder)\b/g],
  ['dependensi',/\b(?:pustaka|libraries|libs|library|dependencies|dependency|modul npm|daftar paket|paket npm|packages|paket proyek|ketergantungan)\b/g],
  ['file',/\b(?:source files|files|berkas|nama dokumen|berkas utama|isi direktori utama)\b/g],
  ['skrip',/\b(?:perintah npm|npm scripts?|scripts?|script npm)\b/g],
  ['versi cli',/\b(?:versi terminal|versi alat|cli versions?)\b/g],
  ['dan',/\b(?:and|plus|beserta|serta|berikut juga)\b/g],
  ['cek',/\b(?:perlihatkan|lihatkan|list|show|display|check|tampilin|tunjukin|kasih tahu|tunjukkan|paparkan|identifikasi)\b/g],
  ['proyek',/\b(?:repositori|repo|project)\b/g],
  ['',/\b(?:please|me|the|of|my|in|this|current|dong|yuk|sekarang juga)\b/g]
]
function canonical(text){
  let q=String(text).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').slice(0,2500)
  for(const [to,pattern] of aliases)q=q.replace(pattern,to)
  return q.replace(/\s+/g,' ').trim()
}
function semantics(text){
  const exact=analyze(text)
  if(exact.protected||exact.steps||text.length>600||/\b(jangan|tidak|tanpa|skip|kecuali|except|only|ignore|no|don't|not|hapus|pasang|run|jalankan)\b/i.test(text))return exact
  const match=analyze(canonical(text))
  return match.steps?{...match,semantic:true}:exact
}
const words=text=>new Set(canonical(text).split(/[^\p{L}\d]+/u).filter(k=>k.length>2&&!/^(cek|dan|untuk|dari|proyek|ini|yang|saya|nama|daftar|apa|aja|bisa|tolong)$/.test(k)))
function similarity(a,b){
  const left=words(a),right=words(b)
  return [...left].filter(k=>right.has(k)).length/Math.sqrt((left.size||1)*(right.size||1))
}
function relevance(row,text){
  const history=(row.outcomes||[]).slice(-20)
  const confidence=(history.filter(Boolean).length+1)/(history.length+2)
  const mean=(row.costMs||0)/Math.max(1,row.samples||0)
  return Math.round(100*(.7*similarity(row.tool.trigger+' '+row.tool.steps.map(k=>tools.tasks[k][0]).join(' '),text)+.23*confidence+.07/(1+mean/700)))
}
const {context}=require('./recall.cjs')
const roles=[
  {title:'Struktur',ids:['project.files','project.structure']},
  {title:'Dependensi',ids:['project.packages','project.scripts']},
  {title:'Pengujian',ids:['project.tests']}
]
const jobType=text=>/^(?:(?:tolong|coba) )?(?:evaluasi proyek|analisis tim|tinjau kesiapan rilis|cek kesehatan proyek|audit tim)(?: ini)?[.!]?$/i.test(text.trim())
function teamReport(result){
  const found=id=>result.find(r=>r.id===id)?.text||''
  const scripts=found('project.scripts').split('\n')
  const tests=found('project.tests')
  const node=!!found('project.packages')
  const testList=tests&&!tests.startsWith('Tidak ada')?tests.split('\n'):[]
  const details=[found('project.structure').split('\n')[0]+' · '+(/^readme\b/im.test(found('project.files'))?'README terdeteksi':'README belum terlihat'),
    node?found('project.packages').split('\n').map(t=>t.split(' · ')[0]).join(' · '):'Tidak ada package.json yang terlihat. Pemeriksaan npm dilewati.',
    node?(testList.length?testList.length+' skrip pemeriksaan · '+testList.slice(0,6).join(', '):'Skrip tes belum terdeteksi.'):'Belum diperiksa untuk proyek non-Node.']
  const next=!node?'Periksa petunjuk pada berkas proyek sebelum memilih alat uji.':!testList.length?'Tentukan skrip pengujian terlebih dahulu.':scripts.includes('test')?'Coba “uji proyek” dan tinjau skrip sebelum dijalankan.':'Tinjau skrip pemeriksaan yang tersedia sebelum menjalankannya.'
  return {details,next,hasTests:!!testList.length,build:scripts.includes('build')}
}
function reportText(report){
  return '**Evaluasi proyek**\n\n'+report.details.map((v,i)=>'**'+roles[i].title+'** · '+v.replace(/[\\*_\x60[\]<>]/g,'')).join('\n\n')+
    '\n\n**Langkah berikutnya** · '+report.next+'\n\nPemeriksaan hanya membaca struktur dan konfigurasi. Belum ada skrip yang dijalankan.'
}
async function evaluate({folder,signal,valid,activity,learning,trace},previous,save=async()=>{}){
  const check=()=>{signal?.throwIfAborted();if(!valid())throw Error('Proyek atau akun berubah.')}
  check()
  let node
  const fingerprint=async()=>{
    const files=await tools.files(folder)
    node=files.some(f=>!f.dir&&f.name==='package.json')
    const packageText=node?await tools.preview(folder,'package.json',true):''
    return crypto.createHash('sha256').update(JSON.stringify(files)).update(packageText).digest('hex')
  }
  const key=await fingerprint()
  const results=previous?.key===key?previous.results.slice():[]
  const completed=previous?.key===key?previous.completed:0
  for(let i=completed;i<roles.length;i++){
    check()
    const {title,ids}=roles[i]
    activity?.('Pemeriksa '+title.toLowerCase()+' · '+(i+1)+'/3','agent')
    if(i===0||node){
      const rows=await tools.workflow(ids,{folder,signal,smart:true,valid,learning,trace,source:'chat'})
      check()
      if(rows.length!==ids.length||!rows.every((r,n)=>r.id===ids[n]&&r.text.trim()))throw Error('Hasil pemeriksaan belum lengkap.')
      results.push(...rows)
    }
    check()
    await save({key,results:[...results],completed:i+1})
  }
  check()
  if(key!==await fingerprint())throw Error('Berkas berubah selama pemeriksaan. Ulangi dengan data terbaru.')
  check()
  return teamReport(results)
}
module.exports={canonical,semantics,relevance,context,jobType,evaluate,reportText,roles}
