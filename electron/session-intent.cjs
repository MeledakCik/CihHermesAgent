const { lessonCommand } = require('./project-lessons.cjs')
const { explains } = require('./phrasing.cjs')
const taskWords = new Set('coba tolong dong ya yuk aku saya apakah apa ada cek check lihat baca periksa tampilkan tugas tenggat deadline linimasa lms kuliah yang sudah udah masih login masuk baru hari ini besok belum di dan kapan aja saja sekarang'.split(' '))
function hasCredentials(text) {
  return /\b(?:pass(?:word|wd)|pwd|pw|sandi|otp|user\s*(?:name|pw)|nim)\s*[:=]/i.test(text) ||
    /\b(?:pass(?:word|wd)|pwd|pw|sandi|user\s*pw)\s+(?!(?:manager|reset|nyangkut|bocor|ketinggalan|hardcode\w*|yang|apa)\b)\S+/i.test(text)
}

function timelineIntent(value, history = []) {
  const text = String(value || '').trim()
  if (hasCredentials(text) || /\b(?:logout|log\s+out|keluar|submit|kirim|kerjakan|upload|unggah|hapus|buatkan|buat|bikin)\b/i.test(text)) return null
  if (!/\b(?:tugas|deadline|tenggat|linimasa|timeline|assignment[s]?)\b/i.test(text) ||
      !/\b(?:cek|periksa|lihat|baca|tampilkan|check|list|apakah|apa|kapan|ada|ringkas)\b/i.test(text)) return null
  if (/\b(?:log\s*in|masuk)\b/i.test(text) && !/\b(?:sudah|udah|telah|masih|setelah)\s+(?:log\s*in|masuk)\b/i.test(text)) return null
  if (/\blms\s+unikom\b|(?:^|\s)(?:https:\/\/)?lms\.unikom\.ac\.id(?=$|\s|\/|[!?,]|\.$)/i.test(text)) return 'explicit'
  const otherService = /\b(?:github|gitlab|jira|notion|asana|trello|classroom|kantor|proyek|projek|project|tim)\b|https?:\/\/|\b[\w-]+\.[a-z]{2,}\b/i
  if (otherService.test(text)) return null
  const generic=text.toLowerCase().replace(/\bbrowser kerja\b|\b(?:(?:pakai|pake|gunakan|lewat|dengan|via)\s+)?(?:google\s+)?chrome(?:\s+(?:yang\s+)?(?:sudah|udah|lagi)\s+(?:terbuka|kebuka|dibuka|aktif))?\b|[?.,!]/g,' ').trim().split(/\s+/).every(word=>taskWords.has(word))
  if(!generic)return null
  const recent = (Array.isArray(history) ? history.slice(-12) : []).reverse().find(turn => typeof turn?.text === 'string' && /\b(?:lms|classroom|jira|notion|trello|github|gitlab|asana|chrome)\b|\b[\w-]+\.[a-z]{2,}\b/i.test(turn.text))
  if (recent && /\blms(?:\s+|\.)unikom\b/i.test(recent.text)) return 'explicit'
  return 'active'
}

