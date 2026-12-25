// The base brain graph: what Cik Hermes is made of and how it hangs together, read from the real files and catalogs
// each time the page opens. Only names, short descriptions and counts leave this module. Nothing is stored or sent.
const fs=require('node:fs/promises')
const path=require('node:path')
const {redactCredentialText}=require('./redact.cjs')
const {importsOf}=require('./dev-tools.cjs')
const {scan}=require('./project-scan.cjs')
const bundled=require('./base-knowledge.json')
const {setImmediate:yieldTurn}=require('node:timers/promises')

const groups=[
  {id:'alur',title:'Alur sistem',text:'Urutan yang dilewati pesanmu sampai jadi jawaban.'},
  {id:'tool',title:'Tool',text:'Kemampuan yang bisa dipanggil dari chat atau oleh model.'},
  {id:'skill',title:'Skill',text:'Panduan kerja yang dipilih sesuai permintaan.'},
  {id:'model',title:'Agent dan model',text:'Agent khusus dan penyedia model yang didukung.'},
  {id:'tahu',title:'Pengetahuan',text:'Jawaban bawaan, pelajaran, dan catatan proyek.'},
  {id:'data',title:'Data',text:'Tempat Cik Hermes menyimpan data. Isinya tidak ditampilkan di sini.'},
  {id:'kode',title:'Kode',text:'File dan fungsi yang menjalankan Cik Hermes.'},
]
// The order in main.cjs. A stage that has the answer stops there, so later stages cost nothing.
// [id, name, what happens, modules, what is decided there]
const flow=[
  ['masuk','Pesan masuk','Pesan dari chat, bilah cepat, suara, terminal, Telegram, Discord, atau tugas terjadwal. Pesan baru saat tugas berjalan masuk antrean.',['main','mini-bar','voice','tui-bridge','connections','connect-telegram','connect-discord','customer-service'],['Dari mana pesan datang','Ada lampiran atau tidak','Langsung jalan atau antre']],
  ['bahasa','Pahami bahasa sehari-hari','Singkatan dan basa-basi dirapikan, lalu kata “itu” atau “di sana” dihubungkan ke obrolan sebelumnya.',['casual','device-context','phrasing','spoken-intent','self-learning','lesson-sync'],['Singkatan jadi kata biasa','Kalimat yang sudah dipelajari','Bertanya cara atau minta dikerjakan','HP atau laptop yang dimaksud']],
  ['aman','Cek keamanan','Menyamarkan kunci, mengenali perintah titipan, dan menahan aksi berisiko sampai kamu setuju.',['security','redact','operator','tool-consent','session-intent'],['Login diarahkan ke Sesi privat','Perintah berbahaya ditolak','Hapus, kirim, dan bayar menunggu izin']],
  ['balasan','Tentukan bentuk balasan','Draf cukup ditulis di chat. Permintaan yang belum jelas ditanya dulu.',['reply-mode','conversation'],['Hanya menulis draf','Hanya menjelaskan','Tanya satu hal yang kurang']],
  ['tool','Tool yang disebut','Kalau pesanmu cocok dengan contoh tool bawaan, tool itu langsung jalan.',['toolkit','craft-tools','work-tools','dev-tools','hermes-tools'],['Nama dan isinya lengkap','Hanya membaca atau perlu izin']],
  ['lokal','Jawaban langsung','Pengingat, rutinitas, cuaca, tugas terjadwal, kalender, dan ingatan dijawab tanpa model.',['reminders','reminder-time','routines','weather','scheduled-jobs','schedule-parse','google-work','personal-memory'],['Pengingat','Rutinitas dan cuaca','Tugas terjadwal','Kalender dan email','Ingatan tentang kamu']],
  ['terbit','Terbitkan website','Proyek web diunggah ke Depup setelah kamu setuju.',['site-publish','depup-account'],['Folder mana yang diunggah','Akun Depup tersambung']],
  ['perangkat','Kerja di perangkat','Mengerjakan tugas di HP, browser kerja, atau aplikasi laptop.',['phone-agent','web-agent','computer-agent','computer-intent','presentation-task'],['HP Android','Browser kerja','Aplikasi laptop','File PowerPoint']],
  ['cepat','Aksi cepat','Buka aplikasi, volume, media, jendela, dan aksi Windows lain.',['quick-actions','computer-agent'],['Buka aplikasi','Volume dan kecerahan','Musik','Kecilkan atau tutup jendela']],
  ['dasar','Otak dasar','Jam, hitungan, kondisi laptop, dan tanya jawab tentang aplikasi.',['base-brain','clock'],['Jam dan tanggal','Hitungan','Kondisi laptop','Pengetahuan bawaan']],
  ['rencana','Rencana kerja','Memecah tugas jadi langkah baca, skrip, atau aksi layar.',['planner','agent-terminal','native-control','visual-control','web-task','remote-actions'],['Beberapa langkah berurutan','Perintah terminal','Tombol dan isian Windows','Halaman web']],
  ['ingat','Ingatan proyek','Mencocokkan catatan, pelajaran, dan kebiasaan di proyek aktif.',['recall','project-lessons','agent-lab','brain'],['Latihan “ajari”','Catatan yang masih berlaku','Pintasan yang pernah berhasil']],
  ['riset','Sapaan dan riset cepat','Sapaan dijawab di sini. Pengertian umum dicari di sumber rujukan dulu.',['recipes','research'],['Sapaan','Topik pengertian']],
  ['browser','Baca browser kerja','Membaca tab atau jadwal kuliah yang sedang terbuka.',['work-intent','local-work','work-browser'],['Tab yang dibaca','Coba sekali lagi kalau belum siap']],
  ['mcp','Server MCP','Menampilkan tool dari server yang kamu aktifkan.',['mcp-catalog'],['Server yang aktif']],
  ['baru','Info terbaru','Hal yang bisa berubah dicari dulu di web.',['fresh','web-search'],['Bisa berubah atau tidak','Sumber yang dipakai']],
  ['model','Pilih model','Memilih penyedia yang tersambung dan masih punya kuota.',['cik-hermes','smart-router','quota','model-sources'],['Ringan, biasa, atau berat','Flash, pro, atau base','Lewati yang kuotanya habis']],
  ['skill','Pilih skill dan panduan','Skill buatanmu didahulukan, lalu panduan singkat, lalu skill lengkap yang cocok.',['skill-catalog','skill-guides','council'],['Skill buatanmu','Panduan singkat','Skill dari paket']],
  ['fakta','Siapkan konteks','Ingatan, memori proyek, dan fakta aplikasi yang cocok dikirim bersama pesan.',['personal-memory','recall','base-brain'],['Ingatan yang relevan','Memori proyek','Fakta tentang aplikasi']],
  ['pilihtool','Tawarkan tool','Model hanya diberi tool yang cocok dengan pesanmu, paling banyak 12.',['tool-lane','laptop-intent'],['Hitungan','Data di laptop','File proyek','Web']],
  ['jawab','Susun jawaban','Lewat jalur cepat, jalur tool, runtime agent, atau otak lokal.',['fast-lane','tool-lane','local-brain','specialists'],['Jawaban langsung','Jawaban dengan tool','Agent penuh','Otak lokal']],
  ['gagal','Kalau gagal','Pindah ke model lain sekali, atau menjelaskan yang masih bisa dilakukan.',['provider-failure','quota','cik-hermes'],['Kuota habis','Koneksi putus','Perlu masuk akun']],
  ['simpan','Catat hasil','Menyimpan chat, pemakaian token, jejak kerja, dan hasil latihan.',['activity-log','token-meter','training','checkpoint','chat-title'],['Nama chat','Token terpakai','Titik lanjut tugas']],
]
// Every file the app keeps in its own folder. [file, name, what is in it, modules that use it]
const stores=[
  ['conversations.secure','Chat','Semua percakapan di laptop ini.',['main']],
  ['settings.secure','Pengaturan dan API key','Pilihan aplikasi dan kunci model, terenkripsi.',['main']],
  ['auth-session.secure','Sesi akun','Tanda masuk akun, terenkripsi.',['main']],
  ['personal-memory.secure','Ingatan tentang kamu','Hal yang kamu minta diingat. Lihat di Pengaturan → Ingatan.',['personal-memory']],
  ['shared-patterns.secure','Pola bersama','Tool baca mana yang cocok untuk jenis permintaan apa, dari pengguna yang mengizinkan. Isinya hanya kata umum dan nama tool.',['shared-learning']],
  ['self-lessons.secure','Pelajaran sendiri','Arti kalimat dan cara menjawab yang dipelajari Cik Hermes dari chat kalian. Salinannya ikut ke akunmu, chatnya tidak.',['self-learning']],
  ['reminders.secure','Pengingat','Alarm, timer, dan pengingat.',['reminders']],
  ['routines.secure','Rutinitas','Mode kerja dan ringkasan pagi.',['routines']],
  ['scheduled-jobs.secure','Tugas terjadwal','Tugas yang jalan sendiri dan riwayatnya.',['scheduled-jobs']],
  ['workspace-memory.secure','Memori proyek','Konteks yang kamu tulis untuk tiap proyek.',['main']],
  ['project-lessons.secure','Latihan proyek','Perintah yang kamu ajarkan dengan “ajari”.',['project-lessons']],
  ['agent-memory.json','Memori agent','Tool, pelajaran, dan kegagalan per proyek.',['agent-memory']],
  ['tool-registry.secure','Daftar tool agent','Hasil tool sementara dan pelajaran agent.',['tool-registry']],
  ['base-knowledge.json','Salinan pengetahuan dasar','Jawaban bawaan terbaru dari server.',['base-brain']],
  ['job-checkpoints.jsonl','Titik lanjut tugas','Status tugas supaya bisa diteruskan.',['checkpoint']],
  ['security-audit.jsonl','Catatan keamanan','Aksi yang ditahan atau disetujui.',['security']],
  ['problems.secure','Laporan masalah','Error aplikasi yang belum terkirim.',['error-reports']],
  ['usage.secure','Pemakaian token','Jumlah token per hari, obrolan, dan alat.',['token-meter']],
  ['editor-drafts.secure','Draf editor','Teks di editor kode yang belum disimpan, terenkripsi.',['main','editor']],
  ['quota.json','Kuota model','Penyedia yang sedang habis jatahnya.',['quota']],
  ['google.secure','Akun Google','Izin Calendar dan Gmail, terenkripsi.',['google-account']],
  ['connections.secure','Sambungan','Token bot Telegram dan Discord, HP yang dipasangkan, dan percakapan pelanggan, terenkripsi.',['connections']],
  ['depup.secure','Akun Depup','Izin menerbitkan website, terenkripsi.',['depup-account']],
  ['published-sites.secure','Website terbit','Link yang pernah kamu terbitkan.',['site-publish']],
]
const clouds=[
  {id:'turso',title:'Turso (cloud)',text:'Memori proyek, tool tersimpan, dan hasil latihan akunmu. Halaman ini tidak membaca isinya.',uses:['training','tool-sync','memory-sync'],
    tables:['saved_tools','tool_results','tool_catalog','training_runs','training_lessons','training_examples','training_consent','project_knowledge','base_knowledge','error_reports']},
  {id:'supabase',title:'Supabase (cloud)',text:'Akun, perangkat, dan katalog. Halaman ini tidak membaca isinya.',uses:['main'],
    tables:['portal_profiles','portal_models','cloud_devices','cloud_lessons','cloud_remote_jobs','cloud_usage_events','tool_catalog','base_knowledge']},
]
const risks={read:'Hanya membaca',web:'Memakai internet',write:'Mengubah file, minta izin dulu',run:'Menjalankan sesuatu, minta izin dulu'}

