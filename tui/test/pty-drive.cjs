// Drives the terminal UI in a real Windows console with node-pty and prints what it shows.
// Usage from the repo root (app must be running): node tui/test/pty-drive.cjs
const pty = require('node-pty')
const path = require('node:path')
const term = pty.spawn(process.execPath, [path.join(__dirname, '..', 'dist', 'cik.mjs')], {cols: 100, rows: 40, cwd: process.cwd(), env: process.env})
let out = ''
term.onData(d => { out += d })
const steps = [[2500, ''], [400, '/sta'], [400, '\t'], [1500, '\r'], [400, 'sebut 3 nama hari dalam seminggu, singkat'], [25000, '\r'], [800, '\x03'], [800, '\x03']]
let i = 0
function next() {
  if (i >= steps.length) {
    const plain = out.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\x1b\][^\x07]*\x07/g, '')
    console.log(plain.slice(-6000))
    term.kill(); process.exit(0)
  }
  const [wait, keys] = steps[i++]
  if (keys) term.write(keys)
  setTimeout(next, wait)
}
next()
