// Run with node after npm run build. --live-lms also checks the signed-in Chrome dashboard.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')

if (!process.versions.electron) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cikharmes-workbench-'))
  try {
    for (const phase of process.argv.includes('--phone-card-only')?['phone-card']:process.argv.includes('--crisis-only')?['crisis']:process.argv.includes('--builtin-only')?['builtin']:process.argv.includes('--connections-only')?['connections']:process.argv.includes('--timing-only')?['timing']:process.argv.includes('--editor-only')?['editor']:process.argv.includes('--live-local')?['local-model']:process.argv.includes('--look-only')?['look']:process.argv.includes('--sidebar-only')?['sidebar']:process.argv.includes('--simple-only')?['simple']:process.argv.includes('--usage-only')?['usage']:process.argv.includes('--brain-only')?['brain']:process.argv.includes('--learning-only')?['self-learning']:process.argv.includes('--background-only')?['background']:process.argv.includes('--scheduled-only')?['scheduled']:process.argv.includes('--tui-only')?['tui']:process.argv.includes('--live-learning')?['learning']:process.argv.includes('--activity-only')?['activity','studio-resume']:process.argv.includes('--web-only')?['web']:process.argv.includes('--answers-only')?['answers']:process.argv.includes('--quick-only')?['quick']:process.argv.includes('--assistant-only')?['assistant']:process.argv.includes('--computer-only')?['computer']:process.argv.includes('--fallback-only')?['fallback']:process.argv.includes('--routines-only')?['routines']:process.argv.includes('--voice-only')?['voice']:process.argv.includes('--live-chrome-only')?['chrome-lms']:process.argv.includes('--planner-only')?['planner','plan-resume']:process.argv.includes('--native-only')?['native']:process.argv.includes('--terminal-only')?['first']:process.argv.includes('--operator-only')?['operator']:['first','resume','recovery','history','operator','activity','studio-resume','answers']) {
      const run = require('node:child_process').spawnSync(require('electron'), [__filename, ...process.argv.slice(2)], {
        stdio:'inherit', timeout:phase==='local-model'?600000:process.argv.includes('--live-lms')||phase==='native'?230000:phase==='computer'?560000:140000, env:{...process.env, CIKHARMES_TEST_PHASE:phase, CIKHARMES_TEST_ROOT:tmp, CIKHARMES_WORKSPACE:path.join(tmp,'Proyek A')},
      })
      process.exitCode = run.status ?? 1
      if (run.error) console.error(run.error.message)
      if (process.exitCode) break
    }
  } finally {
    if (path.dirname(tmp) === os.tmpdir() && path.basename(tmp).startsWith('cikharmes-workbench-')) {
      fs.rmSync(tmp, {force:true,recursive:true,maxRetries:8,retryDelay:250})
    }
  }
} else {
  const { app, BrowserWindow, dialog, session } = require('electron')
  const root=process.env.CIKHARMES_PACKAGED_TEST?path.join(process.env.CIKHARMES_PACKAGED_TEST,'resources','app.asar','electron'):path.resolve(__dirname,'../electron')
  const tmp = process.env.CIKHARMES_TEST_ROOT
  const first = process.env.CIKHARMES_WORKSPACE
  const second = path.join(tmp, 'Proyek B')
  fs.mkdirSync(first,{recursive:true})
  fs.mkdirSync(second,{recursive:true})
  app.setPath('userData',process.env.CIKHARMES_TEST_PHASE==='studio-resume'?path.join(tmp,'activity-profile'):path.join(tmp,['operator','activity'].includes(process.env.CIKHARMES_TEST_PHASE)?process.env.CIKHARMES_TEST_PHASE+'-profile':'profile'))
  Object.defineProperty(app,'isPackaged',{value:true})
  // Hermes' own settings decide whether it is the same account as Codex. The test brings its own, never this computer's.
  if(process.env.CIKHARMES_TEST_PHASE==='activity'){
    process.env.LOCALAPPDATA=path.join(tmp,'activity-local')
    fs.mkdirSync(path.join(process.env.LOCALAPPDATA,'hermes'),{recursive:true})
    fs.writeFileSync(path.join(process.env.LOCALAPPDATA,'hermes','config.yaml'),'model:\n  provider: openai-codex\n')
  }
  app.setAsDefaultProtocolClient = () => true
  app.setLoginItemSettings = () => {}
  // The person keeps using the laptop: test windows sit off screen and never take the focus. CIKHARMES_VISIBLE=1 shows them.
  if(!process.env.CIKHARMES_VISIBLE)app.on('browser-window-created',(_event,w)=>{
    const away=()=>{if(!w.isDestroyed())w.setPosition(-6000,-6000)}
    away();w.on('move',()=>{const [x]=w.getPosition();if(x>-5000)away()})
    w.show=()=>{away();w.showInactive()};w.focus=()=>{};w.moveTop=()=>{}
  })
  dialog.showOpenDialog = async () => ({canceled:false,filePaths:[second]})
  if(['usage','connections','timing','self-learning','editor','look','simple','brain','sidebar','background','tui','scheduled','computer','fallback','routines','answers','operator','activity','native','planner','chrome-lms','web','studio-resume','voice'].includes(process.env.CIKHARMES_TEST_PHASE)){
    const root=process.env.CIKHARMES_PACKAGED_TEST?path.join(process.env.CIKHARMES_PACKAGED_TEST,'resources','app.asar','electron'):path.resolve(__dirname,'../electron')
    require('./exercise-operator.cjs').mockProviders(root)
  }
  if(process.env.CIKHARMES_TEST_PHASE==='self-learning')require('./exercise-self-learning.cjs').prepare()
  if(process.env.CIKHARMES_TEST_PHASE==='editor')require('./exercise-editor.cjs').prepare()
  if(process.env.CIKHARMES_TEST_PHASE==='routines')require('./exercise-routines.cjs').prepare({first})
  if(process.env.CIKHARMES_TEST_PHASE==='scheduled')require('./exercise-scheduled.cjs').prepare()
  if(process.env.CIKHARMES_TEST_PHASE==='connections')require('./exercise-connections.cjs').prepare()
  if(process.env.CIKHARMES_TEST_PHASE==='tui')require('./exercise-tui.cjs').prepare({tmp})
  if(process.env.CIKHARMES_TEST_PHASE==='fallback')require('./exercise-fallback.cjs').prepare(root)
  if(process.env.CIKHARMES_TEST_PHASE==='builtin')require('./exercise-builtin.cjs').prepare(root,tmp)
  if(process.env.CIKHARMES_TEST_PHASE==='phone-card')require('./exercise-phone-card.cjs').prepare(root)
  if(process.env.CIKHARMES_TEST_PHASE==='crisis')require('./exercise-crisis.cjs').prepare(root,tmp)
  if(process.env.CIKHARMES_TEST_PHASE==='usage')require('./exercise-usage.cjs').prepare(root)
  if(process.env.CIKHARMES_TEST_PHASE==='computer')require('./exercise-computer-chat.cjs').prepare(root)
  if(process.env.CIKHARMES_TEST_PHASE==='local-model')require('./exercise-language.cjs').prepare(root)
  require(path.join(root,'main.cjs'))
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
  async function until(check, label) {
    const deviceInference=process.env.CIKHARMES_TEST_PHASE==='computer'&&process.env.CIKHARMES_BRAIN_ROOT&&['live steps','card for an important step'].includes(label)
    const max=deviceInference?1200:process.env.CIKHARMES_TEST_PHASE==='local-model'?1400:label==='completed response' && process.argv.includes('--live-lms')?1080:label==='completed response' && (process.argv.includes('--live-learning')||process.argv.includes('--live-codex')||process.argv.includes('--computer-only')||process.argv.includes('--native-only'))?480:process.env.CIKHARMES_TEST_PHASE==='voice'?800:150
    for (let i=0; i<(process.argv.includes('--native-only')?480:process.argv.includes('--computer-only')&&label==='completed response'?1200:max); i++) {
      const value = await check()
      if (value) return value
      await delay(150)
    }
    throw new Error('Timeout: ' + label)
  }
  async function test() {
    const win = await until(() => BrowserWindow.getAllWindows().find(w => /dist\/index\.html$/.test(w.webContents.getURL())), 'main window')
    const js = source => win.webContents.executeJavaScript(source).catch(error=>{
      console.error('Page step failed:',source.slice(0,160))
      throw error
    })
    // The window is off screen and never takes the real focus, so the page is told that it has it.
    if(!process.env.CIKHARMES_VISIBLE)try{win.webContents.debugger.attach('1.3');await win.webContents.debugger.sendCommand('Emulation.setFocusEmulationEnabled',{enabled:true})}catch(error){console.log('focus emulation off:',error.message)}
    const ready = () => until(() => js('Boolean(document.querySelector(".composer-wrap textarea"))'), 'composer')
    const lastText = () => js('document.querySelector(".message.assistant:last-child .markdown-body, .message.assistant:last-child .error-box")?.innerText || ""')
    async function submit(prompt){
      await js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,' + JSON.stringify(prompt) + ');el.dispatchEvent(new Event("input",{bubbles:true}))})()')
      await until(() => js('document.querySelector("[aria-label=\'Kirim pesan\']")?.disabled === false'), 'enabled send')
      await js('document.querySelector("[aria-label=\'Kirim pesan\']").click()')
    }
    async function send(prompt,interact) {
      const previous = await js('document.querySelectorAll(".message.assistant").length')
      await submit(prompt)
      if(interact)await interact()
      await until(() => js('document.querySelectorAll(".message.assistant").length > ' + previous + ' && !document.querySelector("[aria-label=\'Hentikan agent\']")'), 'completed response').catch(async error=>{
        const card=await js('document.querySelector(".operation")?.innerText||""')
        throw card?Error(error.message+', a card is still open: '+card.slice(0,200)):error
      })
      return lastText()
    }
    await ready()
    if(process.env.CIKHARMES_TEST_PHASE==='simple')return require('./exercise-simple.cjs')({win,js,until,send,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='usage')return require('./exercise-usage.cjs').run({win,js,until,send,delay,first})
    // These phases use the queue, progress, skill, and tool screens, which only the full view shows.
    if(['sidebar','resume','recovery','history','operator','activity','studio-resume','planner','plan-resume','web','native','learning'].includes(process.env.CIKHARMES_TEST_PHASE)||process.env.CIKHARMES_TEST_PHASE==='first'&&!process.argv.includes('--terminal-only')){
      if(await js('localStorage.getItem("advanced")!=="1"')){
        await js('document.querySelector(".sb-account").click()')
        await until(()=>js('!!document.querySelector(".sb-mode")'),'view switch')
        await js('document.querySelector(".sb-mode").click()')
        await until(()=>js('localStorage.getItem("advanced")==="1"'),'full view')
      }
    }
    if(process.env.CIKHARMES_TEST_PHASE==='operator'){
      const skills=await js('window.hermes.bootstrap().then(data=>data.skills.map(s=>s.id))')
      assert.ok(skills.includes('mcp-workspace')&&skills.includes('deep-research-council'))
      console.log('PASS: fresh profile loads '+skills.length+' bundled skills')
    }
    if(process.env.CIKHARMES_TEST_PHASE==='studio-resume'){
      const view=()=>js('window.hermes.studio()')
      const restored=await view()
      assert.equal(restored.rows[0]?.report?.hasTests,true)
      assert.equal(restored.tools[0]?.version,1)
      assert.equal(restored.tools[0]?.uses,2)
      assert.equal(restored.notes[0]?.text,'basis data SQLite')
      fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{'test:restart':'exit 88'}}))
      await js('document.querySelector(".new-chat").click()')
      await until(()=>js('!document.querySelector(".message")'),'empty chat')
      assert.match(await send('pakai tool audit lokal'),/test:restart/)
      assert.equal((await view()).tools[0].uses,3)
      assert.equal((await view()).tools[0].id,restored.tools[0].id)
      await js('document.querySelector("[aria-label=\'Tambah folder proyek\']").click()')
      await until(()=>js('document.querySelector(".breadcrumbs")?.innerText.includes("Proyek B")'),'switch to clean project')
      const other=await view()
      assert.notEqual(other.scope,restored.scope)
      assert.deepEqual(other.rows,[])
      assert.deepEqual(other.tools,[])
      assert.deepEqual(other.notes,[])
      console.log('PASS: encrypted rule and queue restored after full restart, reads fresh data, isolated across projects')
      return
    }
    if(process.env.CIKHARMES_TEST_PHASE==='local-model')return require('./exercise-language.cjs').run({js,send,first})
    if(process.env.CIKHARMES_TEST_PHASE==='learning'){
      return require('./exercise-learning.cjs')({js,send,first,until,profile:app.getPath('userData')})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='activity'){
      return require('./exercise-operator.cjs').testActivity({js,send,win,until,first,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='voice'){
      return require('./exercise-voice.cjs')({app,BrowserWindow,js,until})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='answers'){
      return require('./exercise-answers.cjs')({win,js,until,send,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='background')return require('./exercise-background.cjs')({win,js,until,send,submit,delay})
    if(process.env.CIKHARMES_TEST_PHASE==='sidebar')return require('./exercise-sidebar-look.cjs')({win,js,until,send,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='timing')return require('./exercise-timing.cjs')({win,js,until,send})
    if(process.env.CIKHARMES_TEST_PHASE==='self-learning')return require('./exercise-self-learning.cjs').run({win,js,until,send,delay})
    if(process.env.CIKHARMES_TEST_PHASE==='brain')return require('./exercise-brain-graph.cjs')({win,js,until,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='editor')return require('./exercise-editor.cjs').run({win,js,until,send,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='look')return require('./exercise-chat-look.cjs')({win,js,until,send,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='computer')return require('./exercise-computer-chat.cjs').run({win,js,until,send,delay})
    if(process.env.CIKHARMES_TEST_PHASE==='fallback'){
      return require('./exercise-fallback.cjs').run({win,js,until,send,delay,first})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='builtin')return require('./exercise-builtin.cjs').run({js,send,first})
    if(process.env.CIKHARMES_TEST_PHASE==='phone-card')return require('./exercise-phone-card.cjs').run({js,until})
    if(process.env.CIKHARMES_TEST_PHASE==='crisis')return require('./exercise-crisis.cjs').run({js,send})
    if(process.env.CIKHARMES_TEST_PHASE==='scheduled')return require('./exercise-scheduled.cjs').run({win,js,until,send,delay})
    if(process.env.CIKHARMES_TEST_PHASE==='connections')return require('./exercise-connections.cjs').run({win,js,until,delay})
    if(process.env.CIKHARMES_TEST_PHASE==='tui')return require('./exercise-tui.cjs').run({js,until,delay,first})
    if(process.env.CIKHARMES_TEST_PHASE==='routines'){
      return require('./exercise-routines.cjs').run({win,js,until,send,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='quick'){
      return require('./exercise-quick.cjs')({BrowserWindow,js,until,send})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='assistant'){
      return require('./exercise-assistant.cjs')({BrowserWindow,js,until,send,win,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='web'){
      return require('./exercise-web.cjs')({win,js,until,send,first})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='chrome-lms'){
      // Explicit opt-in only. No new tabs, logins, credentials, page titles or assignment data in logs.
      win.show()
      win.focus()
      await until(()=>win.isFocused(),'activate Cik Hermes before the live test')
      const overlay=()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kontrol remote Cik Hermes'&&w.isVisible())
      const {probe}=require('../electron/private-session.cjs')
      const foreground=async()=>{
        const {active,host}=JSON.parse(await probe({kind:'app',address:''},'activity'))
        return active?.toLowerCase()==='chrome'&&host==='lms.unikom.ac.id'
      }
      let foregroundDuringRead=false
      const result=await send('Cek tugas LMS UNIKOM pakai Chrome yang sudah terbuka',async()=>{
        const bar=await until(overlay,'Chrome indicator')
        await until(()=>bar.webContents.executeJavaScript('document.querySelector("#mode").innerText==="Chrome"'),'Chrome source')
        await until(()=>BrowserWindow.getAllWindows().some(w=>w.getTitle()==='Kursor remote Cik Hermes'&&w.isVisible()),'visible cursor layer')
        await until(async()=>bar.isDestroyed()||await bar.webContents.executeJavaScript('document.querySelector("#activity").innerText.includes("Membaca linimasa")'),'timeline read or dismissal')
        if(!bar.isDestroyed())foregroundDuringRead=await foreground()
      })
      if(!/aktivitas terlihat|keadaan kosong/.test(result)){
        const diagnostic=result.match(/^(Ada beberapa|Tab Dashboard|Windows belum|Dashboard LMS|Chrome belum|Tab Chrome|Dashboard sudah|Tab atau sesi|Dashboard belum|Batas waktu)[^\n]{0,120}/)
        throw Error(diagnostic?.[0]||'Linimasa tidak terbaca')
      }
      assert.ok(result.includes('Chrome'))
      assert.ok(foregroundDuringRead,'Chrome should have focus during the read')
      await until(()=>!overlay(),'remote indicator cleanup')
      await delay(200)
      assert.ok(await foreground(),'Chrome should stay in front after cleanup')
      console.log('PASS: live existing Chrome dashboard selected and foreground verified, timeline read, overlay labelled Chrome and dismissed')
      return
    }
    if(process.env.CIKHARMES_TEST_PHASE==='planner'){
      return require('./exercise-planner.cjs')({js,submit,send,win,until,delay,first})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='plan-resume'){
      await until(()=>js('document.querySelector(".message.assistant:last-child .plan-results")?.innerText.includes("Node.js internal")'),'restored partial after process exit')
      const saved=await js('window.hermes.listConversations().then(rows=>window.hermes.loadConversation(rows[0].id)).then(c=>c.messages.at(-1))')
      assert.deepEqual(saved.plan.map(r=>r.state),['done','stopped'])
      assert.equal((await js('window.hermes.latestCheckpoint('+JSON.stringify(saved.id)+')')).state,'cancelled')
      assert.equal(await js('!!document.querySelector(".accept-operation")'),false)
      assert.equal(await js('document.querySelector(".composer-wrap textarea").value'),'')
      console.log('PASS: full restart restores partial results and cancelled checkpoint without replay')
      assert.equal(await js('window.hermes.trainingPanel().then(v=>v.job?.next)'),1)
      const resumed=await send('lanjutkan rencana',async()=>{
        await until(()=>js('!!document.querySelector(".accept-operation")'),'review remaining npm test')
        await js('document.querySelector(".accept-operation").click()')
      })
      assert.match(resumed,/kode 0/)
      assert.doesNotMatch(resumed,/Node.js internal/)
      assert.equal(await js('window.hermes.trainingPanel().then(v=>v.job)'),null)
      assert.match(await send('Pelajari proyek ini'),/Skrip pengujian/)
      console.log('PASS: restarted plan runs only remaining test after consent and dynamic planner recognizes manifest')
      const full=await js('window.hermes.bootstrap().then(b=>window.hermes.saveConversation({id:crypto.randomUUID(),workspacePath:b.settings.workspacePath,messages:Array.from({length:240},(_,i)=>({id:crypto.randomUUID(),role:i%2?"assistant":"user",text:"Pesan latihan "+i}))}))')
      win.webContents.reload()
      await delay(400)
      await ready()
      await until(()=>js('document.querySelectorAll(".message").length===240'),'long chat loaded')
      await submit('cek cli')
      await until(()=>js('document.querySelector(".message.assistant:last-child")?.innerText.includes("Node.js internal")'),'reply after 240 messages')
      await js('window.flushChatOnClose()')
      const parts=await js('window.hermes.listConversations()')
      assert.equal(parts[0].messageCount,2)
      assert.equal(parts.find(c=>c.id===full.id)?.messageCount,240)
      await js('document.querySelector(".previous-chat").click()')
      await until(()=>js('document.querySelectorAll(".message").length===240 && document.querySelector(".message.assistant:last-child")?.innerText.includes("Pesan latihan 239")'),'earlier part of chat')
      console.log('PASS: message 241 creates a saved continuation and all previous messages are still accessible')
      return
    }
    if(process.env.CIKHARMES_TEST_PHASE==='native'){
      return require('./exercise-native-ui.cjs')({js,send,win,until,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='operator'){
      return require('./exercise-operator.cjs').testOperator({js,send,win,until,first,delay})
    }
    if(process.env.CIKHARMES_TEST_PHASE==='first'){
      await require('./exercise-terminal.cjs').testTerminal({win,js,until,delay})
      if(process.argv.includes('--terminal-only')){
        const result=await send('cek aku sedang ngapain?')
        assert.match(result,/Saat dicek, .+ sedang aktif/)
        assert.doesNotMatch(result,/https?:\/\/|\bCLI\b|panduan computer-use/)
        assert.match(await lastText(),/cuplikan jendela/)
        console.log('PASS: desktop request routed locally to the Windows foreground probe')
        await send('buka cmd')
        await until(()=>js('document.querySelector(".shell-tabs button")?.innerText==="CMD"'),'CMD shortcut')
        await until(()=>js('document.querySelector(".xterm-rows")?.innerText.includes("Proyek A>")'),'CMD prompt from chat')
        return
      }
    }
    if(process.env.CIKHARMES_TEST_PHASE==='history'){
      const next=await js('window.hermes.bootstrap()')
      assert.equal(next.settings.workspacePath,second)
      assert.equal(await js('window.hermes.trainingPanel().then(s=>s.practice.total)'),0)
      const other=await js('window.hermes.browserPanel("attach")')
      assert.deepEqual(other.recent,[])
      await js('window.hermes.browserPanel("detach")')
      await js('window.hermes.bootstrap().then(b=>window.hermes.saveSettings({...b.settings,workspacePath:'+JSON.stringify(first)+'}))')
      const prior=await js('window.hermes.browserPanel("attach")')
      const practice=await js('window.hermes.trainingPanel().then(s=>s.practice)')
      assert.equal(practice.total,4)
      assert.ok(practice.cases.every(x=>x.attempts===(x.id==='retry'?4:3)&&x.passed===3))
      console.log('PASS: local practice history survives restart without crossing projects')
      assert.ok(prior.recent.includes('https://workbench.example/'))
      assert.equal(prior.tabs.length,0)
      const after=await js('window.hermes.browserPanel("forget","https://workbench.example/")')
      assert.ok(!after.recent.includes('https://workbench.example/'))
      const store=path.join(tmp,'profile','browser')
      assert.ok(!fs.readdirSync(store).some(name=>fs.readFileSync(path.join(store,name)).includes('workbench.example')))
      console.log('PASS: encrypted recent pages survive restart without navigation or crossing projects')
      return
    }
    if (process.env.CIKHARMES_TEST_PHASE === 'recovery') {
      assert.match(await lastText(),/terputus sebelum jawaban selesai/)
      console.log('PASS: closing during work restores a clear interruption status')
      return
    }
    if (process.env.CIKHARMES_TEST_PHASE === 'resume') {
      if (!(await lastText())) {
        const state = await js('({folder:document.querySelector(".breadcrumbs")?.innerText, rows:document.querySelectorAll(".message").length, error:document.querySelector("[role=alert]")?.innerText})')
        const files = fs.readdirSync(path.join(tmp,'profile')).filter(name=>name.endsWith('.secure') || name==='Local State')
        const history = await js('window.hermes.listConversations().then(rows=>rows.map(row=>({folder:row.workspacePath,count:row.messageCount}))).catch(err=>err.message)')
        console.error('Resume diagnosis',state,files,history)
      }
      assert.match(await lastText(),/Belum ada latihan/)
      console.log('PASS: completed reply survived an immediate window close and fresh process')
      const profile = 'persist:work-' + createHash('sha256').update(path.resolve(second).toLowerCase()).digest('hex')
      session.fromPartition(profile).protocol.handle('https', () => new Promise(()=>{}))
      await js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,"buka https://pending.example");el.dispatchEvent(new Event("input",{bubbles:true}))})()')
      await until(()=>js('!document.querySelector("[aria-label=\'Kirim pesan\']").disabled'),'send is ready')
      await js('document.querySelector("[aria-label=\'Kirim pesan\']").click()')
      await until(()=>js('Boolean(document.querySelector(".live-remote-card"))'),'running local task')
      if(process.argv.includes('--preview')){
        const indicator=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kontrol remote Cik Hermes'&&w.isVisible()),'visible control indicator')
        await until(()=>indicator.webContents.executeJavaScript('!document.querySelector("#stop")?.disabled && document.querySelector("#mode")?.innerText.includes("Browser")'),'browser control')
        indicator.webContents.invalidate()
        await delay(400)
        const frame=await until(()=>indicator.webContents.capturePage().then(image=>image.isEmpty()?null:image).catch(()=>null),'indicator preview')
        fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-remote-preview.png'),frame.toPNG())
      }
      await closeToTrayThenQuit(win)
      return
    }
    if (process.argv.includes('--preview')) {
      const frame = await until(() => win.webContents.capturePage().then(image => image.isEmpty() ? null : image).catch(() => null), 'rendered preview')
      fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-workbench-preview.png'), frame.toPNG())
    }
    if (process.argv.includes('--live-codex')) {
      const reply=await send('Uji integrasi tanpa menjalankan perintah. Balas "Koneksi siap." lalu usulkan pintasan "daftar layanan" dengan action catalog menggunakan format CIK_TOOL di baris terakhir.')
      assert.match(reply,/koneksi siap/i)
      assert.doesNotMatch(reply,/CIK_TOOL/)
      const pending=await js('window.hermes.trainingPanel().then(s=>s.rows.find(r=>r.tool.trigger==="daftar layanan"))')
      assert.equal(pending?.decision,'pending')
      await js('window.hermes.trainingPanel("active",'+JSON.stringify(pending.id)+')')
      assert.match(await send('daftar layanan'),/Belum ada server MCP aktif/)
      console.log('PASS: real CLI proposed a tool that ran locally after review')
    }
    if(process.argv.includes('--live-workflow')){
      const answer=await send('Uji integrasi tanpa memanggil alat. Jawab Persiapan selesai. Usulkan satu CIK_TOOL pada baris terakhir, trigger periksa runtime, action workflow, steps hanya cli.versions.')
      assert.doesNotMatch(answer,/CIK_TOOL/)
      const row=await js('window.hermes.trainingPanel().then(s=>s.rows.find(r=>r.tool.trigger==="periksa runtime"))')
      if(!row)throw Error('Model belum mengembalikan workflow. '+answer.slice(0,180))
      assert.equal(row.decision,'pending')
      assert.deepEqual(row.tool.steps,['cli.versions'])
      await js('window.hermes.trainingPanel("active",'+JSON.stringify(row.id)+')')
      assert.match(await send('periksa runtime'),/Node.js internal/)
      const result=await send('Uji pemilihan tool periksa runtime. Tanpa memakai shell, gunakan format CIK_CALL yang ada di katalog untuk menampilkan versi CLI sekarang.')
      assert.match(result,/Node.js internal/)
      assert.equal(await js('window.hermes.trainingPanel().then(s=>s.rows.find(r=>r.id==='+JSON.stringify(row.id)+').uses)'),2)
      console.log('PASS: real CLI proposed a new workflow and chose it from a later model prompt')
    }
    assert.match(await send('halo'),/dibantu|obrolan/)
    assert.match(await send('makasih'),/Sama-sama/)
    if(process.argv.includes('--live-research')){
      assert.match(await send('cari penjelasan tentang fotosintesis'),/Wikipedia/)
      assert.match(await send('riset fotosintesis'),/cache proyek/)
    }
    assert.match(await send('latihan computer use'),/Latihan komputer lulus/)
    assert.match(await send('ulangi latihan gagal'),/Tidak ada latihan gagal/)
    assert.match(await send('daftar file + info komputer'),/RAM/)
    await js('window.hermes.workspaceTools("run",{line:"ls + cek komputer"})')
    const observed=await js('window.hermes.trainingPanel().then(s=>s.rows.find(r=>r.source==="Tool lokal"))')
    assert.equal(observed.decision,'pending')
    assert.deepEqual(observed.tool.steps,['project.files','computer.info'])
    console.log('PASS: matching chat and terminal commands suggest one shortcut for review')
    assert.match(await send('cek tools MCP aktif'),/Belum ada server MCP aktif/)
    await js('Array.from(document.querySelectorAll(".topbar-actions button")).find(b=>b.innerText==="Progres").click()')
    assert.match(await js('document.querySelector(".progress-panel").innerText'),/MCP lokal/)
    await js('document.querySelector("[aria-label=\'Tutup progres\']").click()')
    await js('document.querySelector(".options-trigger").click()')
    assert.ok(await js('Boolean(document.querySelector("[aria-label=Thinking]"))'))
    await js('document.querySelector(".options-trigger").click()')
    await js('document.querySelector("[aria-label=\'Buka pengaturan\']").click()')
    await js('document.querySelector(".mode-switch[aria-pressed=false]")?.click()')
    await until(()=>js('Array.from(document.querySelectorAll(".settings-tabs button")).some(b=>b.innerText==="Training")'),'advanced settings')
    await js('Array.from(document.querySelectorAll(".settings-tabs button")).find(b=>b.innerText==="Training").click()')
    await until(()=>js('document.querySelector(".learn-status")?.innerText'),'training data')
    assert.equal(await js('document.querySelectorAll(".practice-list .passed").length'),4)
    const practiceWindow=()=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/computer-practice.html'))
    const practiceControl=()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kontrol remote Cik Hermes'&&w.isVisible())
    await js('document.querySelector(".practice-start").click()')
    await until(practiceWindow,'isolated exercise window')
    const control=await until(practiceControl,'cancellation control')
    await until(()=>control.webContents.executeJavaScript('document.querySelector("#stop")?.disabled===false'),'enabled stop button')
    await control.webContents.executeJavaScript('document.querySelector("#stop").click()')
    await until(()=>js('document.querySelector(".practice-foot").innerText.includes("terhenti")'),'training cancelled')
    assert.equal(practiceWindow(),undefined)
    assert.equal(practiceControl(),undefined)
    console.log('PASS: stop on remote overlay aborts the exercise and removes both windows')
    assert.equal(await js('window.hermes.trainingPanel().then(s=>s.practice.total)'),1)
    await js('document.querySelector(".practice-start").click()')
    const fixture=await until(practiceWindow,'new exercise window')
    assert.equal(await fixture.webContents.executeJavaScript('typeof window.hermes'),'undefined')
    const indicator=await until(practiceControl,'visible control indicator')
    await until(()=>indicator.webContents.executeJavaScript('document.querySelector("#mode")?.innerText.includes("Latihan komputer")'),'exercise status')
    await until(()=>js('document.querySelectorAll(".practice-list .passed").length===4 && document.querySelector(".practice-list").innerText.includes("2/2 berhasil")'),'full training run')
    console.log('PASS: stop and resume practice, confirm all four results in Training')
    assert.equal(await js('document.querySelector(".settings-page").scrollWidth <= document.querySelector(".settings-page").clientWidth'),true)
    assert.ok(await js('document.querySelector(".settings-tabs").clientHeight>=36'))
    if(process.argv.includes('--preview')){
      win.show()
      await delay(350)
      fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-training-preview.png'),(await win.webContents.capturePage()).toPNG())
      const [w,h]=win.getSize()
      win.setSize(902,690)
      await delay(400)
      assert.ok(await js('[".practice-card",".practice-list",".settings-page"].every(s=>{const el=document.querySelector(s);return el.scrollWidth<=el.clientWidth+1})'))
      fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-training-compact-preview.png'),(await win.webContents.capturePage()).toPNG())
      win.setSize(w,h)
      await delay(350)
    }
    // Sabotage only the local exercise. A missing empty-state marker must not count as a success.
    await js('document.querySelector(".practice-start").click()')
    const faulty=await until(practiceWindow,'fixture for recovery')
    await until(()=>faulty.webContents.executeJavaScript('typeof window.startExercise==="function"'),'exercise script')
    await faulty.webContents.executeJavaScript('document.addEventListener("click",e=>{if(e.target.innerText==="Coba lagi")e.stopImmediatePropagation()},true)')
    await until(()=>js('document.querySelector(".practice-list .failed b")?.innerText==="Pulihkan halaman"'),'failed scenario marked')
    await js('document.querySelector(".practice-actions .text-button").click()')
    await until(()=>js('document.querySelectorAll(".practice-list .passed").length===4 && document.querySelector(".practice-list").innerText.includes("3/4 berhasil")'),'failed scenario recovered')
    assert.deepEqual(await js('window.hermes.trainingPanel().then(s=>s.practice.cases.map(x=>x.attempts))'),[3,3,3,4])
    console.log('PASS: failure detected and retried without repeating passed exercises')
    await js('Array.from(document.querySelectorAll(".settings-tabs button")).find(b=>b.innerText==="Komputer").click()')
    assert.match(await js('document.querySelector(".settings-page").innerText'),/CUA Driver/)
    await js('Array.from(document.querySelectorAll(".side-nav button")).find(b=>b.innerText==="Chat").click()')
    if (process.argv.includes('--live-lms')) {
      for(const prompt of ['cek tugas LMS UNIKOM','cek tugas LMS saya','coba cek tugas sudah login','apa aja tugas yang ada di lms unikom']){
        const result = await send(prompt)
        if(!/aktivitas terlihat|keadaan kosong/.test(result))throw Error('Linimasa tidak terverifikasi. '+(result.includes('Dashboard belum')?'Login belum selesai.':'Periksa sesi LMS.'))
      }
      console.log('PASS: original chat prompt returned live LMS timeline')
    }
    const partition = 'persist:work-' + createHash('sha256').update(path.resolve(first).toLowerCase()).digest('hex')
    let pageText = 'Halaman untuk verifikasi.'
    session.fromPartition(partition).protocol.handle('https',req=>{
      let body='<title>Uji proyek</title><main><p>' + pageText + '</p></main>'
      if(req.url.includes('lms.unikom.ac.id'))body='<body id="page-my-index"><input type="password"><script>setTimeout(()=>document.body.innerHTML=`<div class="block_timeline"><a class="event-name-url">Tugas simulasi</a></div>`,1100)</script>'
      if(req.url.includes('artikel.example'))body='<input type="password"><script>setTimeout(()=>document.body.innerHTML=`<article><p>Artikel setelah sesi aktif</p></article>`,1100)</script>'
      return new Response(body,{headers:{'Content-Type':'text/html'}})
    })
    await require('./exercise-panel.cjs').testPanel({win,js,until,delay,send,first})
    assert.match(await send('cek tugas LMS UNIKOM di browser kerja'),/Tugas simulasi/)
    assert.match(await send('cek tugas LMS saya di browser kerja'),/Tugas simulasi/)
    assert.match(await send('baca https://artikel.example'),/Artikel setelah sesi aktif/)
    const tabCount=(await js('window.hermes.browserPanel("state")')).tabs.length
    assert.match(await send('cek tugas LMS UNIKOM di browser kerja'),/Tugas simulasi/)
    const selected=await js('window.hermes.browserPanel("state")')
    assert.equal(selected.tabs.length,tabCount)
    assert.match(selected.address,/^https:\/\/lms\.unikom\.ac\.id\/my\//)
    console.log('PASS: existing simulated dashboard selected without opening another tab')
    await js('document.querySelector(".dock-toggle").click()')
    await delay(160)
    console.log('PASS: browser resumes two simulated sites after a login screen')
    assert.match(await send('Ajari: cek materi => buka https://workbench.example'),/Latihan tersimpan/)
    assert.match(await send('cek materi'),/workbench\.example/)
    const browser = BrowserWindow.getAllWindows().find(w => w !== win && w.getTitle().includes('Browser kerja'))
    assert.ok(browser)
    assert.equal(await browser.contentView.children[0].webContents.executeJavaScript('typeof window.hermes'), 'undefined')
    assert.match(await send('baca halaman ini di browser kerja'),/Halaman untuk verifikasi/)
    await js('document.querySelector(".chat-digest summary").click()')
    assert.match(await js('document.querySelector(".chat-digest").innerText'),/Halaman untuk verifikasi/)
    pageText = 'Halaman sudah diperbarui.'
    await send('cek materi')
    assert.match(await send('baca halaman ini di browser kerja'), /Halaman sudah diperbarui/)
    await delay(600)
    win.webContents.reload()
    await delay(400)
    await ready()
    assert.match(await send('lihat latihan proyek'),/cek materi/)
    await js('document.querySelector("[aria-label=\'Tambah folder proyek\']").click()')
    await until(() => js('document.querySelector(".breadcrumbs")?.innerText.includes("Proyek B") && !document.querySelector(".message")'), 'isolated project')
    assert.match(await send('lihat latihan proyek'),/Belum ada latihan/)
    console.log('PASS: native composer, work browser isolation, prompt training, reload, project switch, chat summary')
    await closeToTrayThenQuit(win)
  }
  // X keeps the app in the tray; Keluar in the tray menu quits and saves the chat.
  async function closeToTrayThenQuit(win){
    const closed = new Promise(resolve=>win.once('closed',resolve))
    win.close()
    await delay(300)
    assert.ok(!win.isDestroyed()&&!win.isVisible(),'the X button hides the window to the tray')
    app.quit()
    await closed
  }
  app.whenReady().then(test).then(() => app.quit()).catch(err => {console.error(err);app.exit(1)})
}