function sessionIntent(value, history = []) {
  const text = String(value || '')
  if (hasCredentials(text)) return 'login'
  if (/\bkeluar dari aplikasi\b/i.test(text) && require('./reply-mode.cjs').closeSequence(text)) return null
  if (lessonCommand(text)) return null
  // “Ingetin aku masuk kerja jam 8” is a reminder, not a login.
  // Loaded here because those files use this one too.
  const { reminderIntent } = require('./reminders.cjs')
  const { personalIntent } = require('./personal-memory.cjs')
  if (reminderIntent(text) || personalIntent(text)) return null
  if (timelineIntent(text, history)) return null
  if (/\b(?:implement|debug|implementasi|desain|jelaskan|perbaiki|bikin|buatkan|buat|design|build|fix)\b.{0,50}\b(?:fitur|fungsi|halaman|dialog|komponen|kode|bug|page|component|form)\b/i.test(text)) return null
  // “Cek ada pesan masuk” is about messages, not about signing in.
  if (/\b(?:chat|pesan|dm|notif(?:ikasi)?|e-?mail|panggilan|telepon|wa)(?:ku)?\s+(?:(?:yang|baru|barusan)\s+)*masuk\b(?!\s+(?:akun|ke akun))/i.test(text)) return null
  // A question, a commit message and a file called login.png are not about signing in either.
  // Looking for the word “login” in files is a search.
  if (/\b(?:cari\w*|search|temukan)\b[^\n]*\b(?:tulisan|teks|kata|fungsi|string)\b[^\n]*\b(?:di|dalam|pada)\s+(?:folder|file|kode|proyek|project|src)\b/i.test(text)) return null
  if (explains(text) || /^\s*(?:git\s+)?commit\b/i.test(text)) return null
  if (/\b(?:login|logout|signin)\.[a-z]{2,5}\b/i.test(text) && !/\b(?:login|log\s+in|logout|masuk|keluar)\b(?!\.)/i.test(text)) return null
  // “Keluar” and “masuk” are everyday words: “mau keluar bentar”, “izin ga masuk”. They need an account next to them.
  if (!/\b(?:log\s*in|lgin|sign\s*in|log\s*out|lgout|sign\s*out|autofill|sesi|session)\b/i.test(text)) {
    const daily = /\b(?:ga|gak|nggak|enggak|tidak|izin|jam|mau|baru)\s+(?:masuk|keluar)\b(?!\s+(?:ke\s+)?(?:akun|gmail|google|lms|email))|\b(?:masuk|keluar)\s+(?:kerja|kantor|kuliah|kelas|sekolah|rumah|kota|angin|akal|sebentar|bentar|dulu|mode|bios|ke (?:mode|bios|folder|daftar|grup))\b/i.test(text)
    const account = /\b(?:akun\w*|account|gmail|google|lms|situs|web(?:site)?|aplikasi|app|portal|classroom|github|e-?mail|instagram|facebook|dashboard|chrome|browser)\b|\b[\w-]+\.[a-z]{2,}\b/i.test(text)
    if (daily || !account && text.trim().split(/\s+/).length > 4) return null
  }
  const status = /\b(?:cek|check|periksa|status|sudah|masih|sudh|udah)\b/i.test(text)
  const logout = /\b(?:log\s*out|lgout|sign\s*out|keluar(?:kan)?)\b/i.test(text)
  const login = /\b(?:log\s*in|lgin|sign\s*in|masuk|autofill)\b/i.test(text)
  if (status && (login || logout || /\b(?:sesi|session)\b/i.test(text))) return 'check'
  if (logout) return 'logout'
  if (login) return 'login'
  return null
}

function safeSite(value) {
  const input = String(value || '').trim()
  if (!input || input.length > 2048 || /[\s\\]/.test(input)) return null
  try {
    const url = new URL(input.includes('://') ? input : 'https://' + input)
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null
    // Send only an origin to the launcher. A pasted link can contain login codes.
    return url.origin
  } catch { return null }
}

function suggestedSite(prompt) {
  const text = String(prompt || '').replace(/\b(?:username|user|password|passwd|pwd|pw|sandi|otp|nim)\b(?:\s*[:=]\s*|\s+)(?:"[^"]*"|'[^']*'|\S+)/gi, '').replace(/\S+@\S+/g, '')
  if (/\b(?:lms\s+unikom|unikom\s+lms)\b/i.test(text)) return 'https://lms.unikom.ac.id'
  const match = text.match(/(?:https?:\/\/[^\s,;]+|\b(?:[\w-]+\.)+[a-z]{2,}\b)/i)
  if (match) return safeSite(match[0]) || ''
  return /\b(?:ke|buka|to)\s+gmail\b/i.test(text) ? 'https://mail.google.com' : ''
}

module.exports = { sessionIntent, safeSite, suggestedSite, timelineIntent }
