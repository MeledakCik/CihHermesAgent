// Checks the bridge of a running Cik Hermes app: status, one short chat, history list.
// Usage (app must be running): node tui/test/live-bridge.mjs
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import {createHmac, randomUUID} from 'node:crypto'
const file = process.env.CIKHERMES_TUI_FILE || path.join(process.env.LOCALAPPDATA, 'CikHermes', 'tui.json')
const found = JSON.parse(fs.readFileSync(file, 'utf8'))
const socket = net.createConnection(found.pipe)
socket.setEncoding('utf8')
const pending = new Map()
let buffer = '', chatId, text = '', events = []
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const id = randomUUID(); pending.set(id, {resolve, reject})
  socket.write(JSON.stringify({id, method, params}) + '\n')
})
let finished
const done = new Promise(r => finished = r)
socket.on('data', async chunk => {
  buffer += chunk
  let at
  while ((at = buffer.indexOf('\n')) >= 0) {
    const msg = JSON.parse(buffer.slice(0, at)); buffer = buffer.slice(at + 1)
    if (msg.hello) socket.write(JSON.stringify({auth: createHmac('sha256', found.key).update(msg.nonce).digest('hex')}) + '\n')
    else if (msg.ready) run()
    else if (msg.event === 'chat') {
      events.push(msg.data.type)
      if (msg.data.type === 'chunk') text += msg.data.text
      if (msg.data.type === 'provider') console.log('provider:', msg.data.text)
      if (msg.data.type === 'done' || msg.data.type === 'error') finished(msg.data)
    } else if (pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id)
      msg.error ? p.reject(new Error(msg.error)) : p.resolve(msg.result)
    }
  }
})
async function run() {
  const s = await call('status')
  console.log('status:', {version: s.version, mode: s.mode, cikMode: s.cikMode, modelProvider: s.modelProvider, signedIn: s.signedIn})
  const started = Date.now()
  await call('chat.start', {prompt: 'Tes dari terminal: jawab satu kalimat singkat, apa kabar?', history: []})
  const end = await Promise.race([done, new Promise(r => setTimeout(() => r({type: 'timeout'}), 120000))])
  console.log('end:', end.type, end.text || '', '·', Math.round((Date.now() - started) / 100) / 10 + 's')
  console.log('answer:', text.slice(0, 300))
  console.log('event types:', [...new Set(events)].join(','))
  const list = await call('conversation.list')
  console.log('history rows:', list.length)
  // Wrong key must be refused.
  const bad = net.createConnection(found.pipe)
  bad.setEncoding('utf8')
  bad.on('data', d => { if (d.includes('nonce')) bad.write(JSON.stringify({auth: 'x'.repeat(64)}) + '\n'); if (d.includes('ready')) console.log('BAD KEY ACCEPTED (bug)') })
  bad.on('close', () => { console.log('wrong key refused: ok'); socket.end(); process.exit(end.type === 'done' ? 0 : 1) })
}
