const crypto = require('node:crypto')
const { redactCredentialText } = require('./redact.cjs')

const DEFAULT_TOOLS = [
  { name:'browser.open', kind:'browser', description:'Buka alamat HTTPS dalam profil browser proyek.', reusable:true },
  { name:'browser.read', kind:'browser', description:'Baca judul, teks, tautan, dan aktivitas halaman aktif.', reusable:true },
  { name:'browser.search', kind:'browser', description:'Cari dan buka referensi web yang relevan tanpa mengulang pencarian.', reusable:true },
  { name:'browser.download', kind:'browser', description:'Ambil file terotorisasi dari situs dan simpan ke folder proyek.', reusable:true },
  { name:'computer.practice', kind:'computer', description:'Latih interaksi desktop dan validasi tindakan.', reusable:true },
  { name:'computer.control', kind:'computer', description:'Operasikan aplikasi dan layar melalui CUA yang disetujui.', reusable:true },
  { name:'computer.observe', kind:'computer', description:'Baca status jendela, tombol, dan layar sebelum tindakan.', reusable:true },
  { name:'terminal.run', kind:'terminal', description:'Jalankan CLI lokal yang sudah diverifikasi.', reusable:true },
  { name:'terminal.command-plan', kind:'terminal', description:'Susun dan tampilkan rencana command sebelum eksekusi berisiko.', reusable:true },
  { name:'terminal.output-read', kind:'terminal', description:'Baca ringkasan output terminal tanpa mengirim ulang seluruh log.', reusable:true },
  { name:'mcp.call', kind:'mcp', description:'Panggil tool MCP aktif dengan argumen tervalidasi.', reusable:true },
  { name:'mcp.catalog', kind:'mcp', description:'Daftar tool MCP aktif dan hasil pemeriksaan singkat.', reusable:true },
  { name:'mcp.test', kind:'mcp', description:'Uji koneksi MCP dan cache tool yang tersedia.', reusable:true },
  { name:'project.memory.read', kind:'memory', description:'Ambil memori dan lesson khusus proyek.', reusable:true },
  { name:'project.memory.write', kind:'memory', description:'Simpan lesson, preferensi, dan hasil tindakan proyek.', reusable:true },
  { name:'codebase.index', kind:'code', description:'Indeks simbol dan file relevan untuk mengurangi pembacaan context.', reusable:true },
  { name:'codebase.search', kind:'code', description:'Cari definisi, referensi, dan pola penggunaan.', reusable:true },
  { name:'codebase.patch', kind:'code', description:'Buat patch kecil terverifikasi pada file target.', reusable:true },
  { name:'codebase.test', kind:'code', description:'Jalankan test spesifik yang berhubungan dengan perubahan.', reusable:true },
  { name:'lesson.match', kind:'learning', description:'Cocokkan permintaan dengan lesson proyek yang berhasil.', reusable:true },
  { name:'lesson.record', kind:'learning', description:'Catat lesson hanya setelah hasil tervalidasi dan melalui confidence/review policy.', reusable:true },
  { name:'lesson.rollback', kind:'learning', description:'Cabut lesson yang menyebabkan kegagalan berulang.', reusable:true },
  { name:'checkpoint.save', kind:'checkpoint', description:'Simpan snapshot tugas aman dan dapat dilanjutkan.', reusable:true },
  { name:'checkpoint.resume', kind:'checkpoint', description:'Lanjutkan tugas dari checkpoint valid terakhir.', reusable:true },
  { name:'approval.required', kind:'security', description:'Wajibkan persetujuan pengguna untuk aksi sensitif.', reusable:true },
  { name:'training.export', kind:'learning', description:'Ekspor lesson dan preference sebagai dataset pelatihan aman.', reusable:true },
  { name:'security.audit', kind:'security', description:'Periksa konfigurasi, rahasia, proses, dan integritas lokal.', reusable:true },
  { name:'security.quarantine', kind:'security', description:'Hentikan dan isolasi pekerjaan saat fatal injection terdeteksi.', reusable:true },
]

function keyFor(name, input) {
  const json = JSON.stringify(input && typeof input === 'object' ? input : { input:String(input || '') })
  return crypto.createHash('sha256').update(name + '\n' + json).digest('hex')
}

