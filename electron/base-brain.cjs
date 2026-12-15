// Plain questions this app answers by itself, with or without a model: the time, sums, the state of this laptop and
// which projects are open. Nothing here leaves the laptop.
const os=require('node:os')
const fs=require('node:fs/promises')
const {clean,request}=require('./quick-actions.cjs')
const {clockIntent,answerClock,spoken}=require('./clock.cjs')
const editors={code:'VS Code','code - insiders':'VS Code Insiders',cursor:'Cursor',windsurf:'Windsurf',vscodium:'VSCodium',devenv:'Visual Studio',idea64:'IntelliJ IDEA',studio64:'Android Studio',
  pycharm64:'PyCharm',webstorm64:'WebStorm',phpstorm64:'PhpStorm',rider64:'Rider',goland64:'GoLand',clion64:'CLion',sublime_text:'Sublime Text'}
const opened=/\b(?:aktif|(?:di)?buka|terbuka|kebuka|jalan|berjalan|dikerja(?:kan|in)|kerjakan)\b/
const asks=/\b(?:apa|mana|cek|lihat|liat|info|kasih tau|kasih tahu|sebutkan)\b/
const acts=/\b(?:buat(?:kan|in)?|bikin(?:in)?|hapus|ubah|ganti|perbaiki|jalankan|jalanin|jelaskan|jelasin|ringkas|tutup|install|pasang|deploy|commit|push|cara|kenapa|mengapa|kode|file|server|port|situs|website)\b/
// What the app knows about itself. The server may send newer words for these answers, never a new kind of action.
const bundled=require('./base-knowledge.json')
const validEntry=e=>e&&typeof e.id==='string'&&/^[a-z-]{3,40}$/.test(e.id)&&typeof e.title==='string'&&e.title.length<=80&&typeof e.answer==='string'&&e.answer.length>0&&e.answer.length<=900&&!/https?:|www\.|\]\(|[<>]/i.test(e.answer)&&
  Array.isArray(e.keys)&&e.keys.length>=2&&e.keys.length<=5&&e.keys.every(k=>typeof k==='string'&&k.length<=200&&/^[a-z0-9 |-]+$/.test(k)&&k.split('|').every(Boolean))
// Entries from the server replace the ones with the same id. An entry that is switched off there disappears here.
function mergeKnowledge(rows){
  const list=Array.isArray(rows)?rows.slice(0,200):[],off=new Set(list.filter(r=>r?.enabled===false).map(r=>r.id)),found=new Map([...bundled,...list.filter(r=>r?.enabled!==false&&validEntry(r))].map(e=>[e.id,e]))
  return [...found.values()].filter(e=>!off.has(e.id))
}
function knowledgeFor(text,entries=bundled){
  if(typeof text!=='string'||text.length>120||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/[?+]+/g,' ').replace(/\s+/g,' ').trim()
  if(/\b(?:kode|python|javascript|react|php|java|laravel|node|script|skrip|fungsi|aplikasiku|website|proyek|project)\b/.test(q))return null
  const has=word=>new RegExp('(?:^|[^a-z0-9])(?:me|di|ter|ny)?'+word.trim()+'(?:kan|in|nya|ku)?(?=$|[^a-z0-9])').test(q)
  return entries.find(e=>e.keys.every(group=>group.split('|').some(has)))||null
}
function baseIntent(text){
  if(typeof text!=='string'||text.length>160||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/\?+/g,'').trim()
  const clock=clockIntent(request(text))
  if(clock)return clock
  const sum=/^(?:(?:berapa|hitung(?:kan|in)?|hasil(?: dari)?)\s+)?([-\d\s.,+*/x×÷:()^%]+)(?:\s*(?:=|berapa))?$/.exec(q)
  if(sum&&/\d\s*[+*/x×÷:^%-]\s*[(\d-]/.test(sum[1])&&!/^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$|^\d{1,2}:\d{2}$/.test(sum[1].trim())&&calculate(sum[1])!==null)return {op:'sum',text:sum[1].trim()}
  // “Berapa tujuh kali delapan”, “15 persen dari 200 ribu”.
  const said=spoken(request(text)).replace(/(\d)\s*(ribu|juta)\b/g,(_,d,u)=>d+(u==='ribu'?'000':'000000')).replace(/^(?:berapa(?:kah)?|hitung(?:kan|in)?|hasil(?: dari)?)\s+(?:hasil(?: dari)?\s+)?/,'').replace(/\s+(?:berapa|sama dengan(?: berapa)?|jadi berapa|hasilnya(?: berapa)?)$/,'')
  const part=/^([\d.,]+)\s*(?:%|persen)\s+(?:dari\s+)?([\d.,]+)$/.exec(said)
  const worded=part?part[2]+'*'+part[1]+'/100':said.replace(/\s+(?:di)?(?:tambah(?:kan)?|plus)(?: dengan)?\s+/g,' + ').replace(/\s+(?:di)?(?:kurang(?:i|kan)?|minus)(?: dengan)?\s+/g,' - ').replace(/\s+(?:di)?kali(?:kan)?(?: dengan)?\s+/g,' * ').replace(/\s+(?:di)?(?:bagi|per)(?: dengan)?\s+/g,' / ')
  if(worded!==q&&/^[\d.,]+(?:\s*[-+*/]\s*[\d.,]+)+$/.test(worded)&&calculate(worded)!==null)return {op:'sum',text:worded}
  if(acts.test(q))return null
  const pc=/\b(?:pc|komputer|laptop|windows)(?: ?(?:ku|saya|aku|gue|ini))?\b/
  if(/\b(?:pro[jy]ek|project|vs ?code|visual studio|cursor|editor)/.test(q)&&opened.test(q)&&asks.test(q)&&(pc.test(q)||/\b(?:vs ?code|visual studio|cursor|editor)/.test(q)||/\b(?:lagi|sedang|yang) (?:di ?)?(?:buka|aktif|terbuka|kebuka|dikerja)/.test(q)))return {op:'projects'}
  if(/^(?:(?:cek|lihat|info|spek|spesifikasi|status|kondisi)\s+)+(?:pc|komputer|laptop)(?: ?(?:ku|saya|aku|ini))?$/.test(q)||/^(?:(?:cek|lihat|sisa|berapa(?: sisa)?|info)\s+)+(?:ram|memori|penyimpanan|disk|storage|baterai|batre)(?: (?:pc|komputer|laptop))?(?: ?(?:ku|saya|ini))?$/.test(q))return {op:'pc'}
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
async function answerBase(intent,{windows,current='',now=new Date(),battery=async()=>null}={}){
  if(['zone','day','which','shift'].includes(intent.op))return answerClock(intent,now)
  if(intent.op==='time')return 'Sekarang jam **'+now.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'})+'**.'
  if(intent.op==='date')return 'Hari ini **'+now.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'**.'
  if(intent.op==='sum')return intent.text.replace(/\*/g,'×')+' = **'+Number(calculate(intent.text).toPrecision(12)).toLocaleString('id-ID',{maximumFractionDigits:8})+'**'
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
const still='Tanpa model pun aku tetap bisa pasang pengingat, atur volume dan aplikasi, cek proyek yang terbuka, berhitung, dan menjalankan tool bawaan (ketik **daftar tool**).'
module.exports={mergeKnowledge,knowledgeFor,baseIntent,answerBase,calculate,projectOf,still}
