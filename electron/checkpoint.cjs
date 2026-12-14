const fs = require('node:fs/promises')
const path = require('node:path')
const crypto = require('node:crypto')

function checkpointFile(userData) {
  return path.join(userData, 'job-checkpoints.jsonl')
}

function redact(value) {
  return String(value || '')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[redacted]')
    .replace(/((?:api[_-]?key|password|token|secret|authorization)\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[redacted]')
    .slice(0,1000)
}

async function appendCheckpoint(file, checkpoint) {
  if (!checkpoint || typeof checkpoint !== 'object') throw new Error('Checkpoint tidak valid.')
  const requestId = typeof checkpoint.requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(checkpoint.requestId) ? checkpoint.requestId : null
  const allowedStates = new Set(['started','running','paused','approval_required','quarantined','completed','failed','cancelled'])
  const state = allowedStates.has(checkpoint.state) ? checkpoint.state : 'running'
  const value = {
    id: crypto.randomUUID(),
    ts: Date.now(),
    redacted: true,
    requestId,
    workspaceHash: typeof checkpoint.workspace === 'string' && checkpoint.workspace ? crypto.createHash('sha256').update(checkpoint.workspace).digest('hex').slice(0,32) : null,
    state,
    status:redact(checkpoint.status).slice(0,160),
  }
  await fs.mkdir(path.dirname(file), { recursive:true })
  await fs.appendFile(file, JSON.stringify(value) + '\n', { mode:0o600 })
  return value
}

async function latestCheckpoint(file, requestId) {
  try {
    const lines = (await fs.readFile(file, 'utf8')).trim().split(/\r?\n/).filter(Boolean)
    for (let i=lines.length-1;i>=0;i--) {
      try {
        const row = JSON.parse(lines[i])
        if (!requestId || row.requestId === requestId) return row
      } catch {}
    }
  } catch {}
  return null
}

async function listCheckpoints(file, limit=50, requestId) {
  try {
    const lines = (await fs.readFile(file, 'utf8')).trim().split(/\r?\n/).filter(Boolean)
    const rows=[]
    for (let i=lines.length-1;i>=0 && rows.length<limit;i--) {
      try {
        const row=JSON.parse(lines[i])
        if (row && (!requestId || row.requestId===requestId)) rows.push(row)
      } catch {}
    }
    return rows
  } catch { return [] }
}

module.exports = { checkpointFile, appendCheckpoint, latestCheckpoint, listCheckpoints }