const limits={total:4*1024*1024,entry:256*1024,count:500}
function trimCache(store,now=Date.now()){
  let bytes=2,count=0
  const entries=Object.entries(store.invocations)
  entries.sort((a,b)=>(b[1]?.createdAt||0)-(a[1]?.createdAt||0))
  for(const [key,row] of entries){
    const size=Buffer.byteLength(JSON.stringify({[key]:row}))-1
    if(!Number.isFinite(row?.expires)||row.expires<=now||size>limits.entry||bytes+size>limits.total||count>=limits.count){
      delete store.invocations[key]
    }else{bytes+=size;count++}
  }
  return entries.length-count
}
function createToolRegistry({ readLocalJson, writeLocalJson, file }) {
  let memoryQueue = Promise.resolve()
  const operations = new Map()

  async function load() {
    const store = await readLocalJson(file, { version:1, tools:DEFAULT_TOOLS, invocations:{}, lessons:[] })
    return {
      version:1,
      tools:Array.isArray(store.tools) ? store.tools : DEFAULT_TOOLS,
      invocations:store.invocations && typeof store.invocations === 'object' ? store.invocations : {},
      lessons:Array.isArray(store.lessons) ? store.lessons : [],
    }
  }

  async function persistMutator(mutator) {
    const task = memoryQueue.then(async () => {
      const store = await load()
      const changed=await mutator(store)
      if(trimCache(store)||changed!==false)await writeLocalJson(file, store)
      return store
    })
    memoryQueue = task.catch(() => {})
    return task
  }

  async function register(tool) {
    if (!tool?.name || typeof tool.name !== 'string') throw new Error('Nama tool tidak valid.')
    return persistMutator(store => {
      const clean = { name:tool.name.slice(0,120), kind:String(tool.kind||'custom').slice(0,40), description:String(tool.description||'').slice(0,500), reusable:tool.reusable !== false }
      store.tools = [clean, ...store.tools.filter(item => item.name !== clean.name)].slice(0,250)
      operations.set(clean.name, tool.invoke || null)
    })
  }

  async function setInvocation(name, input, result, ttlMs=10*60_000) {
    if (!name || typeof result === 'undefined') return
    return persistMutator(store => {
      store.invocations[keyFor(name, input)] = {
        name,
        result,
        scope:String(input?.workspacePath || input?.workspace || 'global').slice(0,1024),
        source:String(input?.url || input?.address || 'local').slice(0,2048),
        createdAt:Date.now(),
        expires:Date.now()+Math.max(60_000,ttlMs),
      }
    })
  }

  async function getInvocation(name, input) {
    const store = await load()
    const entry = store.invocations[keyFor(name, input)]
    if (!Number.isFinite(entry?.expires) || entry.expires <= Date.now()) return null
    return entry.result
  }

  async function invalidate(namePrefix = '', workspacePath = '') {
    return persistMutator(store => {
      for (const [key, entry] of Object.entries(store.invocations)) {
        if ((!namePrefix || entry.name?.startsWith(namePrefix)) && (!workspacePath || entry.scope === workspacePath || entry.scope === 'global')) delete store.invocations[key]
      }
    })
  }

  async function rejectLesson(workspacePath, pattern) {
    return persistMutator(store => {
      store.lessons = store.lessons.map(item => item.workspacePath === workspacePath && item.pattern === pattern ? { ...item, status:'rejected', confidence:0, updatedAt:Date.now() } : item)
    })
  }

  async function invoke(name, input) {
    const cached = await getInvocation(name, input)
    if (cached !== null) return { cached:true, result:cached }
    const invoke = operations.get(name)
    if (!invoke) throw new Error(`Tool "${name}" belum mempunyai executor lokal.`)
    const result = await invoke(input)
    await setInvocation(name, input, result)
    return { cached:false, result }
  }

  async function addLesson(workspacePath, lesson) {
    if (!lesson || typeof lesson.pattern !== 'string' || typeof lesson.instruction !== 'string') throw new Error('Lesson tidak lengkap.')
    // A lesson can be synced to the account, so a key that was typed in the request stays out.
    const [pattern, instruction] = [lesson.pattern, lesson.instruction].map(text => redactCredentialText(text))
    return persistMutator(store => {
      const clean = { id:crypto.randomUUID(), workspacePath:String(workspacePath||'').slice(0,1024), pattern:pattern.slice(0,500), instruction:instruction.slice(0,2000), success:lesson.success === true, confidence:lesson.success === true ? 0.7 : 0.4, status:lesson.success === true ? 'approved' : 'review', uses:0, updatedAt:Date.now() }
      store.lessons = [clean, ...store.lessons.filter(item => !(item.workspacePath === clean.workspacePath && item.pattern === clean.pattern))].slice(0,1000)
    })
  }

  async function matchLesson(workspacePath, prompt) {
    const store = await load()
    const text = String(prompt||'').toLowerCase()
    const matches = store.lessons.filter(item => item.workspacePath === workspacePath && item.status !== 'rejected' && Number(item.confidence || 0) >= 0.6 && text.includes(String(item.pattern||'').toLowerCase())).sort((a,b)=>(b.confidence||0)-(a.confidence||0)||(b.uses||0)-(a.uses||0))
    if (!matches.length) return null
    const match = matches[0]
    await persistMutator(store => {
      const item = store.lessons.find(row => row.id === match.id)
      if (item) item.uses = (item.uses || 0) + 1
    })
    return match
  }

  async function cacheStats(){
    const {invocations}=await load()
    return {bytes:Buffer.byteLength(JSON.stringify(invocations))-2,count:Object.keys(invocations).length,limit:limits.total}
  }
  return { load, register, invoke, setInvocation, getInvocation, invalidate, addLesson, rejectLesson, matchLesson,cacheStats,prune:()=>persistMutator(()=>false) }
}

module.exports = { createToolRegistry, DEFAULT_TOOLS,trimCache,limits }
