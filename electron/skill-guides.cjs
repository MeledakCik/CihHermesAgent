// Short guides inside the skill pack, chosen by specific words. A light guide joins a normal quick answer.
// The others belong to an engineering skill, which is then loaded with the one reference that fits.
const fs=require('node:fs/promises'),path=require('node:path')
const LIMIT=4500
const making=String.raw`(?:buat(?:kan|in)?|bikin(?:in|kan)?|tulis(?:kan|in)?|susun(?:kan|in)?|rapikan|rapi(?:h)?in|perbaiki|benerin|review|periksa|cek|revisi|contoh(?:in)?|rancang(?:kan)?|siap(?:kan|in)|bantu(?:in)?|minta|butuh|create|write|draft)`
const near=(what,before=making)=>new RegExp(String.raw`\b${before}\b[^.!?\n]{0,60}\b(?:${what})\b`,'i')
const GUIDES=[
  {label:'CV dan lamaran',skill:'natural-writing',ref:'c23',light:true,test:near('cv|curriculum vitae|resume kerja|surat lamaran|cover letter|lamaran kerja')},
  {label:'Surat resmi',skill:'natural-writing',ref:'c24',light:true,test:near(String.raw`surat (?:resmi|dinas|undangan|izin|permohonan|kuasa|pernyataan|keterangan|pengunduran diri|resign|penawaran|tugas|pemberitahuan)`)},
  {label:'Tulisan jualan',skill:'natural-writing',ref:'c25',light:true,test:near(String.raw`deskripsi produk|copywriting|teks (?:iklan|promo|jualan)|kata[- ]kata (?:promo|jualan)|halaman penjualan|iklan (?:produk|jualan)`)},
  {label:'Konten media sosial',skill:'natural-writing',ref:'c26',light:true,test:near(String.raw`kalender konten|jadwal konten|ide konten|(?:naskah|script|skrip) (?:tiktok|reels?|shorts|video pendek)|konten (?:instagram|ig|tiktok|medsos|media sosial|linkedin)|carousel`)},
  {label:'Notulen',skill:'natural-writing',ref:'c27',light:true,test:/\b(?:notulen|notulensi|risalah rapat|(?:ringkas|rangkum|rapikan|rapiin|susun)\w*[^.!?\n]{0,40}\b(?:hasil|catatan|transkrip) (?:rapat|meeting))\b/i},
  {label:'Ragam bahasa Indonesia',skill:'natural-writing',ref:'c48',light:true,test:/\b(?:terjemahan(?:nya)? (?:yang )?kaku|(?:kayak|kaya|seperti|mirip) (?:hasil )?google translate|microcopy|glosarium|ragam bahasa)\b/i},
  {label:'Tulisan natural',skill:'natural-writing',ref:'g',light:true,test:/\b(?:(?:biar|supaya|agar) (?:lebih |kedengaran |terdengar |bahasanya )*(?:natural|luwes)|(?:terdengar|kedengaran|keliatan|kelihatan|kayak|kaya) (?:seperti |kayak |kaya |buatan |tulisan )*(?:ai|chatgpt|robot))\b/i},
  {label:'Belajar lewat praktik',skill:'academic-writing',ref:'c30',light:true,test:/\b(?:(?:buat|bikin|susun)\w*[^.!?\n]{0,30}(?:rencana|kurikulum|roadmap) belajar|(?:aku|saya|gue|gw|mau|pengen|ingin) (?:mau |pengen |ingin )?belajar [^.!?\n]{3,60}\bdari nol)\b/i},
  {label:'Modul ajar dan soal',skill:'academic-writing',ref:'c31',light:true,test:near(String.raw`modul ajar|rpp|rubrik penilaian|(?:bank |kumpulan |latihan )?soal (?:latihan|ujian|ulangan|kuis|pilihan ganda|esai|uts|uas|matematika|ipa|ips)|kisi[- ]kisi`,String.raw`(?:buat(?:kan|in)?|bikin(?:in|kan)?|tulis(?:kan|in)?|susun(?:kan|in)?|contoh(?:in)?|rancang(?:kan)?)`)},
  {label:'Validasi ide usaha',skill:'research-data-analysis',ref:'c32',light:true,test:/\b(?:validasi (?:ide|usaha|bisnis|produk)|(?:ide|rencana) (?:usaha|bisnis)[^.!?\n]{0,40}\b(?:layak|laku|jalan|bagus|masuk akal)|(?:usaha|bisnis)[^.!?\n]{0,40}\blayak (?:tidak|gak|ga|nggak|dijalankan|dicoba))\b/i},
  {label:'Rapikan file',skill:'mcp-workspace',ref:'c28',light:true,test:/\b(?:cara|saran|ide|rencana|sistem)\b[^.!?\n]{0,40}\b(?:merapikan|rapiin|rapikan|menata|nata|mengarsipkan|arsip)\b[^.!?\n]{0,40}\b(?:file|berkas|folder|nota|struk|invoice|faktur|dokumen)\b/i},
  {label:'Buat skill sendiri',skill:'mcp-workspace',ref:'c29',light:true,test:/\b(?:simpan|simpen|jadikan|jadiin|bikin|buat)\w*\b[^\n]{0,80}\b(?:jadi|sebagai|sebuah|satu) skill\b|\b(?:bikin|buat)(?:kan|in)? skill\b/i},
  {label:'Rancangan dari ide',skill:'project-scaffolding',ref:'c22',light:true,test:/\b(?:(?:aku|saya|gue|gw) (?:punya|ada) ide (?:aplikasi|app|web|website|fitur|produk)|(?:ubah|jadikan|jadiin) ide[^.!?\n]{0,40}\b(?:rancangan|rencana|spek))\b/i},
  {label:'Spesifikasi produk',skill:'project-scaffolding',ref:'c40',light:true,test:/\b(?:prd|rice score|moscow|definition of done|product requirements?|spesifikasi produk)\b/i},
  {label:'Aturan data pribadi dan lisensi',skill:'application-security',ref:'c39',light:true,test:/\b(?:uu pdp|undang-undang pelindungan data pribadi|gdpr|lisensi (?:open[- ]source|mit|gpl|agpl|apache)|(?:mit|gpl|agpl|apache) licen[sc]e)\b/i},
  {label:'Uji A/B dan ukuran sampel',skill:'research-data-analysis',ref:'c44',light:true,test:/\b(?:a\/b test(?:ing)?|uji a\/b|ukuran sampel|jumlah sampel|sample size|power analysis)\b/i},

  {label:'Keamanan: insiden',skill:'incident-response-and-forensics',ref:'c35',test:/\b(?:(?:server|akun|website|web|situs|laptop|komputer|hp|token|sistem|database)\b[^.!?\n]{0,40}\b(?:di-?hack|kena hack|dibobol|diretas|kebobolan|disusupi|ransomware|malware|dipakai orang lain)|login asing|indikator kompromi|\bioc\b|containment|forensik|apk (?:mencurigakan|berbahaya|palsu))\b/i},
  {label:'Pipeline data',skill:'database-and-storage',ref:'c38',test:/\b(?:etl|elt|change data capture|cdc|backfill|pipeline data|data pipeline)\b/i},
  {label:'Mesin database',skill:'database-and-storage',ref:'c51',test:/\b(?:turso|libsql|sqlite|upstash|pgbouncer)\b[^.!?\n]{0,80}\b(?:lock(?:ed)?|migrasi|migration|replica|wal|transaksi|pool|ttl|query|index|indeks|skema|schema)\b/i},
  {label:'Database',skill:'database-and-storage',ref:'c7',test:/\b(?:n\+1|(?:query|kueri)[^.!?\n]{0,40}\b(?:lambat|lemot|pelan|\d+ ?detik)|(?:lambat|lemot|optimalkan|optimasi)[^.!?\n]{0,30}\b(?:query|kueri|sql)|explain analyze|(?:indeks|index) (?:komposit|composite|database|tabel)|(?:skema|schema|migrasi|migration) (?:database|db|tabel|sql)|normalisasi (?:tabel|database)|tanpa downtime|zero[- ]downtime|invalidasi cache|cache redis)\b/i},
  {label:'Dokumen dari kode',skill:'api-backend-architecture',ref:'c9',test:/\b(?:generate|generator|parsing|parser|ekstrak)\b[^.!?\n]{0,30}\b(?:pdf|docx|latex)\b[^.!?\n]{0,40}\b(?:kode|code|library|backend|node|python|api|server)\b/i},
  {label:'API dan backend',skill:'api-backend-architecture',ref:'c8',test:/\b(?:(?:rancang|desain|design|kontrak|contract)\w*[^.!?\n]{0,30}\b(?:api|endpoint|graphql|grpc|webhook)|openapi|cursor pagination|pagination[^.!?\n]{0,30}\bcursor|idempoten\w*|circuit breaker|rate limit(?:ing|er)\b[^.!?\n]{0,30}\bapi|versi(?:oning)? api)\b/i},
  {label:'Cari akar masalah',skill:'debugging-and-observability',ref:'c10',test:/\b(?:memory leak|kebocoran memori|race condition|deadlock|akar masalah|root cause|post-?mortem|opentelemetry|structured logging|flame ?graph|memori(?:nya)? naik terus)\b/i},
  {label:'Fitur berbasis LLM',skill:'ai-llm-engineering',ref:'c12',test:/\b(?:rag|chunking|vector database|embedding(?:s)?|eval(?:uasi)? prompt|dataset evaluasi|structured output|prompt injection)\b[^\n]*\b(?:aplikasi|app|fitur|chatbot|produk|kode|sistem|bot|dokumen|pencarian|jawaban|model|api|retrieval)\b|\b(?:aplikasi|app|fitur|chatbot|produk|kode|sistem|bot|jawaban)\b[^\n]*\b(?:rag|chunking|vector database|embedding(?:s)?|structured output|prompt injection)\b/i},
  {label:'Siapkan rilis',skill:'release-engineering',ref:'c13',test:/\b(?:semver|semantic versioning|changelog|catatan rilis|release notes?|rencana rollback|rollback plan|(?:siapkan|siapin|persiapan|checklist|cek) rilis|sebelum (?:di)?rilis)\b/i},
  {label:'Rapikan kode lama',skill:'code-refactoring-and-legacy',ref:'c33',test:/\b(?:refactor(?:ing)?|refaktor|kode lama|legacy code|codemod|circular dependency|kode mati|dead code|strangler)\b/i},
  {label:'Performa dan biaya',skill:'performance-and-cost-engineering',ref:'c34',test:/\b(?:cold start|bundle size|ukuran bundle|egress|finops|biaya (?:cloud|server|per (?:1[.,]?000|seribu) (?:request|permintaan))|cache cdn|cdn cache)\b/i},
  {label:'Dokumen teknis',skill:'technical-docs-and-adr',ref:'c36',test:/\b(?:adr|architecture decision record|rfc teknis|(?:tulis|buat|bikin|susun)\w* (?:rfc|runbook|dokumentasi (?:teknis|arsitektur|onboarding))|runbook|diagram (?:c4|arsitektur))\b/i},
]
// "Apa itu …" asks for a sentence or two. A whole procedure would only get in the way.
const definition=/^\s*(?:apa (?:itu|sih|arti(?:nya)?|kepanjangan)|apakah|arti(?:nya)?|kepanjangan|pengertian|what is|what's|maksud(?:nya)?)\b/i
function choose(text,{light}={}){
  text=String(text||'').trim()
  if(!text||text.length>4000||definition.test(text)&&text.length<120)return null
  // Only the request itself decides, not a pasted document under it.
  const head=text.slice(0,600)
  return GUIDES.find(g=>(light===undefined||!!g.light===light)&&g.test.test(head))||null
}
async function read(guide,skills){
  const row=skills.find(s=>s.id===guide.skill&&!s.own)
  if(!row)return ''
  const dir=path.join(path.dirname(row.path),'references')
  const file=(await fs.readdir(dir).catch(()=>[])).find(name=>name.startsWith('part-'+guide.ref+'-')&&name.endsWith('.md'))
  return file?(await fs.readFile(path.join(dir,file),'utf8')).slice(0,LIMIT):''
}

const SKIP=new Set('yang untuk dari dengan dalam pada agar saya bisa buat bikin tolong cara skill punya dan atau kalau saat waktu semua satu lagi dong nanti sudah belum akan juga please this that with from into your have will about'.split(' '))
const words=value=>new Set((String(value).toLowerCase().match(/[a-z0-9]{3,}/g)||[]).filter(w=>!SKIP.has(w)))
// A skill the user saved. Its name in the sentence is enough; otherwise the sentence must share most of its description.
function chooseOwn(text,skills){
  const low=' '+String(text||'').toLowerCase().replace(/[^a-z0-9]+/g,' ')+' '
  const own=skills.filter(s=>s.own)
  const named=own.filter(s=>{
    const name=' '+s.id.replaceAll('-',' ')+' '
    return low.includes('skill'+name)||name.trim().split(' ').length>=2&&low.includes(name)
  }).sort((a,b)=>b.id.length-a.id.length)[0]
  if(named)return named
  if(low.length>400)return null
  const query=words(text)
  let best=null,top=0
  for(const s of own){
    const about=words(s.id.replaceAll('-',' ')+' '+s.description)
    let hit=0;for(const w of query)if(about.has(w))hit++
    if(hit>=3&&hit/Math.max(1,query.size)>=.5&&hit>top){best=s;top=hit}
  }
  return best
}
const body=text=>String(text).replace(/^\uFEFF?---\s*\r?\n[\s\S]*?\r?\n---\s*/,'').trim()
module.exports={GUIDES,LIMIT,choose,read,chooseOwn,body}
