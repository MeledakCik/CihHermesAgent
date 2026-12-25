// Plain questions this app answers by itself, with or without a model: the time, sums, the state of this laptop and
// which projects are open. Nothing here leaves the laptop.
const os=require('node:os')
const path=require('node:path')
const fs=require('node:fs/promises')
const {execFile}=require('node:child_process')
const {clean,request}=require('./quick-actions.cjs')
const {clockIntent,answerClock,spoken}=require('./clock.cjs')
const editors={code:'VS Code','code - insiders':'VS Code Insiders',cursor:'Cursor',windsurf:'Windsurf',vscodium:'VSCodium',devenv:'Visual Studio',idea64:'IntelliJ IDEA',studio64:'Android Studio',
  pycharm64:'PyCharm',webstorm64:'WebStorm',phpstorm64:'PhpStorm',rider64:'Rider',goland64:'GoLand',clion64:'CLion',sublime_text:'Sublime Text'}
const opened=/\b(?:aktif|(?:di)?buka|terbuka|kebuka|jalan|berjalan|dikerja(?:kan|in)|kerjakan)\b/
const asks=/\b(?:apa|mana|cek|lihat|liat|info|kasih tau|kasih tahu|sebutkan)\b/
const acts=/\b(?:buat(?:kan|in)?|bikin(?:in)?|hapus|ubah|ganti|perbaiki|jalankan|jalanin|jelaskan|jelasin|ringkas|tutup|install|pasang|deploy|commit|push|cara|kenapa|mengapa|kode|file|server|port|situs|website)\b/
// What the app knows about itself. The server may send newer words for these answers, never a new kind of action.
const bundled=require('./base-knowledge.json')
const {similar}=require('./app-questions.cjs')
// Answers reworded in this version. The server may still hold the earlier text, which must not come back.
const reworded={'suara': '36fe164cc1b3c041', 'privasi': 'd8151a0296d2f5d7', 'pengingat': 'd81f8d9cc24b67eb','kirim-foto': '5a66069ce7b33815','baca-dokumen': '186eb5a090e74c83','hapus-tanpa-izin': 'bb4350e17fd8181b','balikin-perubahan': '6679451493395367'}
const stale=row=>reworded[row?.id]===require('node:crypto').createHash('sha256').update(String(row?.answer)).digest('hex').slice(0,16)
const validEntry=e=>e&&typeof e.id==='string'&&/^[a-z-]{3,40}$/.test(e.id)&&typeof e.title==='string'&&e.title.length<=80&&typeof e.answer==='string'&&e.answer.length>0&&e.answer.length<=900&&!/https?:|www\.|\]\(|[<>]/i.test(e.answer)&&
  Array.isArray(e.keys)&&e.keys.length>=2&&e.keys.length<=5&&e.keys.every(k=>typeof k==='string'&&k.length<=200&&/^[a-z0-9 |-]+$/.test(k)&&k.split('|').every(Boolean))
// Entries from the server replace the ones with the same id. An entry that is switched off there disappears here.
function mergeKnowledge(rows){
  const list=Array.isArray(rows)?rows.slice(0,200):[],off=new Set(list.filter(r=>r?.enabled===false).map(r=>r.id)),found=new Map([...bundled,...list.filter(r=>r?.enabled!==false&&validEntry(r)&&!stale(r))].map(e=>[e.id,e]))
  return [...found.values()].filter(e=>!off.has(e.id))
}
// “Cara hapus chat di WhatsApp” is about WhatsApp, not about this app.
// Only these may answer when code, a project or a website is named.
const aboutWork=new Set(['cari-proyek','cek-website','ingatan-catatan','ganti-proyek','website-publik','balikin-perubahan'])
const otherApp=/\b(?:wa|whatsapp|ig|instagram|tiktok|facebook|fb|telegram|youtube|shopee|tokopedia|twitter|discord|chrome|canva|figma|capcut|photoshop|photopea|vs ?code|windows ?(?:10|11)|wordpress|blogger|shopify|laravel)\b/
function knowledgeFor(text,entries=bundled){
  // Instructions for another device are different from Cik Hermes' local alarm syntax.
  if(typeof text==='string'&&/\b(?:hp|hape|android|ponsel|iphone)\b/i.test(text)&&/\b(?:alarm|pengingat|timer)\b/i.test(text))return null
  if(typeof text==='string'&&/\b(?:arduino|esp32|alarm (?:rumah|mobil|motor|kebakaran))\b/i.test(text))return null
  if(typeof text!=='string'||text.length>120||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/[?+]+/g,' ').replace(/\s+/g,' ').trim()
  const work=/\b(?:kode|python|javascript|react|php|java|laravel|node|script|skrip|fungsi|aplikasiku|website|proyek|project)\b/.test(q.replace(/\beditor kode\b/,''))
  const has=word=>new RegExp('(?:^|[^a-z0-9])(?:me|di|ter|ny)?'+word.trim()+'(?:kan|in|nya|ku)?(?=$|[^a-z0-9])').test(q)
  const other=otherApp.exec(q)?.[0]
  // A question that is nearly one of the examples, then the key words, then the looser comparison.
  const open=entries.filter(e=>(!work||aboutWork.has(e.id))&&(!other||e.keys.some(k=>k.split('|').includes(other))))
  return similar(text,open,{least:.93})||entries.find(e=>(!work||aboutWork.has(e.id))&&(!other||e.keys.some(k=>k.split('|').includes(other)))&&e.keys.every(group=>group.split('|').some(has)))||
    similar(text,open)
}
// Facts about the app for a question that no entry answers exactly. A model that gets them does not have to guess.
const plainWords=text=>new Set((String(text).toLowerCase().match(/[a-z0-9]{3,}/g)||[]).map(w=>w.replace(/(?:nya|kan|in|ku)$/,'')).filter(w=>w.length>2&&!/^(?:yang|untuk|dari|dengan|dan|atau|bisa|cara|gimana|bagaimana|kenapa|apa|ada|aku|saya|kamu|ini|itu|cik|hermes|lebih|kalau|kalo|tidak|nggak|gak|buka|pengaturan|aplikasi|sudah|udah|mau|lagi|juga|akan|harus|misal|tulis|pakai|model|akun)$/.test(w)))
const aboutApp=/\b(?:cik ?hermes|aplikasi ini|app ini|pengaturan(?:nya)? (?:kamu|cik)|fitur(?:mu| kamu)|(?:di|dari|lewat|pakai) (?:kamu|cik)|cik-(?:flash|pro|base))\b/i
function relatedFacts(text,entries=bundled){
  if(typeof text!=='string'||text.length>400||!aboutApp.test(text)||otherApp.test(clean(text))&&!/\bcik ?hermes\b/i.test(text))return ''
  const query=plainWords(text)
  const best=entries.map(e=>{const title=plainWords(e.title+' '+e.keys.join(' ')),body=plainWords(e.answer);let n=0;for(const w of query)n+=title.has(w)?3:body.has(w)?1:0;return {e,n}}).filter(row=>row.n>=3).sort((a,b)=>b.n-a.n).slice(0,3)
  return best.length?'Fakta tentang Cik Hermes dari aplikasi ini. Pakai kalau cocok, dan bilang belum tahu kalau tidak ada di sini:\n'+best.map(({e})=>'- '+e.title+': '+e.answer.replace(/\*\*/g,'')).join('\n'):''
}
// “Batre laptop tinggal berapa”, “ram laptopku berapa giga”, “sisa ruang disk c berapa”, “spek laptopku apa”.
const own='(?: (?:(?:di )?(?:laptop|pc|komputer)(?: ?(?:ku|saya|aku|gue|ini))?|ku|ini|disk|[cd]|disk [cd]|drive [cd]))*',left='(?: (?:tinggal|sisa(?:nya)?|masih|ada|kosong(?:nya)?|sekarang|sih|banyak|cukup|total(?:nya)?))*'
const state=new RegExp('^(?:cek |lihat |liat )?(?:sisa )?(?:(?:laptop|pc|komputer)(?: ini|ku)? )?(?:kapasitas )?(?:batre|baterai|baterainya|batrenya|ram|memori|penyimpanan|storage|ruang|disk|ssd|harddisk|hardisk)'+own+left+'(?: (?:berapa(?: (?:persen|giga|gb))?|brp|banyak (?:ga|gak|nggak)|cukup (?:ga|gak|nggak)|ga|gak|nggak))+$|^(?:spek|spesifikasi)(?:nya)?'+own+'(?: (?:apa|gimana|berapa))?(?: (?:aja|saja))?$')
// Looser words for the same question: “liat dulu sisa simpanannya di laptop ini”, “gimana kondisi penyimpanan dan ramnya”.
const part='(?:(?:batre|baterai|batrai|daya|ram|memori|penyimpanan|simpanan|storage|disk|ssd|hard ?disk|ruang (?:disk|kosong|penyimpanan))(?:nya|ku)?)'
const condition=new RegExp('\\b(?:sisa|kondisi|status|keadaan)\\s+(?:(?:dari|ruang)\\s+)?'+part+'\\b|\\b'+part+'\\s+(?:(?:laptop|pc|komputer)(?:ku|nya)?\\s+)?(?:(?:masih|tinggal|sisa|kosong|lagi|yang|ke|di)\\s*)*(?:berapa|cukup|banyak|dipakai|dipake|kepakai|kepake)\\b|\\bberapa\\s+(?:sisa\\s+)?'+part+'\\b')
const elsewhere=/\b(?:hapus|bersih\w*|kosongin|kosongkan|cara|kenapa|mengapa|kode|file|server|hosting|database|hp|ponsel|iphone|android|aplikasi|program|proses|siapa|makan|boros|rekomendasi|beli|ideal|standar|butuh|minimal)\b/
function baseIntent(text){
  if(typeof text!=='string'||text.length>160||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/\?+/g,'').trim()
  const cleanRequest=request(text).replace(/\bbrp\b/g,'berapa').replace(/\bskrg\b/g,'sekarang')
  const clock=clockIntent(cleanRequest)
  if(clock)return clock
  const sum=/^(?:(?:berapa|hitung(?:kan|in)?|hasil(?: dari)?)\s+)?([-\d\s.,+*/x×÷:()^%]+)(?:\s*(?:=|berapa))?$/.exec(q)
  if(sum&&/\d\s*[+*/x×÷:^%-]\s*[(\d-]/.test(sum[1])&&!/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$|^\d{1,2}:\d{2}$/.test(sum[1].trim())&&calculate(sum[1])!==null)return {op:'sum',text:sum[1].trim()}
  // “Berapa tujuh kali delapan”, “15 persen dari 200 ribu”.
  const said=spoken(cleanRequest)
    .replace(/^(?:apa(?:kah)? (?:hasil(?:nya)? (?:dari )?)|kalo |kalau )/,'')
    .replace(/^(hitung(?:kan|in)?) (?:dong|aja|saja) /,'$1 ')
    .replace(/\s+(?:sama-sama |itu |hasilnya |jadinya )?berapa(?: sih)?$/,'')
    .replace(/^(?:(?:(?:aku|saya|gue|gw)\s+)?(?:mau|pengen|pengin)\s+(?=hitung|tahu|tau|\d)|gimana kalau\s+|kalau\s+)/,'').replace(/^(?:tahu|tau)\s+/,'').replace(/\s+(?:bro|ga|gak|nggak)$/,'').replace(/\s+itu(?= (?:hasilnya|jadi)? ?berapa$)/,'').replace(/\s+(?:itu|sama dengan)$/,'').replace(/^(?:gimana |bagaimana )?(?:kalau|kalo) (?=\d)/,'').replace(/(\d)\s*(ribu|juta)\b/g,(_,d,u)=>d+(u==='ribu'?'000':'000000')).replace(/^(?:berapa(?:kah)?|hitung(?:kan|in)?|hasil(?: dari)?)\s+(?:hasil(?: dari)?\s+)?/,'').replace(/\s+(?:berapa|sama dengan(?: berapa)?|jadi berapa|hasilnya(?: berapa)?)$/,'')
  // “Akar 81”, “akar kuadrat dari 225”, “2 pangkat 10”.
  const root=/^akar(?: kuadrat| dua)?(?: dari)? ([\d.,]+)$/.exec(said)
  if(root&&calculate(root[1]+'^0.5')!==null)return {op:'sum',text:root[1]+'^0.5',label:'√'+root[1]}
  const raised=/^([\d.,]+) (?:pangkat|dipangkatkan|dipangkat) ([\d.,]+)$/.exec(said)
  if(raised&&calculate(raised[1]+'^'+raised[2])!==null)return {op:'sum',text:raised[1]+'^'+raised[2]}
  const part=/^([\d.,]+)\s*(?:%|persen)\s+(?:dari\s+)?([\d.,]+)$/.exec(said)
  const worded=part?part[2]+'*'+part[1]+'/100':said.replace(/\s+(?:di)?(?:tambah(?:kan)?|plus)(?: dengan)?\s+/g,' + ').replace(/\s+(?:di)?(?:kurang(?:i|kan)?|minus)(?: dengan)?\s+/g,' - ').replace(/\s+(?:di)?kali(?:kan)?(?: dengan)?\s+/g,' * ').replace(/\s+(?:di)?(?:bagi|per)(?: dengan)?\s+/g,' / ')
  if(worded!==q&&/^[\d.,]+(?:\s*[-+*/]\s*[\d.,]+)+$/.test(worded)&&calculate(worded)!==null)return {op:'sum',text:worded}
  if(!elsewhere.test(q)&&/^(?:(?:cek|lihat|berapa|persen|status|sisa) )*(?:daya|batere|batre|baterai)(?:nya)?(?: (?:laptop|pc|komputer)(?:ku| ini)?)?(?: (?:tersisa|sisa|sekarang|tinggal|masih|berapa|persen))*$/.test(cleanRequest))return {op:'pc'}
  if(/\b(?:ram|memori|cpu)\b/.test(q)&&/\b(?:chrome|discord|spotify|excel|telegram|firefox|aplikasi|proses)\b/.test(q))return null
  if(q.length<90&&condition.test(q)&&!elsewhere.test(q))return {op:'pc'}
  if(/^(?:sekarang )?berapa (?:persen )?(?:daya|baterai|batre)(?:nya)? (?:laptop(?:ku|nya)? )?(?:yang )?(?:tersisa|sisa|tinggal)(?: sekarang)?$/.test(q))return {op:'pc'}
  if(acts.test(q))return null
  const pc=/\b(?:pc|komputer|laptop|windows)(?: ?(?:ku|saya|aku|gue|ini))?\b/
  if(/\b(?:pro[jy]ek|project|vs ?code|visual studio|cursor|editor)/.test(q)&&opened.test(q)&&asks.test(q)&&(pc.test(q)||/\b(?:vs ?code|visual studio|cursor|editor)/.test(q)||/\b(?:lagi|sedang|yang) (?:di ?)?(?:buka|aktif|terbuka|kebuka|dikerja)/.test(q)))return {op:'projects'}
  if(/^(?:(?:cek|lihat|info|spek|spesifikasi|status|kondisi)\s+)+(?:pc|komputer|laptop)(?: ?(?:ku|saya|aku|ini))?$/.test(q)||/^(?:(?:cek|lihat|sisa|berapa(?: sisa)?|info)\s+)+(?:ram|memori|penyimpanan|disk|storage|baterai|batre)(?: (?:pc|komputer|laptop))?(?: ?(?:ku|saya|ini))?$/.test(q)||state.test(q))return {op:'pc'}
  return null
}
// Indonesian style: a dot groups thousands and a comma starts decimals. “1.5” is still read as one and a half.
function calculate(text){
  const s=String(text).replace(/\s+/g,'').replace(/[x×]/g,'*').replace(/[÷:]/g,'/').replace(/\d[\d.,]*/g,n=>{
    const plain=/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(n)?n.replace(/\./g,'').replace(',','.'):n.replace(',','.')
    return /^\d+(?:\.\d+)?$/.test(plain)?plain:'?'
  })
  let i=0
  const fail=()=>{throw Error('sum')}
  const atom=()=>{
    if(s[i]==='-'){i++;return -power()}
    if(s[i]==='('){i++;const v=add();if(s[i++]!==')')fail();return percent(v)}
    const m=/^\d+(?:\.\d+)?/.exec(s.slice(i));if(!m)fail()
    i+=m[0].length;return percent(Number(m[0]))
  }
  const percent=v=>{if(s[i]==='%'){i++;return v/100}return v}
  const power=()=>{const v=atom();if(s[i]==='^'){i++;return v**power()}return v}
  const times=()=>{let v=power();while(s[i]==='*'||s[i]==='/'){const op=s[i++],w=power();v=op==='*'?v*w:v/w}return v}
  const add=()=>{let v=times();while(s[i]==='+'||s[i]==='-'){const op=s[i++],w=times();v=op==='+'?v+w:v-w}return v}
  try{const v=add();return i===s.length&&Number.isFinite(v)?v:null}catch{return null}
}
const plain=text=>String(text).replace(/[*_`[\]<>]/g,'').slice(0,80)
// The project name is the part of the window title next to the editor's own name.
function projectOf({app,title}){
  const name=editors[String(app).toLowerCase()]
  if(!name)return null
  const parts=String(title).split(/\s[-–—]\s/).map(p=>p.trim()).filter(Boolean)
  const jet=/64$/.test(app)
  if(!jet&&parts.length>1&&/visual studio|cursor|windsurf|vscodium|sublime/i.test(parts.at(-1)))parts.pop()
  if(/^(?:administrator|welcome|selamat datang|get started)$/i.test(parts.at(-1)||''))parts.pop()
  const project=(jet?parts[0]:parts.at(-1)||'').replace(/^[●*]\s*/,'').replace(/\s*\[(?:administrator|workspace)\]$/i,'').replace(/\s*\((?:workspace|running|debugging)\)$/i,'')
  return {editor:name,project:plain(project),file:!jet&&parts.length>1?plain(parts[0].replace(/^[●*]\s*/,'')):''}
}
const size=bytes=>(bytes/1073741824).toLocaleString('id-ID',{maximumFractionDigits:1})+' GB'
// Windows keeps the battery level. A desktop computer has none, and then nothing is said about it.
function readBattery({run=execFile}={}){
  const shell=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
  return new Promise(resolve=>run(shell,['-NoProfile','-NonInteractive','-Command','Get-CimInstance Win32_Battery | Select-Object -First 1 EstimatedChargeRemaining,BatteryStatus | ConvertTo-Json -Compress'],{windowsHide:true,timeout:8000},(error,stdout)=>{
    try{
      const row=error?null:JSON.parse(stdout),level=Number(row?.EstimatedChargeRemaining)
      resolve(row&&row.EstimatedChargeRemaining!==null&&Number.isFinite(level)?{level:Math.min(100,level),charging:[2,6,7,8,9].includes(row.BatteryStatus)}:null)
    }catch{resolve(null)}
  }))
}
async function answerBase(intent,{windows,current='',now=new Date(),battery=async()=>null}={}){
  if(['zone','day','which','shift'].includes(intent.op))return answerClock(intent,now)
  if(intent.op==='time')return 'Sekarang jam **'+now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})+'**.'
  if(intent.op==='date')return 'Hari ini **'+now.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'**.'
  if(intent.op==='sum')return (intent.label||intent.text.replace(/\*/g,'×'))+' = **'+Number(calculate(intent.text).toPrecision(12)).toLocaleString('id-ID',{maximumFractionDigits:8})+'**'
  if(intent.op==='projects'){
    const seen=new Set(),rows=(await windows()).map(w=>({...projectOf(w),front:w.front})).filter(r=>r.project&&!seen.has(r.editor+r.project)&&seen.add(r.editor+r.project))
    const here=current?'\n\nDi Cik Hermes sendiri, proyek yang aktif adalah **'+plain(current)+'**.':''
    if(!rows.length)return 'Tidak ada editor kode yang terbuka di laptop ini sekarang.'+here
    return (rows.length===1?'Proyek yang sedang dibuka: ':'Proyek yang sedang dibuka:\n\n')+rows.map(r=>(rows.length>1?'- ':'')+'**'+r.project+'** di '+r.editor+(r.file?', file '+r.file:'')+(r.front&&rows.length>1?' (paling depan)':'')).join('\n')+(rows.length===1?'.':'')+here
  }
  if(intent.op==='pc'){
    const disk=await fs.statfs(process.env.SystemDrive?process.env.SystemDrive+'\\':'/').catch(()=>null),power=await battery().catch(()=>null)
    return ['**Kondisi laptop**','- Prosesor: '+plain(os.cpus()[0]?.model.trim()||'tidak terbaca'),'- RAM: '+size(os.freemem())+' kosong dari '+size(os.totalmem()),
      disk&&'- Disk sistem: '+size(disk.bavail*disk.bsize)+' kosong dari '+size(disk.blocks*disk.bsize),
      power&&'- Baterai: '+power.level+'%'+(power.charging?', sedang diisi':''),'- Menyala selama '+Math.floor(os.uptime()/3600)+' jam '+Math.floor(os.uptime()%3600/60)+' menit'].filter(Boolean).join('\n').replace('\n','\n\n')
  }
}
const still='Tanpa model pun aku tetap bisa pasang pengingat, atur volume dan aplikasi, cek proyek yang terbuka, berhitung, dan menjalankan tool bawaan (ketik “daftar tool”).'
module.exports={readBattery,mergeKnowledge,knowledgeFor,relatedFacts,baseIntent,answerBase,calculate,projectOf,still}
