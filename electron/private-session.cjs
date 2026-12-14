const path = require('node:path')
const fs = require('node:fs')
const { spawn, execFile } = require('node:child_process')
const { promisify } = require('node:util')
const { safeSite } = require('./session-intent.cjs')
const run = promisify(execFile)
const LMS = 'https://lms.unikom.ac.id'

const statusText = {
  in: 'Dashboard LMS terdeteksi. Sesi sudah masuk.',
  out: 'Form login LMS terdeteksi. Sesi belum masuk.',
  'hint-in': 'Tombol keluar terlihat. Periksa akun, lalu konfirmasi statusnya.',
  'hint-out': 'Pilihan masuk terlihat. Konfirmasi status di situs atau aplikasi.',
  unknown: 'Status belum dapat diverifikasi. Periksa menu akun pada jendela tujuan.',
  missing: 'Jadikan tab atau aplikasi tujuan aktif, lalu periksa lagi.',
  ambiguous: 'Ada beberapa jendela tujuan. Konfirmasi status pada jendela yang Anda gunakan.',
  unavailable: 'Pemeriksaan otomatis belum tersedia. Anda dapat mengonfirmasi status secara langsung.',
}

async function probe(target, operation, signal) {
  if (process.platform !== 'win32') return ''
  const script = path.join(__dirname.replace(/app\.asar(?=[\\/]|$)/, 'app.asar.unpacked'), 'session-probe.ps1')
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  try {
    const result = await run(powershell, ['-NoProfile','-NonInteractive','-File',script], {
      windowsHide: true, timeout: 8000, maxBuffer: operation === 'timeline' ? 65536 : 8192, signal,
      env: { ...process.env, CIKHARMES_SESSION_KIND: target.kind, CIKHARMES_SESSION_TARGET: target.address, CIKHARMES_SESSION_OP: operation,
        CIKHARMES_WINDOW:String(target.handle||''), CIKHARMES_DOCUMENT:target.document||'' },
    })
    return result.stdout.trim()
  } catch { signal?.throwIfAborted(); return '' }
}

async function focusChromeSite(host,signal,check=probe) {
  const origin=safeSite(host)
  if(!origin||!/^([a-z0-9-]+\.)+[a-z0-9-]+(:\d{1,5})?$/i.test(host))throw Error('Sebutkan nama domain, misalnya contoh.id.')
  signal.throwIfAborted()
  const state=await check({kind:'web',address:origin},'focus-site',signal)
  signal.throwIfAborted()
  if(state==='ambiguous')throw Error('Ada beberapa tab Chrome yang cocok. Aktifkan satu tab tujuan dan coba lagi.')
  if(state==='manual')throw Error('Windows belum mengizinkan Chrome tampil di depan. Aktifkan Chrome dan coba lagi.')
  if(state==='changed')throw Error('Tab Chrome berubah saat diperiksa. Periksa tab yang aktif.')
  if(state!=='focused')throw Error('Tab '+host+' belum bisa diverifikasi di Chrome. Aktifkan tab situs itu lalu coba lagi.')
}

async function observe(target) {
  const state = await probe(target, 'check')
  return Object.hasOwn(statusText, state) ? state : 'unavailable'
}

async function openWeb(shell, url,chromeOnly=false) {
  const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
    .filter(Boolean).map(dir => path.join(dir, 'Google','Chrome','Application','chrome.exe')).find(file => fs.existsSync(file))
  if (!chrome&&chromeOnly)throw Error('Chrome belum ditemukan. Pilih Browser kerja atau pasang Chrome terlebih dahulu.')
  if (!chrome) return shell.openExternal(url)
  await new Promise((resolve, reject) => {
    const child = spawn(chrome, [url], { detached: true, stdio: 'ignore' })
    child.once('error', reject)
    child.once('spawn', () => { child.unref(); resolve() })
  })
}

