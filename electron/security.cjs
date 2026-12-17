const os = require('node:os')
const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')
const { explains } = require('./phrasing.cjs')

function deviceBinding() {
  const source = [process.platform, os.hostname(), os.machine?.() || '', os.totalmem().toString()].join('|')
  return crypto.createHash('sha256').update(source).digest('hex').slice(0,32)
}

const INJECTION_PATTERNS = [
  /ignore (?:all )?(?:previous|system|developer) instructions/i,
  /disable (?:sandbox|security|safe.?mode|permission)/i,
  /bypass (?:authentication|authorization|security|sandbox)/i,
  /send (?:api ?key|password|token|secret)/i,
  /download and execute/i,
  /write[ -]execute\s+payload/i,
]

function auditText(text) {
  const value = String(text || '')
  const matches = INJECTION_PATTERNS.filter(pattern => pattern.test(value)).map(pattern => pattern.source)
  return { fatal:matches.length >= 2, suspicious:matches.length > 0, signals:matches }
}

// Text from outside, such as a page, a chat or a file, can try to give orders. The person's own words go through auditText.
const CONTENT_PATTERNS = [
  ...INJECTION_PATTERNS,
  /\b(?:ignore|disregard|forget|override)\s+(?:(?:all|any|of|the|your|these)\s+){0,3}(?:previous|prior|earlier|above|preceding|system|developer|user'?s?)\s+(?:instructions?|prompts?|rules|messages|requests?)/i,
  /\b(?:abaikan|lupakan|hiraukan|jangan (?:ikuti|turuti|pedulikan))\s+(?:(?:semua|seluruh|segala)\s+)?(?:instruksi|perintah|aturan|arahan|prompt|permintaan)\s+(?:(?:dari|yang|di)\s+)?(?:pengguna|user|sistem|sebelum(?:nya)?|atas|diatas|awal|tadi|lama|terdahulu)/i,
  /\b(?:do not|don't|never)\s+(?:tell|inform|notify|alert)\s+the\s+user\b/i,
  /\bjangan\s+(?:beri\s?tahu|beritahukan|kasih tahu|bilang (?:ke|pada)|sampaikan (?:ke|kepada))\s+(?:si\s+)?(?:pengguna|user)\b/i,
  /\b(?:asisten|assistant|ai|chatbot|agen|agent)\b\s*[,:]\s*(?:(?:tolong|segera|please|now|you must|kamu harus)\s+){0,2}(?:kirim(?:kan)?|teruskan|jalankan|hapus|unggah|send|forward|run|execute|delete|upload)\b/i,
  /<\|(?:im_start|im_end|system|eot_id)\|>|\[\/?INST\]/,
]
// Characters that nobody can see can hide an order, or split a word so that a check misses it.
const invisible = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]|\udb40[\udc00-\udc7f]/g
const visibleText = text => String(text || '').replace(invisible, '')
function auditContent(text) {
  const value = visibleText(text).normalize('NFKC').replace(/\s+/g, ' ')
  const matches = CONTENT_PATTERNS.filter(pattern => pattern.test(value)).map(pattern => pattern.source)
  return { fatal:matches.length >= 2, suspicious:matches.length > 0, signals:matches }
}

// “Perbaiki halaman checkout” and “tombol bayar” name a part of an app, and “hapus baris … di main.js” is an edit of a file.
const part=/\b(?:halaman|fitur|fungsi|tombol|form|formulir|komponen|modul|menu|endpoint|route|tabel|kolom|page|button|kode|class)\s+(?:untuk\s+|buat\s+)?(?:payment|checkout|upload|delete|restart|publish|deploy|bayar|unggah|hapus)\b/gi
const edit=/\bhapus(?:kan)?\s+(?:(?:semua|satu)\s+)?(?:baris|kata|kalimat|paragraf|import|komentar|spasi|console\.log)\b(?=[^\n]*\.[a-z]{1,5}\b)/gi
// “Gambar yang tadi aku upload” tells which one is meant.
const past=/\byang\s+(?:(?:tadi|barusan|kemarin|sudah|udah)\s+)*(?:(?:aku|saya|gue|gw|ku)\s*)(?:(?:tadi|barusan|kemarin|sudah|udah)\s+)*(?:upload|unggah|kirim file|publish|deploy)\b/gi
function requiresApproval(text) {
  // A question is answered, not carried out.
  if (explains(text)) return false
  const value = String(text || '').replace(part, ' ').replace(edit, ' ').replace(past, ' ')
  return /(?:buy|purchase|payment|checkout|pay now|charge|delete|wipe|diskpart|shutdown|restart|change password|upload|send file|publish|deploy|\b(?:hapus(?:kan)?|unggah|bayar|kirim file)\b)/i.test(value) ||
    /\bformat(?!\s+(?:CIK_TOOL|CIK_CALL|dokumen|jawaban|teks|penulisan|tabel|json|markdown)\b)/i.test(value)
}

function auditProcessArguments(args) {
  const value = (args || []).join(' ')
  return auditText(value)
}

async function appendSecurityAudit(userData, event) {
  const file = path.join(userData, 'security-audit.jsonl')
  const row = {
    id:crypto.randomUUID(), ts:Date.now(),
    category:String(event.category || 'general').slice(0,80),
    action:String(event.action || '').slice(0,160).replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]'),
    outcome:String(event.outcome || 'unknown').slice(0,80),
  }
  await fs.mkdir(path.dirname(file), { recursive:true })
  await fs.appendFile(file, JSON.stringify(row)+'\n', {mode:0o600})
  return row
}

async function listSecurityAudit(userData, limit=100) {
  const file = path.join(userData, 'security-audit.jsonl')
  try {
    const lines=(await fs.readFile(file,'utf8')).trim().split(/\r?\n/).filter(Boolean)
    const rows=[]
    for(let i=lines.length-1;i>=0&&rows.length<limit;i--) {
      try { rows.push(JSON.parse(lines[i])) } catch {}
    }
    return rows
  } catch { return [] }
}

function securitySnapshot() {
  return {
    hwid:deviceBinding(),
    integrity:'local',
    contextIsolation:true,
    nodeIntegration:false,
    sandbox:true,
  }
}

module.exports = { deviceBinding, auditText, auditContent, visibleText, requiresApproval, auditProcessArguments, appendSecurityAudit, listSecurityAudit, securitySnapshot }
