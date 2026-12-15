// Run with electron scripts/smoke-private-session.cjs on a Windows desktop.
const assert = require('node:assert/strict')
const path = require('node:path')
const os = require('node:os')
const fs = require('node:fs')
const { app, BrowserWindow } = require('electron')
const { createPrivateSessions } = require('../electron/private-session.cjs')
const { createRemoteIndicator } = require('../electron/remote-indicator.cjs')
const { sessionIntent, safeSite } = require('../electron/session-intent.cjs')
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'cikharmes-session-test-'))
app.setPath('userData', temporary)

async function run() {
  assert.equal(sessionIntent('cek masih login LMS'), 'check')
  assert.equal(sessionIntent('logout aplikasi'), 'logout')
  assert.equal(sessionIntent('login ke contoh.id'), 'login')
  assert.equal(sessionIntent('buat komponen form login'), null)
  assert.equal(safeSite('https://user:pw@example.org'), null)
  assert.equal(safeSite('https://example.org/auth?code=fixture'), 'https://example.org')
  app.setAccessibilitySupportEnabled(true)
  const win = new BrowserWindow({ width: 500, height: 240, title: 'Tes sesi Cik Hermes', webPreferences: { sandbox: true } })
  await win.loadURL('data:text/html,' + encodeURIComponent('<title>Tes sesi Cik Hermes</title><button onclick="this.textContent=this.textContent===\'Sign in\'?\'Log out\':\'Sign in\'">Sign in</button>'))
  let busy = true
  const sessions = createPrivateSessions({ owner: () => win, agentBusy: () => busy })
  assert.throws(() => sessions.begin())
  busy = false
  for (const [action,expected] of [['login','hint-in'],['logout','hint-out']]) {
    const id = sessions.begin()
    assert.throws(() => sessions.begin())
    const apps = await sessions.apps(id)
    const target = apps.find(a => a.key.startsWith(process.pid + '-'))
    assert.ok(target, 'fixture window found')
    await sessions.open(id, 'running', target.key, action)
    assert.match(await sessions.invoke(id, 'form'), /sudah ditekan/)
    assert.equal((await sessions.status(id)).state, expected)
    await assert.rejects(sessions.finish(id, 'verify'))
    assert.deepEqual(await sessions.finish(id, action === 'login' ? 'in' : 'out'), {
      target: target.label, signedIn: action === 'login', verified: false,
    })
    assert.equal(sessions.busy, false)
  }
  let stopped = ''
  const indicator = createRemoteIndicator(id => { stopped = id; indicator.hide(id) })
  indicator.show('fixture', 'Kontrol desktop')
  const overlay = BrowserWindow.getAllWindows().find(w => w.getTitle()==='Kontrol remote Cik Hermes')
  for (let attempt = 0; !overlay.isVisible() && attempt < 50; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.ok(overlay.isVisible() && overlay.isAlwaysOnTop())
  const readyLabel = await overlay.webContents.executeJavaScript(`new Promise((resolve, reject) => {
    const label = document.getElementById('activity')
    if (!document.getElementById('stop').disabled) return resolve(label.textContent)
    const observer = new MutationObserver(() => { observer.disconnect(); resolve(label.textContent) })
    observer.observe(document.getElementById('stop'), {attributes:true})
    setTimeout(() => reject(new Error('Overlay did not receive activity')), 3000)
  })`)
  assert.equal(readyLabel, 'Kontrol desktop')
  indicator.point('fixture',{x:100,y:100})
  const pointer = BrowserWindow.getAllWindows().find(w => w.getTitle() === 'Kursor remote CikHarmes')
  assert.ok(pointer && !pointer.isFocusable())
  for (let attempt = 0; !pointer.isVisible() && attempt < 50; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  assert.ok(pointer.isVisible() && pointer.isAlwaysOnTop())
  await overlay.webContents.executeJavaScript('document.getElementById("stop").click()').catch(() => {})
  await new Promise(resolve => setTimeout(resolve, 150))
  assert.equal(stopped, 'fixture')
  assert.ok(overlay.isDestroyed())
  assert.ok(pointer.isDestroyed())
  console.log('PASS: private intent, exclusive session, Windows login/logout, confirmation source, floating remote indicator and stop')
}
app.whenReady().then(run).then(() => app.exit(0)).catch(error => { console.error(error); app.exit(1) })