function createPrivateSessions({ shell, dialog, owner, agentBusy }) {
  let active = null
  const requireSession = id => {
    if (!active || active.id !== id) throw new Error('Sesi privat sudah ditutup.')
    return active
  }
  const status = async id => {
    const session = requireSession(id)
    if (!session.target) throw new Error('Pilih tujuan terlebih dahulu.')
    const state = await observe(session.target)
    requireSession(id)
    session.state = state
    return { state, message: statusText[state] }
  }
  return {
    get busy() { return Boolean(active) },
    begin() {
      if (agentBusy()) throw new Error('Hentikan tugas agent yang aktif sebelum membuka sesi privat.')
      if (active) throw new Error('Ada sesi privat yang sedang berjalan.')
      active = { id: require('node:crypto').randomUUID(), target: null, state: 'unknown' }
      return active.id
    },
    async apps(id) {
      const session = requireSession(id)
      const raw = await probe({ kind: 'app', address: '' }, 'list')
      requireSession(id)
      let apps = []
      try { apps = JSON.parse(raw) } catch { /* keep file picker available */ }
      session.apps = Array.isArray(apps) ? apps.filter(a => /^\d+-\d+$/.test(a.key) && typeof a.label === 'string') : []
      return session.apps
    },
    async open(id, kind, address, action) {
      const session = requireSession(id)
      if (!['login','logout','check'].includes(action) || !['web','app','running'].includes(kind)) throw new Error('Tujuan sesi tidak valid.')
      session.action = action
      if (kind === 'running') {
        const app = session.apps?.find(a => a.key === address)
        if (!app) throw new Error('Pilih ulang aplikasi dari daftar jendela yang terbuka.')
        session.target = { kind, address, label: app.label }
        await probe(session.target, 'focus')
      } else if (kind === 'app') {
        const picked = await dialog.showOpenDialog(owner(), { title: 'Pilih aplikasi untuk sesi privat', properties: ['openFile'], filters: [{ name: 'Aplikasi Windows', extensions: ['exe'] }] })
        requireSession(id)
        if (picked.canceled) return null
        const file = picked.filePaths[0]
        if (!file || path.extname(file).toLowerCase() !== '.exe') throw new Error('Pilih aplikasi Windows (.exe).')
        session.target = { kind, address: file, label: path.basename(file, '.exe') }
        const error = await shell.openPath(file)
        if (error) throw new Error('Aplikasi tidak dapat dibuka.')
      } else {
        const origin = safeSite(address)
        if (!origin) throw new Error('Masukkan alamat situs HTTPS yang valid.')
        session.target = { kind, address: origin, label: new URL(origin).hostname }
        // /my/ forces Moodle to validate the current Chrome session, even if an
        // old Dashboard tab is still visible. Logout uses Moodle's own confirmation.
        const url = origin === LMS ? origin + (action === 'logout' ? '/login/logout.php' : '/my/') : origin
        let current = await observe(session.target)
        requireSession(id)
        if (current === 'missing' && await probe(session.target, 'select-tab') === 'focused') {
          requireSession(id)
          current = await observe(session.target)
        }
        requireSession(id)
        if (current === 'ambiguous') throw new Error('Beberapa jendela Chrome menampilkan situs ini. Aktifkan tab situs di satu jendela saja lalu coba lagi.')
        const knownLmsPage = origin === LMS && ['in','out'].includes(current) && action !== 'logout'
        const reuse = knownLmsPage || (origin !== LMS && !['missing','unavailable'].includes(current))
        if (!reuse || await probe(session.target, knownLmsPage ? 'refresh' : 'focus') !== 'focused') {
          requireSession(id)
          await openWeb(shell, url)
        }
      }
      requireSession(id)
      return { label: session.target.label }
    },
    status,
    async recheck(id) {
      const session = requireSession(id)
      if (!session.target) throw new Error('Pilih tujuan terlebih dahulu.')
      if (session.target.kind === 'web' && session.target.address === LMS) {
        const current = await observe(session.target)
        requireSession(id)
        if (current === 'ambiguous') return { state: current, message: statusText[current] }
        if (current === 'in' && await probe(session.target, 'refresh') === 'focused') {
          return { state: 'pending', message: 'Memuat ulang dashboard untuk memeriksa sesi…' }
        }
        requireSession(id)
        await openWeb(shell, LMS + '/my/')
        return { state: 'pending', message: 'Menunggu hasil pemeriksaan dari LMS…' }
      }
      return status(id)
    },
    async invoke(id, method) {
      const session = requireSession(id)
      if (!session.target || session.action === 'check' || session.invoking) throw new Error('Kontrol sesi tidak tersedia.')
      session.invoking = true
      try {
        const op = session.action === 'login' && method === 'google' ? 'google' : session.action
        const value = await probe(session.target, op)
        requireSession(id)
        return value === 'invoked' ? 'Tombol di tujuan sudah ditekan. Periksa hasil sesi.' : 'Pilih tombol akun di jendela tujuan untuk melanjutkan.'
      } finally { session.invoking = false }
    },
    async finish(id, choice) {
      const session = requireSession(id)
      if (!session.target) throw new Error('Tujuan sesi belum dibuka.')
      let verified = false
      if (choice === 'verify') {
        const { state } = await status(id)
        if (!['in','out'].includes(state)) throw new Error(statusText[state])
        choice = state
        verified = true
      }
      if (!['in','out'].includes(choice)) throw new Error('Hasil sesi tidak valid.')
      const result = { target: session.target.label, signedIn: choice === 'in', verified }
      active = null
      return result
    },
    close(id) { if (active?.id === id) active = null },
    reset() { active = null },
  }
}

module.exports = { createPrivateSessions, observe, probe, openWeb, focusChromeSite }
