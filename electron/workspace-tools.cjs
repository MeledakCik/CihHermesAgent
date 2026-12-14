const {execFile} = require('node:child_process')
const {promisify}=require('node:util')
const run=promisify(execFile)
const path=require('node:path')
const fs=require('node:fs/promises')
const os=require('node:os')

// Shared vocabulary. A stored workflow only contains IDs from this table.
const tasks={
  'git.status': ['Status Git','git status','status git','cek status git'],
  'git.diff': ['Perubahan file','git diff --stat','ringkas perubahan','lihat perubahan git'],
  'git.log': ['Riwayat Git','git log --oneline','log git','riwayat git'],
  'project.files': ['Daftar file','ls','dir','daftar file','lihat file proyek'],
  'project.scripts': ['Skrip proyek','npm run','daftar skrip','cek skrip proyek'],
  'project.packages': ['Dependensi proyek','daftar dependensi','cek dependensi proyek','dependensi proyek'],
  'project.tests': ['Skrip pengujian','daftar skrip tes','cek skrip tes','skrip pengujian'],
  'project.structure': ['Struktur proyek','struktur proyek','cek struktur proyek'],
  'cli.versions': ['Versi CLI','versi cli','cek cli','cek versi cli'],
  'computer.info': ['Perangkat','info komputer','cek komputer','status komputer'],
  'design.audit': ['Audit desain','audit desain','cek desain','audit ui','cek tampilan'],
  'browser.summary': ['Struktur halaman','struktur halaman','cek halaman','ringkas struktur halaman']
}
const ids=Object.keys(tasks)
function validSteps(steps) {
  return Array.isArray(steps) && steps.length>0 && steps.length<=5 && new Set(steps).size===steps.length &&
    steps.every(x=>typeof x==='string' && ids.includes(x))
}
function parseSteps(text){
  const value=text.trim().toLowerCase().replace(/^(?:(?:tolong|coba|jalankan|terminal|cli)\s*[: ]\s*)+/,'').replace(/[.!?]+$/,'')
  const steps=value.split(/\s*(?:\+|,|\bdan\b|\blalu\b)\s*/).map(s=>ids.find(id=>id===s || tasks[id].slice(1).includes(s)))
  return validSteps(steps)?steps:null
}
const protectedFile=name=>/^(?:\.|node_modules$|vendor$|dist$|build$|release$)|(?:secret|password|credentials?|\.pem$|\.key$|\.pfx$|\.secure$|shared-chatgpt|\.env)/i.test(name)
// Escape terminal control and bidi codes before showing tool results.
// oxlint-disable-next-line no-control-regex
const clean=(text,options)=>String(text).replace(/[\u0000-\u001F\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,options?.filename?255:150)
async function files(folder){
  return (await fs.readdir(folder,{withFileTypes:true})).filter(d=>!protectedFile(d.name) && (d.isDirectory()||d.isFile()))
    .map(d=>({name:d.name,dir:d.isDirectory()})).sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name)).slice(0,350)
}
async function preview(folder,name,full=false){
  if(typeof name!=='string'||name!==path.basename(name)||protectedFile(name)||!/\.(?:md|txt|json|js|mjs|cjs|tsx?|jsx|css|html|vue|py|toml|ya?ml|rs|go|java)$/i.test(name))throw Error('Pilih file teks atau kode di folder proyek.')
  const file=path.join(folder,name)
  const stat=await fs.lstat(file)
  if(!stat.isFile()||stat.size>512*1024)throw Error('Hanya file teks hingga 512 KB yang bisa dipratinjau.')
  const content=await fs.readFile(file,'utf8')
  return full?content:content.slice(0,64000)
}
async function git(folder,kind,signal) {
  const args={
    'git.status':['status','--short','--branch','--untracked-files=normal','--ignore-submodules=all'],
    'git.diff':['diff','--stat','--no-ext-diff','--no-textconv','--ignore-submodules=all'],
    'git.log':['log','--oneline','-8','--no-show-signature'],
    version:['--version']
  }[kind]
  const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'}
  for(const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE'])delete env[key]
  try{
    const executable=process.platform==='win32'?path.join(process.env.ProgramFiles,'Git','cmd','git.exe'):'git'
    const {stdout}=await run(executable,['--no-pager','-c','core.fsmonitor=false','-c','color.ui=false','-c','core.hooksPath=NUL',...args],{
      cwd:folder,env,windowsHide:true,signal,timeout:8000,maxBuffer:384000,encoding:'utf8'
    })
    return stdout.split(/\r?\n/).filter(line=>line && !/(?:\.env|secret|credential|password|\.pem|\.key|shared-chatgpt)/i.test(line)).slice(0,55).map(clean).join('\n')||'Tidak ada perubahan yang terlihat.'
  }catch(e){
    signal?.throwIfAborted()
    if(e.code==='ENOENT')throw Error('Git tidak ditemukan di perangkat.')
    if(/not a git repository/i.test(e.stderr||'')) throw Error('Folder ini belum menjadi repositori Git.')
    throw Error('Pemeriksaan Git gagal. Periksa akses folder dan riwayat proyek.')
  }
}
async function runStep(id,{folder,browser,signal,screen},snapshot){
  signal?.throwIfAborted()
  if(id.startsWith('git.'))return git(folder,id,signal)
  if(id==='project.files')return (await files(folder)).slice(0,42).map(d=>clean(d.name)+(d.dir?'/':'')).join('\n')||'Folder kosong.'
  if(id==='project.structure'){
    const list=await files(folder)
    const groups=new Map()
    for(const item of list){
      const key=item.dir?'Folder':clean(path.extname(item.name).toLowerCase())||'Tanpa ekstensi'
      groups.set(key,(groups.get(key)||0)+1)
    }
    return ['Akar proyek · '+list.length+(list.length===350?' item pertama':' item'),...Array.from(groups,([name,n])=>name+' · '+n).slice(0,28)].join('\n')
  }
  if(['project.scripts','project.tests','project.packages'].includes(id)){
    if(!snapshot.manifest){
      const raw=await preview(folder,'package.json',true).catch(e=>{
        throw Object.assign(Error('package.json tidak tersedia di folder ini.'),{code:e.code})
      })
      try{
        const parsed=JSON.parse(raw.replace(/^\uFEFF/,''))
        if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error()
        snapshot.manifest=parsed
      }catch{throw Object.assign(Error('Isi package.json belum valid. Periksa JSON di folder proyek.'),{code:'CH_INVALID_MANIFEST'})}
    }
    const manifest=snapshot.manifest
    if(id==='project.packages'){
      return [['Produksi',manifest.dependencies],['Pengembangan',manifest.devDependencies]].map(([label,items])=>{
        const names=Object.keys(items||{}).filter(key=>!protectedFile(key))
        return label+' ('+names.length+') · '+(names.slice(0,30).map(clean).join(', ')||'—')+(names.length>30?' …':'')
      }).join('\n')
    }
    if(id==='project.tests')return Object.keys(manifest.scripts||{}).filter(k=>/^(?:test|check|typecheck|lint|e2e)(?:[:.-]|$)/i.test(k)&&!protectedFile(k)).map(clean).slice(0,40).join('\n')||'Tidak ada skrip tes yang dikenal.'
    return Object.keys(manifest.scripts||{}).filter(k=>!protectedFile(k)).map(clean).slice(0,40).join('\n')||'Belum ada skrip npm.'
  }
  if(id==='cli.versions'){
    const version=await git(folder,'version',signal).catch(()=> 'Git tidak terdeteksi')
    return ['Node.js internal '+process.versions.node,version,process.versions.electron?'Electron '+process.versions.electron:''].filter(Boolean).join('\n')
  }
  if(id==='computer.info'){
    const displays=screen?.getAllDisplays?.()||[]
    return [os.type()+' '+os.arch(),os.availableParallelism()+' inti logis · RAM '+Math.round(os.totalmem()/1073741824)+' GB',
      ...displays.map((d,i)=>'Layar '+(i+1)+' · '+d.size.width+' × '+d.size.height+' · '+Math.round(d.scaleFactor*100)+'%')].join('\n')
  }
  if(id==='design.audit'||id==='browser.summary'){
    const stats=await browser.inspect(folder)
    if(!stats)throw Error('Buka halaman di Browser kerja. Halaman login tidak dianalisis.')
    if(id==='browser.summary')return stats.headings+' judul · '+stats.links+' tautan · '+stats.buttons+' tombol · '+stats.images+' gambar'
    return ['Area tampilan '+stats.width+' × '+stats.height+' px',stats.overflow?'Konten melebar '+stats.overflow+' px ke samping.':'Lebar konten sesuai layar.',
      'Judul utama (H1) '+stats.h1,'Gambar tanpa atribut alt '+stats.alt,'Kontrol tanpa label terdeteksi '+stats.unlabelled,
      'Palet dominan '+stats.palette.join('  ')].join('\n')
  }
  throw Error('Tool tidak dikenal.')
}
async function workflow(steps,context){
  if(!validSteps(steps))throw Error('Susunan tool tidak valid.')
  // One validated manifest per read-only run. Never reuse a prior request or a failed parse.
  const snapshot={},results=[]
  for(const id of steps){
    context.signal?.throwIfAborted()
    context.activity?.(tasks[id][0],id.startsWith('computer.')?'desktop':/^(?:browser|design)/.test(id)?'browser':'terminal',undefined,true)
    const finish=context.trace?.start('tool',tasks[id][0],id)
    const started=Date.now()
    let ok=false
    try{
      const perform=()=>runStep(id,context,snapshot)
      const text=context.smart?await require('./agent-lab.cjs').recover(id,perform,context):await perform()
      context.signal?.throwIfAborted()
      results.push({id,label:tasks[id][0],text:text.slice(0,2800)})
      ok=true
    }finally{
      const cancelled=context.signal?.aborted
      finish?.(cancelled?'stopped':ok?'ok':'failed')
      if(!cancelled)await context.learning?.recordStep?.(id,ok,Date.now()-started,context.source).catch(()=>{})
    }
  }
  return results
}
function render(results) {
  return results.map(r=>'**'+r.label+'**\n\n'+r.text.split('\n').map(line=>'    '+line).join('\n')).join('\n\n')
}
module.exports={protectedFile,clean,tasks,ids,parseSteps,validSteps,workflow,render,files,preview}
