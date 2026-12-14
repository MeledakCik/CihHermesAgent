const { setTimeout: delay } = require('node:timers/promises')
const { probe, openWeb } = require('./private-session.cjs')
const { timelineIntent } = require('./session-intent.cjs')
const { focusDashboard } = require('./native-control.cjs')
const { httpsAddress } = require('./work-browser.cjs')
const lms = { kind: 'web', address: 'https://lms.unikom.ac.id' }

function requestedAddress(value){
  if(!value)return null
  if(!/^(?:https?:\/\/|localhost[:/]|127\.0\.0\.1[:/]|(?:[\w-]+\.)+(?:com|net|org|id|edu|dev|io|app|co|tech|ai)(?:[/?#]|$))/i.test(value))return null
  return httpsAddress(value)
}
function workIntent(text, history) {
  const timeline = timelineIntent(text, history)
  if (timeline) {
    const chromeOnly=/\bchrome\b/i.test(text)
    return {kind:'timeline',scope:timeline,chromeOnly,workOnly:/\bbrowser kerja\b/i.test(text)&&!chromeOnly,
      existingOnly:chromeOnly&&/\b(?:terbuka|kebuka|dibuka|aktif|tanpa (?:membuka |buka )?tab baru|jangan (?:buat|buka) tab baru)\b/i.test(text)}
  }
  const article=/^\s*(?:tolong\s+)?(?:baca|ringkas(?:kan)?|rangkum)\s+(?:artikel\s+)?(\S+)\s*$/i.exec(text)
  if(article && requestedAddress(article[1]))return {kind:'read',url:requestedAddress(article[1])}
  const inspect=/^\s*(?:(?:coba|tolong)\s+)*(?:audit desain|cek desain|audit ui|cek tampilan)\s+(?:di\s+)?(\S+)\s*$/i.exec(text) || /^\s*(?:buka|open)\s+(\S+)\s+(?:lalu|dan)\s+(?:audit desain|cek desain|audit ui|cek tampilan)\s*$/i.exec(text)
  if(inspect && requestedAddress(inspect[1]))return {kind:'audit',url:requestedAddress(inspect[1])}
  if (/^\s*(?:(?:coba|tolong)\s+)*(?:ringkas(?:kan)?|rangkum|baca)\s+(?:isi\s+)?(?:halaman|artikel)(?:\s+ini)?\s+(?:di\s+)?browser kerja[.!?]?\s*$/i.test(text)) return { kind: 'read' }
  if (/^\s*(?:(?:coba|tolong)\s+)*(?:ringkas(?:kan)?|rangkum|baca)\s+(?:isi\s+)?(?:halaman|artikel|tab)\s+(?:ini|aktif|sekarang)[.!?]?\s*$/i.test(text))return {kind:'read'}
  const open = /^\s*(?:(?:coba|tolong)\s+)*(?:buka|open)\s+(?:(?:di\s+)?browser kerja\s+)?(\S+)(?:\s+(?:di|pakai|dengan)\s+browser kerja)?\s*$/i.exec(text)
  return open && requestedAddress(open[1]) ? { kind: 'open', url: requestedAddress(open[1]) } : null
}

const md = value => String(value).replace(/\s+/g, ' ').trim().replace(/([\\\x60*_{}[\]()<>!|#])/g, '\\$1')
function timelineText(result, source) {
  if (result === 'empty') return 'Linimasa LMS UNIKOM menampilkan keadaan kosong pada filter yang sedang aktif di ' + source + '.'
  if (result?.state !== 'events' || !Array.isArray(result.entries)) return null
  const entries = [...new Set(result.entries.filter(v => typeof v === 'string' && v.trim()))].slice(0,25)
  if (!entries.length) return null
  const rows = entries.map(entry => {
    const due = /^(.+?) is due activity in (.+?) is due on (.+)$/i.exec(entry)
    return due ? '- **' + md(due[1]) + '** · ' + md(due[3]) + '\n\n  ' + md(due[2]) : '- ' + md(entry)
  })
  return entries.length + ' aktivitas terlihat di **Linimasa LMS UNIKOM**.\n\n' + rows.join('\n\n') + '\n\nDibaca dari dashboard di ' + source + ' dengan filter dan halaman yang sedang ditampilkan.'
}

async function waitForPage(browser,workspace,origin,signal,activity) {
  let announced=false
  const deadline=Date.now()+120000
  while(Date.now()<deadline){
    signal.throwIfAborted()
    const state=await browser.pageState(workspace,origin)
    if(state==='ready')return
    if(state==='closed')throw Error('Browser kerja ditutup. Tugas dihentikan.')
    if(!announced && ['redirect','login'].includes(state)){
      activity('Selesaikan login di Browser kerja dan kembali ke '+new URL(origin).hostname+'. Saya lanjut otomatis.')
      announced=true
    }
    await delay(750,undefined,{signal})
  }
  throw Error('Waktu tunggu 2 menit habis. Pastikan halaman tujuan sudah terbuka lalu ulangi tugas.')
}
async function runLocalWork({ intent, workspace, browser, shell, signal, activity, check=probe, recover, ready, focus=focusDashboard, open=openWeb }) {
  signal.throwIfAborted()
  if(intent.kind==='audit'){
    const {workflow,render}=require('./workspace-tools.cjs')
    const target=new URL(intent.url)
    activity('Membuka '+target.host+' untuk audit desain')
    await browser.open(workspace,intent.url,signal,recover)
    signal.throwIfAborted()
    if(await browser.pageState(workspace,target.origin)!=='ready')throw Error('Periksa tab tujuan. Halaman login atau pengalihan ke situs lain tidak dianalisis.')
    const report=await workflow(['design.audit','browser.summary'],{folder:workspace,browser,signal,activity})
    return '**'+md(target.host)+'**\n\n'+render(report)
  }
  if (intent.kind === 'open') {
    activity('Membuka ' + new URL(intent.url).hostname + ' di Browser kerja')
    await browser.open(workspace, intent.url, signal,recover)
    return 'Halaman ' + md(new URL(intent.url).hostname) + ' terbuka di Browser kerja proyek ini.'
  }
  if (intent.kind === 'read') {
    if(intent.url){
      activity('Membuka artikel di '+new URL(intent.url).hostname)
      await browser.open(workspace,intent.url,signal,recover)
      await waitForPage(browser,workspace,new URL(intent.url).origin,signal,activity)
    }
    activity('Membaca artikel di Browser kerja')
    const page = await browser.read(workspace)
    if(intent.url && page?.host!==new URL(intent.url).hostname)throw Error('Artikel pada situs tujuan belum tersedia.')
    if (!page) throw new Error('Belum ada teks artikel yang terbaca. Buka halaman artikel di Browser kerja proyek ini.')
    return '**' + md(page.title) + '**\n\n' + page.paragraphs.map(line => md(line)).join('\n\n') + '\n\nPetikan awal halaman dari ' + md(page.host) + '.'
  }
  if(!intent.chromeOnly && (intent.scope==='explicit'||intent.workOnly)&&browser.panels?.focusDashboard?.(workspace))activity('Menggunakan tab dashboard yang sudah terbuka','Browser kerja')
  const fromWork = intent.chromeOnly?null:await browser.timeline(workspace)
  const workResult = timelineText(fromWork, 'Browser kerja')
  if (workResult) { activity('Membaca aktivitas dan tenggat di linimasa'); return workResult }
  if(intent.scope==='active'&&!fromWork)throw Error('Sebutkan situsnya, misalnya “cek tugas di classroom.google.com”, atau ketik “cek tugas di tab aktif Chrome”.')
  const workTimeline=async()=>{
    if(!fromWork) {
      activity('Membuka dashboard LMS di Browser kerja')
      await browser.open(workspace,lms.address+'/my/',signal,recover)
    }
    if(!fromWork || fromWork==='login') {
      await waitForPage(browser,workspace,lms.address,signal,activity)
    }
    activity('Memeriksa linimasa di Browser kerja')
    for (let i = 0; i < 14; i++) {
      const data=await browser.timeline(workspace).catch(()=>null)
      const text = timelineText(data, 'Browser kerja')
      if (text) return text
      await delay(500, undefined, {signal})
    }
    throw new Error('Blok Linimasa belum terbaca di dashboard LMS. Periksa halaman dan filter yang aktif.')
  }
  if(intent.workOnly || fromWork==='pending'||fromWork==='login'||fromWork==='no-block')return workTimeline()
  const chrome=label=>activity(label,'Chrome')
  chrome('Mencari dashboard LMS UNIKOM')
  await ready?.()
  signal.throwIfAborted()
  let dashboard
  const locate=async()=>{
    const {state,handle,document}=await focus(signal)
    signal.throwIfAborted()
    if(state==='dashboard'){
      if(!Number.isSafeInteger(handle)||handle<=0||!/^[-\d.]{1,200}$/.test(document))throw Error('Identitas tab Chrome tidak terbaca.')
      dashboard={...lms,handle,document}
    }
    if(state==='ambiguous')throw Error('Ada beberapa kandidat dashboard. Aktifkan satu tab Dashboard LMS UNIKOM di Chrome, lalu coba lagi.')
    if(state==='manual')throw Error('Windows belum mengizinkan Chrome tampil di depan. Aktifkan Chrome dan coba lagi.')
    if(state==='changed')throw Error('Tab Chrome berubah saat diperiksa. Pastikan Dashboard LMS UNIKOM aktif, lalu coba lagi.')
    if(state==='unavailable'&&intent.chromeOnly)throw Error('Chrome belum dapat diperiksa. Pastikan jendela Chrome terbuka dan coba lagi.')
    return state
  }
  let state=await locate()
  if (intent.scope === 'active' && state !== 'dashboard') throw new Error('Sebutkan sumber tugas atau buka dashboard LMS UNIKOM di Chrome atau Browser kerja proyek ini.')
  if(state==='unavailable')return workTimeline()
  if(state==='missing'||state==='mismatch'){
    if(intent.existingOnly)throw Error('Tab Dashboard LMS UNIKOM belum ditemukan di Chrome. Aktifkan tab yang dimaksud lalu ulangi. Tidak ada tab baru yang dibuka.')
    signal.throwIfAborted()
    chrome('Membuka dashboard LMS UNIKOM')
    await open(shell,lms.address+'/my/')
    for (let i = 0; i < 6 && !['dashboard','out'].includes(state); i++) {
      await delay(450, undefined, {signal})
      state=await locate()
    }
  }
  if(state==='out'){
    chrome('Selesaikan login LMS di Chrome. Saya lanjut otomatis saat dashboard terbuka.')
    const deadline=Date.now()+120000
    while(Date.now()<deadline && !['in','ambiguous'].includes(state)){
      await delay(1600,undefined,{signal})
      state=await check(lms,'check',signal)
    }
    if(state!=='in')throw Error('Dashboard belum terverifikasi. Aktifkan satu tab dashboard dan ulangi cek tugas.')
    state=await locate()
  }
  if(state!=='dashboard'&&!intent.chromeOnly)return workTimeline()
  if(state!=='dashboard')throw Error('Dashboard LMS belum terdeteksi. Aktifkan Dashboard di Chrome lalu ulangi cek tugas.')
  chrome('Membaca linimasa LMS UNIKOM')
  for (let i = 0; i < 5; i++) {
    signal.throwIfAborted()
    const raw = await check(dashboard, 'timeline', signal)
    signal.throwIfAborted()
    if(raw==='ambiguous')throw Error('Ada beberapa tab LMS aktif di jendela Chrome. Pilih satu dashboard dan coba lagi.')
    if(['out','missing','changed'].includes(raw))throw Error('Tab atau sesi LMS berubah sebelum linimasa terbaca. Periksa tab di Chrome.')
    let result = raw
    if (raw.startsWith('{')) { try { result = JSON.parse(raw) } catch { /* incomplete read */ } }
    const text = timelineText(result, 'Chrome')
    if (text) return text
    if (!['pending','unknown','no-block'].includes(raw)) break
    await delay(450, undefined, {signal})
  }
  throw new Error('Dashboard sudah masuk, tetapi blok Linimasa belum menampilkan hasil yang bisa dibaca. Periksa blok Linimasa dan filternya, lalu ulangi cek tugas.')
}
module.exports = { workIntent, runLocalWork, timelineText }
