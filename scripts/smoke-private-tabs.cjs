// Checks native tab selection against two local HTTPS pages in a disposable Chrome profile.
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const https = require('node:https')
const os = require('node:os')
const path = require('node:path')
const { execFile, spawn } = require('node:child_process')
const { promisify } = require('node:util')
const { randomUUID } = require('node:crypto')
const run = promisify(execFile)
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

async function test(exercise) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'cikharmes-tab-test-'))
  const chrome = path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe')
  const ps = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  const script = path.resolve(__dirname, '../electron/session-probe.ps1')
  const key = path.join(tmp, 'test.key')
  const cert = path.join(tmp, 'test.crt')
  const targetName = 'hermes' + randomUUID().slice(0, 8) + '.localhost'
  const otherName = 'other' + randomUUID().slice(0, 8) + '.localhost'
  const seen = new Set()
  let server
  let browser
  try {
    const openssl = process.env.OPENSSL_BIN || path.join(process.env.ProgramFiles, 'Git', 'usr', 'bin', 'openssl.exe')
    await run(openssl, ['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost'])
    server = https.createServer({ key: await fs.readFile(key), cert: await fs.readFile(cert) }, (req, res) => {
      const host = req.headers.host.split(':')[0]
      seen.add(host)
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      const school='<title>'+targetName+'</title><button>Sign in</button><h1>Jadwal kelas</h1><p>Tugas matriks dikumpulkan Jumat pukul 16.30</p><p>Jadwal baru diumumkan oleh pengajar matematika.</p><input value="HiddenInputA">'
      const news='<title>'+otherName+'</title><button>Sign out</button><h1>Warta Kota</h1><p>Pameran anggrek berlangsung di taman kota pada akhir pekan.</p><p>Acara akan dimulai di halaman utama pada pagi hari.</p><input value="HiddenInputB">'
      res.end('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="google" content="notranslate">'+(req.url==='/protected'?'<title>Private</title><input type="password"><p>PrivatePageHidden</p>':host===targetName?school:news)+'</html>')
    })
    await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve))
    const port = server.address().port
    const target = 'https://' + targetName + ':' + port
    const other = 'https://' + otherName + ':' + port
    const profile = '--user-data-dir=' + path.join(tmp, 'chrome')
    browser = spawn(chrome, [profile, '--no-first-run','--no-default-browser-check','--disable-sync',
      '--allow-insecure-localhost','--force-renderer-accessibility','--disable-background-networking','--disable-backgrounding-occluded-windows','--new-window',target], { stdio: 'ignore' })
    async function probe(address, op) {
      const {stdout} = await run(ps, ['-NoProfile','-NonInteractive','-File',script], {
        windowsHide: true, timeout: 8000,
        env: { ...process.env, CIKHARMES_SESSION_KIND: 'web', CIKHARMES_SESSION_TARGET: address, CIKHARMES_SESSION_OP: op },
      })
      return stdout.trim()
    }
    async function waitForPage(name, origin, expected) {
      let last
      for (let i = 0; i < 30; i++) {
        const state=seen.has(name)?await probe(origin,'check'):'loading'
        if(last!==state)console.log('Chrome fixture expected '+expected+', observed '+state)
        last=state
        if(state===expected)return
        await delay(350)
      }
      throw new Error('Expected local fixture page state ' + expected)
    }
    await waitForPage(targetName, target, 'hint-out')
    await run(chrome, [profile, other], {timeout: 10000})
    await waitForPage(otherName, other, 'hint-in')
    assert.equal(await probe(target, 'check'), 'missing')
    const wrongPort = 'https://' + targetName + ':' + (port === 65535 ? port - 1 : port + 1)
    if(exercise){
      await exercise({target,other,wrongPort,probe,async openProtected(){
        await run(chrome,[profile,other+'/protected'],{timeout:10000})
        await waitForPage(otherName,other,'unknown')
      }})
      return
    }
    assert.equal(await probe(wrongPort, 'select-tab'), 'missing')
    assert.equal(await probe(other, 'check'), 'hint-in', 'previous tab restored after origin mismatch')
    assert.equal(await probe(target, 'select-tab'), 'focused')
    assert.equal(await probe(target, 'check'), 'hint-out')
    assert.equal(await probe(target, 'focus-site'), 'focused')
    assert.equal(await probe(wrongPort, 'focus-site'), 'missing')
    console.log('PASS: background Chrome tab reused, exact HTTPS origin checked, previous tab restored on mismatch')
  } finally {
    if (browser?.pid && browser.exitCode === null) {
      await run(path.join(process.env.SystemRoot,'System32','taskkill.exe'), ['/PID',String(browser.pid),'/T','/F'], { windowsHide: true }).catch(() => {})
    }
    if (server) { server.closeAllConnections(); server.close() }
    if (path.dirname(tmp) === os.tmpdir() && path.basename(tmp).startsWith('cikharmes-tab-test-')) {
      await fs.rm(tmp, {recursive:true, force:true, maxRetries:5, retryDelay:200})
    }
  }
}
module.exports=test
if(require.main===module)test().catch(error => { console.error(error); process.exitCode = 1 })