const say=(value,max=240)=>redactCredentialText(String(value??'')).replace(/\s+/g,' ').trim().slice(0,max)
const definitions=[
  /^(?:export\s+(?:default\s+)?)?\s{0,2}(?:async\s+)?function\*?\s+([\w$]+)/,
  /^(?:export\s+)?(?:const|let)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>/,
  /^(?:export\s+(?:default\s+)?)?class\s+([\w$]+)/,
]
function functionsOf(file,text){
  const rows=[],seen=new Set(),rules=/\.py$/i.test(file)?[/^\s{0,4}(?:async\s+)?(?:def|class)\s+(\w+)/]:definitions
  text.split(/\r?\n/).forEach((line,i)=>{
    const head=line.slice(0,400)
    const name=rules.map(rule=>rule.exec(head)?.[1]).find(Boolean)
    if(name&&!seen.has(name)){seen.add(name);rows.push({name:say(name,60),line:i+1})}
  })
  return rows
}
// The comment at the top of a file says what the file is for.
function purpose(text){
  const lines=[]
  for(const line of text.split(/\r?\n/).slice(0,12)){
    const m=/^\s*(?:\/\/|#(?!!))\s?(.*)$/.exec(line)
    if(m)lines.push(m[1])
    else if(lines.length||!/^\s*(?:$|['"]use strict['"]|#!)/.test(line))break
  }
  return say(lines.join(' '))
}
// Which functions of another file this file really calls, from its import lines.
function callsOf(text){
  const calls=new Map(),add=(from,name)=>{if(!calls.has(from))calls.set(from,new Set());calls.get(from).add(name)}
  const base=spec=>path.posix.basename(spec).replace(/\.(?:[cm]?[jt]sx?)$/i,'')
  const names=list=>list.split(',').map(part=>part.trim().replace(/^type\s+/,'').split(/\s*(?::|\bas\b|=)\s*/)[0]).filter(name=>/^[\w$]+$/.test(name))
  for(const m of text.matchAll(/(?:const|let|var)\s*\{([^{}]*)\}\s*=\s*require\(\s*['"](\.[^'"\n]+)['"]\s*\)/g))for(const name of names(m[1]))add(base(m[2]),name)
  for(const m of text.matchAll(/import\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^{}]*)\}\s*from\s*['"](\.[^'"\n]+)['"]/g))for(const name of names(m[1]))add(base(m[2]),name)
  for(const m of text.matchAll(/([\w$]+)\s*=\s*require\(\s*['"](\.[^'"\n]+)['"]\s*\)(?!\s*[.(])/g))
    for(const use of text.matchAll(new RegExp('(?<![\\w$./])'+m[1].replace(/\$/g,'\\$')+'\\.([\\w$]+)','g')))add(base(m[2]),use[1])
  for(const m of text.matchAll(/require\(\s*['"](\.[^'"\n]+)['"]\s*\)\.([\w$]+)/g))add(base(m[1]),m[2])
  return calls
}
async function readCode(names,read,signal){
  const known=new Set(names),files=new Map()
  let bytes=0,partial=false
  for(const name of names){
    signal?.throwIfAborted()
    if(bytes>30_000_000){partial=true;break}
    const text=await read(name).catch(()=>null)
    if(text===null)continue
    bytes+=text.length
    files.set(name,{fns:functionsOf(name,text),uses:[...importsOf(name,text,known)],calls:callsOf(text),about:purpose(text),lines:text.split('\n').length,
      tools:new Set([...text.matchAll(/['"]([a-z]+\.[a-z]+)['"]\s*(?:\(|:\s*(?:async\b|\())/g)].map(m=>m[1]))})
    if(files.size%25===0)await yieldTurn()
  }
  return {files,partial}
}
const stem=file=>path.posix.basename(file).replace(/\.[^.]+$/,'')
// For one file: its functions, and per function the files that call it.
function describeFile(name,row,files){
  const callers=new Map()
  for(const [other,data] of files)if(data.uses.includes(name))for(const fn of data.calls.get(stem(name))||[])callers.set(fn,[...(callers.get(fn)||[]),stem(other)])
  const rows=row.fns.map(fn=>({...fn,by:(callers.get(fn.name)||[]).slice(0,6)})).sort((a,b)=>b.by.length-a.by.length||a.line-b.line)
  return {sub:row.lines.toLocaleString('id-ID')+' baris · '+row.fns.length+' fungsi',text:row.about,rows:rows.slice(0,60),total:row.fns.length}
}

function builder(){
  const nodes=new Map(),links=new Map()
  const node=(id,group,title,extra={})=>{if(!nodes.has(id))nodes.set(id,{id,group,title:say(title,80),...extra,...(extra.text?{text:say(extra.text)}:{})});return id}
  const link=(from,to,kind)=>{if(from!==to&&nodes.has(from)&&nodes.has(to))links.set(from+'>'+to,links.get(from+'>'+to)||{from,to,kind})}
  return {node,link,nodes,links}
}
// The guides inside a skill, by their own headings, and its main text to see which other skills it names.
async function skillParts(row){
  if(!row.path)return {parts:[],text:''}
  const dir=path.join(path.dirname(row.path),'references')
  const names=(await fs.readdir(dir).catch(()=>[])).filter(name=>name.endsWith('.md')).sort().slice(0,60)
  const texts=await Promise.all(names.map(name=>fs.readFile(path.join(dir,name),'utf8').catch(()=>'')))
  const parts=texts.map((text,i)=>say((/^#{1,3}\s+(.+)$/m.exec(text)?.[1]||names[i].replace(/^part-|\.md$/g,'')).replace(/[*`]/g,''),80))
  return {parts,text:await fs.readFile(row.path,'utf8').catch(()=>'')+texts.join('\n')}
}
// Counts tell how much is in a store. The rows themselves never enter the graph.
async function brainGraph({catalog,skills=[],agents=[],models=[],connected=[],knowledge=[],learned=[],lessons=[],notes=[],programs=[],off=[],counts={},extra={},folder=__dirname,exists=async()=>true}){
  const names=(await fs.readdir(folder)).filter(name=>/\.cjs$/.test(name)).sort()
  const {files}=await readCode(names,name=>fs.readFile(path.join(folder,name),'utf8'))
  const g=builder(),file=name=>'kode:'+name+'.cjs'
  g.node('inti','inti','Cik Hermes',{text:'Pusat graph. Semua bagian di bawah ini dibaca dari aplikasi yang terpasang.'})
  for(const row of groups){g.node('grup:'+row.id,row.id,row.title,{text:row.text,hub:true});g.link('inti','grup:'+row.id,'isi')}
  const put=(id,group,title,data)=>{g.node(id,group,title,data);g.link('grup:'+group,id,'isi');return id}
  for(const [name,row] of files)put('kode:'+name,'kode',stem(name),describeFile(name,row,files))
  for(const [name,row] of files)for(const dep of row.uses)g.link('kode:'+name,'kode:'+dep,'pakai')
  flow.forEach(([id,title,text,uses,rows],i)=>{
    put('alur:'+id,'alur',(i+1)+'. '+title,{text,sub:rows.length+' keputusan',rows:rows.map(name=>({name}))})
    if(i)g.link('alur:'+flow[i-1][0],'alur:'+id,'alur')
    for(const name of uses)g.link('alur:'+id,file(name),'pakai')
  })
  const owner=id=>[...files].find(([,row])=>row.tools.has(id))?.[0]
  const addTool=(tool,name)=>{
    const id=put('tool:'+tool.id,'tool',tool.title,{sub:tool.id+' · '+(risks[tool.risk]||'')+(off.includes(tool.id)?' · dimatikan':''),text:tool.description,...(tool.example?{example:say(tool.example,120)}:{})})
    if(name)g.link(id,'kode:'+name,'pakai')
  }
  for(const tool of catalog)addTool(tool,owner(tool.id)||'toolkit.cjs')
  for(const [name,list] of Object.entries(extra))for(const tool of list)addTool(tool,name+'.cjs')
  for(const row of programs){put('program:'+row.id,'tool',row.name,{sub:'Tool buatanmu · dipakai '+(Number(row.uses)||0)+' kali',text:row.summary});g.link('program:'+row.id,file('programs'),'pakai')}
  const details=new Map(await Promise.all(skills.map(async row=>[row.id,await skillParts(row)])))
  for(const row of skills){
    const {parts}=details.get(row.id)
    put('skill:'+row.id,'skill',row.name,{sub:(row.own?'Buatanmu':'Paket bawaan')+(parts.length?' · '+parts.length+' panduan':''),text:row.description,...(parts.length?{rows:parts.slice(0,60).map(name=>({name}))}:{})})
    g.link('alur:skill','skill:'+row.id,'pakai')
  }
  // A skill that sends part of the work to another skill.
  for(const row of skills)for(const other of skills)if(other!==row&&details.get(row.id).text.includes('`'+other.id+'`'))g.link('skill:'+row.id,'skill:'+other.id,'pakai')
  for(const row of agents){
    put('agent:'+row.id,'model',row.name,{sub:'Agent khusus',text:row.rules});g.link('agent:'+row.id,file('specialists'),'pakai')
    for(const tool of row.tools)g.link('agent:'+row.id,'tool:'+tool,'pakai')
  }
  for(const row of models){put('model:'+row.id,'model',row.name,{sub:connected.includes(row.id)?'Tersambung':'Belum tersambung'});g.link('alur:model','model:'+row.id,'pakai')}
  for(const row of knowledge){put('tahu:'+row.id,'tahu',row.title,{sub:'Jawaban bawaan',text:row.answer.replace(/\*\*/g,'')});g.link('tahu:'+row.id,file('base-brain'),'pakai')}
  for(const row of learned.slice(0,200)){
    const when=new Date(row.at).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})
    put('belajar:'+row.id,'tahu',row.kind==='gaya'?row.said:'“'+row.said+'”',{sub:'Dipelajari sendiri · '+when+(row.uses?' · dipakai '+row.uses+' kali':''),text:(row.means?'Artinya “'+row.means+'”. ':'')+row.why,learned:row.id})
    g.link('belajar:'+row.id,file('self-learning'),'pakai')
  }
  lessons.slice(0,40).forEach((row,i)=>{put('ajar:'+i,'tahu',row.example,{sub:'Latihan proyek ini',text:row.instruction});g.link('ajar:'+i,file('project-lessons'),'pakai')})
  notes.slice(0,60).forEach((row,i)=>{put('catat:'+i,'tahu',String(row.text).slice(0,60),{sub:'Catatan proyek ini',text:row.text});g.link('catat:'+i,file('recall'),'pakai')})
  for(const [name,title,text,uses] of stores){
    const there=await exists(name),n=counts[name]
    put('data:'+name,'data',title,{sub:(!there?'Belum ada isinya':Number.isInteger(n)?n.toLocaleString('id-ID')+' item':'Tersimpan')+' · di laptop ini',text})
    for(const module of uses)g.link(file(module),'data:'+name,'simpan')
  }
  for(const row of clouds){
    put('data:'+row.id,'data',row.title,{sub:row.tables.length+' tabel',text:row.text,rows:row.tables.map(name=>({name}))})
    for(const module of row.uses)g.link(file(module),'data:'+row.id,'simpan')
  }
  // Last, when every part exists: what an answer is about.
  const about=new Map(bundled.map(row=>[row.id,row.see||[]]))
  for(const row of knowledge)for(const to of about.get(row.id)||[])g.link('tahu:'+row.id,to,'pakai')
  g.link('alur:dasar','grup:tahu','pakai')
  return finish(g,{functions:[...files.values()].reduce((n,row)=>n+row.fns.length,0)})
}
const MAX=400
async function projectGraph({folder,signal=new AbortController().signal,valid=()=>true}){
  const found=await scan({folder,signal,valid})
  const names=found.names.filter(name=>/\.(?:[cm]?[jt]sx?|py)$/i.test(name)&&!/\.min\.js$|(?:^|\/)(?:dist|build|release|\.next|vendor)\//i.test(name))
  const root=await fs.realpath(folder)
  const {files,partial}=await readCode(names.slice(0,4000),async name=>{
    const full=path.join(root,name),stat=await fs.lstat(full)
    return stat.isFile()&&stat.size<600_000?fs.readFile(full,'utf8'):null
  },signal)
  const degree=new Map([...files.keys()].map(name=>[name,0]))
  for(const [name,row] of files)for(const dep of row.uses){degree.set(name,degree.get(name)+1);if(degree.has(dep))degree.set(dep,degree.get(dep)+1)}
  const kept=[...files.keys()].sort((a,b)=>degree.get(b)-degree.get(a)||a.localeCompare(b)).slice(0,MAX)
  const g=builder(),count=new Map()
  g.node('inti','inti',path.basename(root),{text:'Proyek yang sedang aktif. File dibaca di laptop ini saja.'})
  const area=name=>name.includes('/')?name.slice(0,name.indexOf('/')):'(akar proyek)'
  for(const name of kept)count.set(area(name),(count.get(area(name))||0)+1)
  // The biggest folders get their own colour, the rest share one.
  const main=[...count].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([name])=>name)
  const legend=[...main.map((name,i)=>({id:'f'+i,title:say(name,40)})),...(count.size>6?[{id:'f6',title:'Folder lain'}]:[])]
  for(const row of legend){g.node('grup:'+row.id,row.id,row.title,{hub:true});g.link('inti','grup:'+row.id,'isi')}
  for(const name of kept){
    const at=main.indexOf(area(name)),group='f'+(at<0?6:at)
    g.node('kode:'+name,group,path.posix.basename(name),{path:say(name,200),...describeFile(name,files.get(name),files)})
    g.link('grup:'+group,'kode:'+name,'isi')
  }
  for(const name of kept)for(const dep of files.get(name).uses)g.link('kode:'+name,'kode:'+dep,'pakai')
  return finish(g,{legend,found:files.size,partial:partial||found.partial||names.length>4000,functions:kept.reduce((n,name)=>n+files.get(name).fns.length,0)})
}
function finish(g,{legend=groups,found,partial=false,functions}){
  const nodes=[...g.nodes.values()],tally=id=>nodes.filter(n=>n.group===id&&!n.hub).length
  for(const n of nodes)if(n.hub)n.sub=tally(n.group)+' bagian'
  return {groups:legend.map(row=>({id:row.id,title:row.title,count:tally(row.id)})),nodes,links:[...g.links.values()],functions,partial,...(found>MAX?{found}:{})}
}
module.exports={brainGraph,projectGraph,functionsOf,callsOf,purpose,groups,flow,stores,clouds}
