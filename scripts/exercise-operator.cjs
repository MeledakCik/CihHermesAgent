const assert=require('node:assert/strict')
const {session}=require('electron')
const {createHash}=require('node:crypto')
const path=require('node:path')
const fs=require('node:fs')
const os=require('node:os')
const turns=[]
const calls=[]
// Substitute both providers in the isolated operator process so no test prompt can reach an account.
function mockProviders(root){
  const cp=require('node:child_process')
  const {PassThrough}=require('node:stream')
  const {EventEmitter}=require('node:events')
  const {spawn,spawnSync}=cp
  require(path.join(root,'codex-location.cjs')).windowsCodex=()=>'fixture-codex'
  cp.spawnSync=(cmd,args,opts)=>{
    if(cmd==='where.exe'&&args[0]==='hermes')return {status:0,stdout:'fixture-hermes'}
    if(cmd==='fixture-codex')return {status:0,stdout:args[0]==='login'?'Logged in using ChatGPT':'{}'}
    return spawnSync(cmd,args,opts)
  }
  cp.spawn=(cmd,args,opts)=>{
    if(!['fixture-hermes','fixture-codex'].includes(cmd)){
      if(args?.includes('--query-file')||args?.includes('--output-last-message'))throw Error('Unexpected provider in test')
      return spawn(cmd,args,opts)
    }
    calls.push(cmd)
    const next=turns.shift()
    assert.ok(next)
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),stderr:new PassThrough()})
    child.stdin.resume()
    child.stdin.once('finish',()=>setTimeout(()=>{
      next.edit?.()
      if(next.err)child.stderr.write(next.err)
      for(const item of next.events||[])child.stdout.write(JSON.stringify(item)+'\n')
      child.emit('close',next.err?1:0)
    },next.wait||0))
    return child
  }
}

