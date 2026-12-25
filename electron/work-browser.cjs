const path = require('node:path')
const { createHash } = require('node:crypto')
const { BrowserWindow, WebContentsView, ipcMain, session } = require('electron')

const {webAddress:httpsAddress,createPanels,designStats}=require('./browser-panel.cjs')
const {readerCode}=require('./dashboard.cjs')
const {loadPage}=require('./page-load.cjs')

function createWorkBrowser(history) {
  const projects = new Map()
  const projectKey = folder => createHash('sha256').update(path.resolve(folder).toLowerCase()).digest('hex')
  const controls = new Map()
  const panels=createPanels(projectKey,history)

  ipcMain.handle('work-browser:control', async (event, action, value) => {
    const browser = controls.get(event.sender)
    if (!browser || event.senderFrame !== event.sender.mainFrame) throw new Error('Kontrol browser tidak tersedia.')
    const contents = browser.view.webContents
    if (action === 'state') return browser.state()
    if (action === 'chat') {
      const main = BrowserWindow.getAllWindows().find(win => !win.isDestroyed() && win.getTitle() === 'Cik Hermes')
      if (main) { if (main.isMinimized()) main.restore(); main.show(); main.focus() }
    }
    if (action === 'go') {
      const raw = String(value || '').trim()
      const url = /^[a-z][a-z\d+.-]*:/i.test(raw) || raw.includes('.')
        ? httpsAddress(raw)
        : `https://www.google.com/search?q=${encodeURIComponent(raw.slice(0, 512))}`
      if (!url) throw new Error('Masukkan alamat HTTPS atau kata pencarian yang valid.')
      await contents.loadURL(url)
    } else if (action === 'back' && contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack()
    else if (action === 'forward' && contents.navigationHistory.canGoForward()) contents.navigationHistory.goForward()
    else if (action === 'reload' && httpsAddress(contents.getURL())) contents.reload()
    return browser.state()
  })

  async function open(folder, address, signal,recover) {
    signal?.throwIfAborted()
    const key = projectKey(folder)
    const url = address ? httpsAddress(address) : null
    if (address && !url) throw new Error('Masukkan alamat HTTPS yang valid.')
    if(url && panels.attached(folder))return panels.open(url,signal,recover)
    let browser = projects.get(key)
    if (!browser) {
      const profile = session.fromPartition('persist:work-' + key)
      profile.setPermissionRequestHandler((_wc, _permission, answer) => answer(false))
      profile.setPermissionCheckHandler(() => false)
      const shell = new BrowserWindow({
        width: 1100, height: 780, minWidth: 530, minHeight: 330,
        title: 'Browser kerja · ' + path.basename(folder), backgroundColor: '#171c24', autoHideMenuBar: true,
        webPreferences: { preload: path.join(__dirname, 'work-browser-preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false },
      })
      shell.removeMenu()
      const view = new WebContentsView({ webPreferences: { session: profile, sandbox: true, nodeIntegration: false, contextIsolation: true, webSecurity: true } })
      const contents = view.webContents
      const state = () => ({
        address: httpsAddress(contents.getURL()) || '', title:contents.getTitle(), project: path.basename(folder) || folder,
        loading: contents.isLoading(), back: contents.navigationHistory.canGoBack(), forward: contents.navigationHistory.canGoForward(),
      })
      browser = { shell, view, state }
      projects.set(key, browser)
      const controller = shell.webContents
      controls.set(controller, browser)
      shell.contentView.addChildView(view)
      view.setVisible(false)
      const layout = () => {
        const [width, height] = shell.getContentSize()
        view.setBounds({ x: 0, y: 88, width, height: Math.max(0, height - 88) })
      }
      const announce = () => {
        if (shell.isDestroyed() || contents.isDestroyed()) return
        const next = state()
        view.setVisible(Boolean(next.address))
        controller.send('work-browser:state', next)
      }
      for (const name of ['did-navigate','did-navigate-in-page','did-start-loading','did-stop-loading','page-title-updated']) contents.on(name, announce)
      const allowWeb = (event, target) => { if (!httpsAddress(event.url || target)) event.preventDefault() }
      contents.on('will-navigate', allowWeb)
      contents.on('will-redirect', allowWeb)
      contents.setWindowOpenHandler(({url: target}) => {
        if (httpsAddress(target)) void contents.loadURL(target).catch(() => {})
        return { action: 'deny' }
      })
      controller.setWindowOpenHandler(() => ({ action: 'deny' }))
      controller.on('will-navigate', event => event.preventDefault())
      shell.on('resize', layout)
      shell.on('closed', () => {
        controls.delete(controller)
        projects.delete(key)
        if (!contents.isDestroyed()) contents.close()
      })
      layout()
      await shell.loadFile(path.join(__dirname, 'work-browser.html'))
    }
    if (browser.shell.isMinimized()) browser.shell.restore()
    browser.shell.show()
    if (url) {
      const contents = browser.view.webContents
      const stop = () => { if (!contents.isDestroyed()) contents.stop() }
      signal?.throwIfAborted()
      signal?.addEventListener('abort', stop, {once:true})
      try { await loadPage(contents, url, {signal}) } finally { signal?.removeEventListener('abort', stop) }
    }
    return browser
  }

  function current(folder) { return panels.attached(folder)?panels.current(folder):projects.get(projectKey(folder))?.view.webContents }
  async function pageState(folder,origin) {
    const contents=current(folder)
    if (!contents || contents.isDestroyed()) return 'closed'
    if (contents.isLoadingMainFrame()) return 'loading'
    const address=httpsAddress(contents.getURL())
    if(!address || new URL(address).origin!==origin) return 'redirect'
    return contents.executeJavaScriptInIsolatedWorld(1001,[{code:"document.querySelector('input[type=password],input[autocomplete=one-time-code]') ? 'login' : 'ready'"}]).catch(()=>'loading')
  }
  async function timeline(folder) {
    const contents = current(folder)
    if (!contents || !/^https:\/\/lms\.unikom\.ac\.id\/my\/(?:[?#]|$)/.test(contents.getURL())) return null
    return contents.executeJavaScriptInIsolatedWorld(1001, [{code:readerCode}])
  }
  async function read(folder) {
    const contents = current(folder)
    if (!contents || !httpsAddress(contents.getURL())) throw new Error('Buka halaman di Browser kerja proyek ini terlebih dahulu.')
    return contents.executeJavaScriptInIsolatedWorld(1001, [{ code: '(' + readArticle.toString() + ')()' }])
  }
  async function inspect(folder){
    const wc=current(folder)
    if(!wc || wc.isDestroyed() || !httpsAddress(wc.getURL()))return null
    return wc.executeJavaScriptInIsolatedWorld(1001,[{code:'('+designStats.toString()+')()'}])
  }
  async function visibleText(folder,task){
    const wc=current(folder)
    if(!wc||wc.isDestroyed()||wc.isLoadingMainFrame())return null
    const href=wc.getURL()
    if(!httpsAddress(href))return null
    const url=new URL(href)
    if((task.host&&url.host!==task.host)||(task.path&&task.path!==url.pathname))return null
    const page=await wc.executeJavaScriptInIsolatedWorld(1001,[{code:'('+visiblePage.toString()+')()'}])
    if(current(folder)!==wc||wc.isDestroyed()||wc.getURL()!==href||page?.host!==url.host)return null
    return page
  }
  return { open, current, timeline, read, visibleText, pageState, inspect, panels }
}

function visiblePage(){
  if(location.protocol!=='https:'||document.querySelector('input[type=password],input[autocomplete=one-time-code],input[autocomplete^="cc-"]')||
    /(?:^|[./?&#=_-])(?:login|sign-?in|auth|oauth2?|accounts?|passwords?|otp|verify|token|api[-_]?keys?|payment[s]?|billing|checkout|banking|vault|authorize)(?:$|[./?&#=_-])/i.test(location.href))return null
  const root=document.querySelector('article,main,[role=main]')||document.body
  if(!root)return null
  const lines=[]
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let n=0;n<1200&&walker.nextNode()&&lines.length<80;n++){
    const el=walker.currentNode.parentElement
    if(!el||el.closest('form,script,style,textarea,input,button,select,nav,[contenteditable],[role=textbox],[hidden],[aria-hidden=true],[inert]'))continue
    const text=walker.currentNode.textContent.trim()
    if(text.length<3||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
    const range=new Range()
    range.selectNodeContents(walker.currentNode)
    const r=range.getBoundingClientRect()
    if(r.width&&r.height&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth)lines.push(text.slice(0,360))
  }
  return {host:location.host,lines}
}

function readArticle() {
  if ((location.protocol !== 'https:' && !['localhost','127.0.0.1','[::1]'].includes(location.hostname)) || document.querySelector('input[type=password],input[autocomplete=one-time-code]')) return null
  const root = document.querySelector('article') || document.querySelector('main,[role=main]')
  if (!root) return null
  const paragraphs = Array.from(root.querySelectorAll('p')).filter(p => p.getClientRects().length && !p.closest('form,[contenteditable=true]'))
    .map(p => p.innerText.trim()).filter(Boolean).slice(0,3).map(line => line.slice(0,450))
  return paragraphs.length ? { host: location.hostname, title: document.title.slice(0,150), paragraphs } : null
}

module.exports = { createWorkBrowser, httpsAddress }
