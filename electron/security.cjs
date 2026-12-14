const os = require('node:os')
const crypto = require('node:crypto')
const fs = require('node:fs/promises')
const path = require('node:path')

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

function requiresApproval(text) {
  const value = String(text || '')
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

module.exports = { deviceBinding, auditText, requiresApproval, auditProcessArguments, appendSecurityAudit, listSecurityAudit, securitySnapshot }