async function testOperator({js,send,win,until,first,delay}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show()
    win.webContents.invalidate()
    await delay(450)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
  const decision=async()=>{
    await until(()=>js('!!document.querySelector(".accept-operation")'),'operation review')
    const label=await js('document.querySelector(".operation strong")?.innerText')
    if(!label)throw Error(await js('document.querySelector(".message:last-child")?.innerText'))
    return label
  }
  const fixture=path.join(first,'package.json')
  const write=script=>fs.writeFileSync(fixture,JSON.stringify({name:'latihan-lokal',version:'1.0.0',scripts:{'test:unit':script,lint:'node -e "process.exit(2)"'}}))
  fs.writeFileSync(path.join(first,'check.cjs'),"console.log('Memeriksa komponen'); console.log('API_KEY=test-secret-123');setTimeout(()=>console.log('Semua komponen lulus'),1800)")
  write('node check.cjs')
  assert.match(await send('uji proyek',async()=>{
    assert.equal(await decision(),'npm run test:unit')
    await click('.operation footer button')
  }),/dibatalkan/)
  assert.match(await send('npm test',async()=>{
    assert.equal(await decision(),'npm run test:unit')
    write('node other.cjs')
    await click('.accept-operation')
  }),/telah berubah/)
  write('node check.cjs')
  assert.match(await send('uji proyek',async()=>{
    assert.equal(await decision(),'npm run test:unit')
    await click('.accept-operation')
    await until(()=>js('document.querySelector(".agent-output")?.innerText.includes("Memeriksa komponen")'),'terminal stream')
    assert.ok(await js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'))
    assert.ok(!await js('document.querySelector(".agent-output").innerText.includes("test-secret-123")'))
  }),/berhasil dijalankan/)
  assert.ok(await js('document.querySelector(".agent-output").innerText.includes("Semua komponen lulus")'))
  await shot('agent')
  const stats=()=>js('window.hermes.trainingPanel().then(s=>s.adaptive)')
  assert.equal((await stats()).passed,1)
  assert.match(await send('npm run lint',async()=>{await decision();await click('.accept-operation')}),/kode 2/)
  const after=await stats()
  assert.equal(after.total,2)
  assert.equal(after.passed,1)
  assert.doesNotMatch(JSON.stringify(after),/check.cjs|test-secret|Memeriksa komponen/)
  fs.writeFileSync(path.join(first,'long.cjs'),"console.log('Menunggu interupsi'); setTimeout(()=>require('node:fs').writeFileSync('continued.txt','bad'),3300)")
  write('node long.cjs')
  await send('uji proyek',async()=>{
    await decision()
    await click('.accept-operation')
    await until(()=>js('document.querySelector(".agent-output")?.innerText.includes("Menunggu interupsi")'),'long project script')
    await click('[aria-label="Hentikan agent"]')
  })
  assert.equal((await stats()).total,2)
  fs.writeFileSync(fixture,JSON.stringify({name:'latihan-lint',version:'1.0.0',scripts:{lint:'node lint.cjs','lint:fix':'node fix.cjs'}}))
  fs.writeFileSync(path.join(first,'lint.cjs'),"process.exit(require('node:fs').existsSync('fixed.txt')?0:1)")
  fs.writeFileSync(path.join(first,'fix.cjs'),"require('node:fs').writeFileSync('fixed.txt','ok')")
  assert.match(await send('jalankan npm run lint',async()=>{
    assert.equal(await decision(),'npm run lint')
    await click('.accept-operation')
    await until(()=>js('document.querySelector(".accept-operation")?.innerText.includes("Perbaiki")'),'lint repair offer')
    await click('.accept-operation')
  }),/Pemeriksaan ulang.*lulus/)
  assert.equal((await stats()).items.find(x=>x.key==='lint:fix').passed,1)
  console.log('PASS: explicit one-shot fix via project lint:fix followed by recheck')
  console.log('PASS: approval, changed manifest, live npm output, redaction, exit codes and local training')
  const profile='persist:work-'+createHash('sha256').update(path.resolve(first).toLowerCase()).digest('hex')
  session.fromPartition(profile).protocol.handle('https',()=>new Response('<html lang="id"><style>body{font:18px system-ui;padding:25px;color:#2d3342}button{padding:10px;margin-right:8px;border:0;border-radius:6px}</style><h2>Daftar kegiatan</h2><button onclick="document.querySelector(\'p\').textContent=\'Detail terlihat\'; window.count=(window.count||0)+1">Detail</button><button>Arsip</button><button>Arsip</button><p>Belum ada pilihan</p></html>',{headers:{'Content-Type':'text/html'}}))
  assert.match(await send('buka https://latihan.example'),/terbuka/)
  const tab=await until(()=>win.contentView.children.find(x=>x.webContents?.getURL()==='https://latihan.example/'),'test browser')
  const web=source=>tab.webContents.executeJavaScript(source)
  assert.match(await send('lihat tombol'),/3 kontrol/)
  await until(()=>js('document.querySelector(".operation img")?.naturalWidth>0'),'real preview image')
  await shot('vision')
  assert.match(await send('klik tombol Arsip'),/beberapa tombol/)
  assert.match(await send('klik tombol Detail',async()=>{
    await decision()
    await web('document.querySelector("button").replaceWith(document.querySelector("button").cloneNode(true))')
    await click('.accept-operation')
  }),/berubah/)
  assert.equal(await web('window.count||0'),0)
  assert.match(await send('klik tombol Detail',async()=>{
    await decision()
    await click('.accept-operation')
  }),/Tampilan halaman berubah/)
  assert.equal(await web('window.count'),1)
  await web('document.body.append(Object.assign(document.createElement("input"),{type:"password"})); true')
  assert.match(await send('lihat tombol'),/privat/)
  const server=require('node:http').createServer((_req,res)=>res.end('OK'))
  const listen=port=>new Promise(resolve=>server.listen(port,'127.0.0.1',resolve))
  await listen(0)
  const port=server.address().port
  await new Promise(resolve=>server.close(resolve))
  const before=await js('window.hermes.browserPanel("state").then(s=>s.tabs.length)')
  try{
    const timer=setTimeout(()=>void listen(port),450)
    const response=await send('buka http://127.0.0.1:'+port)
    clearTimeout(timer)
    assert.match(response,/terbuka/)
    assert.equal(await js('window.hermes.browserPanel("state").then(s=>s.tabs.length)'),before+1)
    assert.equal((await stats()).items.find(x=>x.key==='retry')?.passed,1)
  }finally{server.closeAllConnections();server.close()}
  await delay(500)
  assert.equal(fs.existsSync(path.join(first,'continued.txt')),false)
  console.log('PASS: cancelled npm process tree, transient local server failure recovered in the same tab')
  await js('window.flushChatOnClose()')
  const saved=await js('window.hermes.listConversations().then(rows=>window.hermes.loadConversation(rows[0].id))')
  assert.doesNotMatch(JSON.stringify(saved),/test-secret|Memeriksa komponen|data:image|check.cjs|Detail terlihat/)
  await click('[aria-label="Tutup panel kerja"]')
  await click('[aria-label="Buka pengaturan"]')
  await js('document.querySelector(".mode-switch[aria-pressed=false]")?.click()')
  await until(()=>js('Array.from(document.querySelectorAll(".settings-tabs button")).some(b=>b.innerText==="Training")'),'advanced settings')
  await js('Array.from(document.querySelectorAll(".settings-tabs button")).find(b=>b.innerText==="Training").click()')
  await until(()=>js('!!document.querySelector(".adaptive-log summary")'),'outcome panel')
  await click('.adaptive-log summary')
  await js('document.querySelector(".adaptive-log").scrollIntoView({block:"center"})')
  assert.match(await js('document.querySelector(".adaptive-log").innerText'),/Pemulihan halaman/)
  await shot('adaptive')
  await js('Array.from(document.querySelectorAll(".side-nav button")).find(b=>b.innerText==="Chat").click()')
  turns.push({err:'fetch failed'},{events:[{type:'item.completed',item:{type:'agent_message',text:'Pulih setelah koneksi kembali.'}}]})
  assert.match(await send('Jelaskan istilah antrian lokal dalam satu kalimat'),/Pulih setelah/)
  assert.deepEqual(calls,['fixture-codex','fixture-codex'])
  turns.push({err:'fetch failed',events:[{type:'item.started',item:{type:'command_execution'}}]})
  assert.match(await send('Jelaskan pola antrean secara singkat'),/Koneksi/)
  assert.equal(calls.length,3)
  await click('.access-select .app-select-trigger')
  await click('.access-select [role="option"]')
  await until(()=>js('document.querySelector(".access-select .app-select-value").innerText==="Rencana"'),'plan mode')
  // Hermes is offered only when it does not share the spent ChatGPT account.
  await js('window.hermes.saveSettings({hermesProvider:"gemini"})')
  turns.push({err:'HTTP 429'},{events:[{type:'result',text:'Plan berhasil dipulihkan.'}]})
  assert.match(await send('Jelaskan urutan prioritas pada antrean',async()=>{
    assert.match(await decision(),/Hermes/)
    assert.equal(calls.length,4)
    await click('.accept-operation')
  }),/Plan berhasil/)
  assert.deepEqual(calls.slice(-2),['fixture-codex','fixture-hermes'])
  console.log('PASS: simulated provider disconnect, no replay after tool start, consent before alternate provider')
  console.log('PASS: image preview, duplicate and replaced button refused, exactly one click, private page excluded, ephemeral data omitted from chat')
}
async function testActivity({js,send,win,until,first,delay}){
  const {nativeTheme}=require('electron')
  const source=path.join(first,'timeline.ts')
  fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{'test:unit':'node check.cjs'},dependencies:{react:'19'}}))
  fs.writeFileSync(source,'export function visible(items) {\n  return items\n}\n')
  const item=(type,id,values,started=false)=>({type:started?'item.started':'item.completed',item:{type,id,...values}})
  turns.push({edit:()=>fs.writeFileSync(source,'export function visible(items) {\n  return items.filter(item => item.active)\n    .sort((a, b) => a.deadline - b.deadline)\n}\n'),events:[
    item('command_execution','a',{command:'Get-ChildItem'},true),
    item('command_execution','a',{command:'Get-ChildItem',exit_code:0,aggregated_output:'timeline.ts\npackage.json'}),
    item('command_execution','b',{command:'npm run',exit_code:0,aggregated_output:'test:unit\nAPI_KEY=invalid-123'}),
    item('file_change','c',{changes:[{path:source,kind:'update'}]}),
    item('command_execution','d',{command:'npm run test:unit'},true),
    item('command_execution','d',{command:'npm run test:unit',exit_code:0,aggregated_output:'> node check.cjs\n\n✓ Menampilkan tugas aktif\n✓ Mengurutkan tugas berdasarkan tenggat\n\n2 pengujian lulus'}),
    item('agent_message','e',{text:'Daftar tugas kini hanya menampilkan **tugas aktif** dengan tenggat terdekat di urutan pertama. Kedua pengujian lulus.'})
  ]})
  assert.match(await send('Perbarui timeline.ts agar tugas aktif diurutkan berdasarkan tenggat, lalu uji hasilnya.'),/Kedua pengujian/)
  const click=sel=>js('document.querySelector('+JSON.stringify(sel)+').click()')
  const layout=async()=>{
    await delay(300)
    assert.equal(await js('Array.from(document.querySelectorAll(".trace,.trace-panel,.trace-entry,.trace-bar")).every(el=>el.scrollWidth<=el.clientWidth+1)'),true)
  }
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    const bounds=await js('(()=>{const {x,y,width,height}=document.querySelector(".trace").getBoundingClientRect();return [x,y,width,height].map(Math.round)})()')
    const [x,y,width,height]=bounds
    const frame=await win.webContents.capturePage({x:x-10,y:y-8,width:width+20,height:height+16})
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),frame.toPNG())
  }
  await until(()=>js('document.querySelectorAll(".trace-entry").length===5'),'5 activity rows')
  await click('.trace li:nth-child(2) button')
  assert.doesNotMatch(await js('document.querySelector(".trace").innerText'),/invalid-123/)
  await click('.trace li:nth-child(2) button')
  await click('.trace li:nth-child(3) button')
  await click('.trace li:nth-child(4) button')
  assert.equal(await js('document.querySelectorAll(".trace-code [data-mark=\'+\']").length'),2)
  assert.equal(await js('document.querySelectorAll(".trace-code [data-mark=\'-\']").length'),1)
  assert.match(await js('document.querySelector(".trace-console").innerText'),/2 pengujian lulus/)
  const state=await js('window.hermes.trainingPanel()')
  assert.equal(state.tools.count,18)
  assert.equal(state.rows[0].decision,'active')
  assert.deepEqual(state.rows[0].tool.steps,['project.files','project.scripts'])
  assert.doesNotMatch(JSON.stringify(state),/invalid-123|check.cjs|timeline.ts|pengujian lulus/)
  win.show()
  win.setSize(1340,1000)
  for(const size of ['wide','narrow','restored']){
    nativeTheme.themeSource=size==='narrow'?'light':'dark'
    await js('document.querySelector(".trace").style.maxWidth="'+(size==='narrow'?'330px':'100%')+'";document.querySelector(".trace").scrollIntoView({block:"center",behavior:"instant"})')
    await layout()
    if(size!=='restored')await shot('activity-'+size)
  }
  await click('.trace-summary')
  assert.equal(await js('document.querySelectorAll(".trace-panel").length'),0)
  await click('.trace-summary')
  await js('window.flushChatOnClose()')
  const saved=await js('window.hermes.listConversations().then(rows=>window.hermes.loadConversation(rows[0].id))')
  assert.equal(saved.messages.at(-1).trace.length,5)
  assert.doesNotMatch(JSON.stringify(saved),/item\.active|invalid-123|check.cjs|test:unit|2 pengujian lulus|Get-ChildItem/)
  await click('.trace li:last-child button')
  await until(()=>js('!!document.querySelector(".tool-library")'),'training link')
  assert.match(await js('document.querySelector(".tool-library").innerText'),/18 tool/)
  await click('.tool-library summary')
  await js('document.querySelector(".tool-library").scrollIntoView({block:"center",behavior:"instant"})')
  await delay(350)
  if(process.argv.includes('--preview')){
    const [x,y,width,height]=await js('(()=>{const {x,y,width,height}=document.querySelector(".tool-library").getBoundingClientRect();return [x,y,width,height].map(Math.round)})()')
    const frame=await win.webContents.capturePage({x:x-12,y:y-10,width:width+24,height:height+20})
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-tool-library-preview.png'),frame.toPNG())
  }
  await js('Array.from(document.querySelectorAll(".side-nav button")).find(b=>b.innerText==="Chat").click()')
  await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'return from training')
  assert.match(await send(state.rows[0].tool.trigger),/Skrip proyek/)
  assert.match(await send('cek kesiapan pengujian'),/Versi CLI/)
  const stats=await js('window.hermes.trainingPanel()')
  assert.equal(stats.tools.items.reduce((n,r)=>n+r.local,0),5)
  assert.equal(stats.rows[0].uses,1)
  assert.equal(calls.length,1)
  const newChat=async()=>{
    await click('.new-chat')
    await until(()=>js('!document.querySelector(".message")'),'chat reset')
  }
  const rows=()=>js('window.hermes.trainingPanel().then(({rows,tools})=>({rows,tools}))')
  await newChat()
  turns.push({events:[item('agent_message','plan',{text:'CIK_RUN["project.packages","project.tests"]'})]})
  assert.match(await send('Setiap pagi saya cek dependensi proyek dan daftar skrip pengujian.'),/test:unit/)
  const created=await rows()
  assert.equal(created.rows.length,2)
  const learned=created.rows[0]
  assert.equal(learned.decision,'active')
  assert.equal(learned.source,'Codex CLI')
  assert.equal(learned.checked,true)
  assert.equal(calls.length,2)
  await newChat()
  fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{'test:fresh':'exit 21',start:'exit 11'},dependencies:{fresh:'1.0'}}))
  const answer=await send('Bisa tampilkan nama dependensi dan skrip tes proyek ini?')
  assert.match(answer,/test:fresh/)
  assert.doesNotMatch(answer,/test:unit|start|timeline\.ts/)
  const after=await rows()
  assert.equal(after.rows.length,2)
  assert.equal(after.rows[0].id,learned.id)
  assert.equal(after.rows[0].uses,1)
  assert.equal(calls.length,2)
  await newChat()
  assert.match(await send('Bagaimana cara cek dependensi dan skrip tes? Cukup jelaskan alurnya, belum perlu membaca berkas.'),/belum membuka/)
  assert.deepEqual(await rows(),after)
  assert.equal(calls.length,2)
  turns.push({events:[item('agent_message','bad',{text:'CIK_CALL 0'})]})
  assert.match(await send('Jelaskan fungsi skrip tes dari contoh. Gunakan data ini saja.'),/tidak sesuai/)
  assert.deepEqual(await rows(),after)
  turns.push({events:[item('command_execution','cmd',{exit_code:-1,command:'Get-ChildItem',aggregated_output:'Failed to create unified exec process: app runtime provisioning service is unavailable; refusing helper fallback'}),item('agent_message','final',{text:'Berhasil.'})]})
  assert.match(await send('Tolong identifikasi konfigurasi lint di repositori.'),/Terminal Codex gagal/)
  assert.deepEqual(await rows(),after)
  turns.push({events:[
    item('command_execution','files',{command:'Get-ChildItem -Force | Select-Object -ExpandProperty Name',exit_code:0}),
    item('command_execution','packages',{command:'npm pkg get dependencies devDependencies',exit_code:0}),
    item('agent_message','summary',{text:'Paket dan daftar berkas sudah diperiksa.'})
  ]})
  assert.match(await send('Bagaimana gambaran awal isi repositori Node ini?'),/sudah diperiksa/)
  const pure=(await rows()).rows[0]
  assert.equal(pure.decision,'active')
  assert.deepEqual(pure.tool.steps,['project.files','project.packages'])
  assert.equal(pure.source,'Codex CLI')
  fs.renameSync(path.join(first,'package.json'),path.join(first,'sample.json'))
  assert.match(await send('Cek daftar file dan skrip pengujian'),/package.json tidak tersedia/)
  assert.equal((await rows()).rows.length,3)
  assert.equal(calls.length,5)
  await newChat()
  assert.match(await send('Latihan agent'),/41\/41 lulus/)
  assert.equal(await js('window.hermes.trainingPanel().then(s=>s.agentLab.passed)'),41)
  assert.match(await send('Lihat memori proyek'),/Skrip pengujian/)
  assert.match(await send('Ingat situs tugas belajar.example'),/tersimpan di perangkat/)
  assert.match(await send('Lihat memori proyek'),/belajar\.example/)
  assert.match(await send('Lupakan situs tugas'),/telah dilupakan/)
  assert.doesNotMatch(await send('Lihat memori proyek'),/belajar\.example/)
  fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{'test:today':'exit 1'},dependencies:{demo:'1.0'}}))
  assert.match(await send('Cek rutin'),/test:today/)
  assert.equal(calls.length,5)
  const manifest=path.join(first,'package.json')
  fs.writeFileSync(manifest,'{')
  assert.match(await send('Cek rutin'),/Perbaikan v2 siap/)
  assert.equal(await js('window.hermes.trainingPanel().then(s=>s.metrics.repairs)'),1)
  const fsp=require('node:fs/promises'),read=fsp.readFile
  let attempts=0
  fsp.readFile=async(file,...args)=>{
    if(file===manifest&&++attempts===3)fs.writeFileSync(file,JSON.stringify({scripts:{'test:repaired':'exit 4'}}))
    return read(file,...args)
  }
  try{assert.match(await send('Cek rutin'),/test:repaired/)}finally{fsp.readFile=read}
  assert.equal(attempts,3)
  assert.equal(calls.length,5)
  assert.ok(await js('window.hermes.trainingPanel().then(s=>s.metrics.saved>0&&s.metrics.reused>=2)'))
  turns.push({events:[item('agent_message','planned',{text:'CIK_PLAN ["project.files","project.tests"]'})]})
  assert.match(await send('Susun rencana untuk melihat berkas dan pengujian proyek',async()=>{
    await until(()=>js('!!document.querySelector(".accept-operation")'),'plan approval')
    await click('.accept-operation')
  }),/test:repaired/)
  assert.equal(calls.length,6)
  await require('./exercise-studio.cjs')({first,js,send,win,until,click,delay,item,turns,newChat,shot,calls})
  console.log('PASS: upgraded retry strategy used in chat, project planner checks consent, estimated savings')
  // Back to the simple view, which has no training tab.
  await click('.sb-account')
  await until(()=>js('!!document.querySelector(".sb-mode")'),'account menu')
  await click('.sb-mode')
  await click('[aria-label="Buka pengaturan"]')
  await until(()=>js('!!document.querySelector(".simple-sync .toggle")'),'basic settings')
  assert.equal(await js('document.querySelector(".settings-tabs").innerText.includes("Training")'),false)
  assert.equal(await js('!!document.querySelector(".budget-card, .turso-card")'),false)
  if(process.argv.includes('--preview')){
    win.webContents.invalidate()
    await delay(500)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-simple-preview.png'),(await win.webContents.capturePage()).resize({width:1060}).toPNG())
  }
  await click('.mode-switch')
  await until(()=>js('Array.from(document.querySelectorAll(".settings-tabs button")).some(b=>b.innerText==="Training")'),'advanced settings')
  await js('Array.from(document.querySelectorAll(".settings-tabs button")).find(b=>b.innerText==="Training").click()')
  await until(()=>js('document.querySelector(".project-recall")?.innerText.includes("Skrip pengujian")'),'recent routine')
  await click('.practice-agent button')
  await until(()=>js('document.querySelector(".native-result")?.innerText.includes("41/41 lulus")'),'agent practice from UI')
  for(const size of [1240,890]){
    win.setSize(size,880)
    if(process.argv.includes('--preview')&&size===1240){
      await js('document.querySelector(".training-overview").scrollIntoView({block:"center",behavior:"instant"})')
      await delay(350)
      fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-training4-preview.png'),(await win.webContents.capturePage()).toPNG())
    }
    await js('document.querySelector(".project-recall").scrollIntoView({block:"center",behavior:"instant"})')
    await delay(320)
    assert.ok(await js('Array.from(document.querySelectorAll(".project-recall, .practice-agent, .settings-page")).every(e=>e.scrollWidth<=e.clientWidth+1)'))
    assert.ok(await js('document.querySelector(".training-overview").scrollWidth<=document.querySelector(".training-overview").clientWidth+1'))
    if(process.argv.includes('--preview')&&size===1240)fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-memory-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  console.log('PASS: local exercises, saved and forgotten task site, routine recall with new manifest')
  console.log('PASS: validated model plan, clean chat reuse, no read on advice, invalid call, failed shell and missing manifest')
  console.log('PASS: Electron activity timeline, shell, actual file diff, responsive layout, private persistence, reviewed workflow and local reuse with no provider call')
}
module.exports={testOperator,mockProviders,testActivity,calls,turns}
