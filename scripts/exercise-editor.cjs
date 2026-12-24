// The code editor in the real window: open, type, save, an AI change with review, an agent's change, a conflict, restart.
// Run: node scripts/smoke-workbench.cjs --editor-only [--preview]. The model and the agent are stand-ins on this computer.
const assert=require('node:assert/strict')
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const {turns}=require('./exercise-operator.cjs')
function prepare(){const {shell}=require('electron');shell.trashItem=async full=>fs.rmSync(full,{recursive:true})}
async function run({win,js,until,send,delay,first}){
  const file=path.join(first,'src','hitung.ts'),read=()=>fs.readFileSync(file,'utf8')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  const start='export function total(items: number[]) {\n  let sum = 0\n  for (const item of items) sum += item\n  return sum\n}\n'
  fs.writeFileSync(file,start);fs.writeFileSync(path.join(first,'README.md'),'# Latihan\n')
  const git=(...args)=>require('node:child_process').execFileSync('git',['-c','user.name=uji','-c','user.email=uji@example.test',...args],{cwd:first,stdio:'ignore'})
  git('init');git('add','.');git('commit','-m','awal')
  let reply='',prompts=[]
  const server=http.createServer((request,response)=>{let raw='';request.on('data',d=>{raw+=d}).on('end',()=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'openai/gpt-oss-20b'}]}))
    prompts.push(raw)
    response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta:{content:reply},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
  })})
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  require('../electron/model-sources.cjs').sources.groq.base='http://127.0.0.1:'+server.address().port
  const click=selector=>js('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');if(!el)throw Error("missing "+'+JSON.stringify(selector)+');el.click()})()')
  const has=(selector,label)=>until(()=>js('!!document.querySelector('+JSON.stringify(selector)+')'),label||selector)
  const button=text=>js('Array.from(document.querySelectorAll(".code-editor button")).find(b=>b.innerText.trim()==='+JSON.stringify(text)+').click()')
  const body=()=>js('Array.from(document.querySelectorAll(".code-view .cm-line")).map(l=>l.textContent).join("\\n")')
  const key=(keyCode,modifiers=[])=>{for(const type of ['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode,modifiers})}
  const type=async text=>{await js('document.querySelector(".code-view .cm-content").focus()');await win.webContents.insertText(text)}
  const shot=async(name,w=1440,h=900)=>{if(!process.argv.includes('--preview'))return;win.setSize(w,h);win.webContents.invalidate();await delay(600);fs.writeFileSync(path.join(process.env.CIKHARMES_LOOK_DIR||os.tmpdir(),'editor-'+name+'.png'),(await win.webContents.capturePage()).toPNG())}
  const memory=async()=>{const {app}=require('electron');await delay(1500);return Math.round(app.getAppMetrics().find(m=>m.pid===win.webContents.getOSProcessId()).memory.workingSetSize/1024)}
  win.showInactive();win.setSize(1440,900);win.focus();win.webContents.focus()
  try{
    await js('window.hermes.saveSettings({provider:"auto",cikMode:"flash",apiKeys:{groq:"uji"},workspaceAccess:true})')
    const before=await memory()
    // In the simple view the editor sits in Mode lanjutan; a one-time hint turns it on.
    if(await js('!document.querySelector(\'.sidebar button[title="Buka dan ubah file proyek"]\')')){
      await has('.sb-hint','hint about Mode lanjutan')
      await js('Array.from(document.querySelectorAll(".sb-hint button")).find(b=>b.innerText==="Nyalakan").click()')
      await delay(300)
      if(await js('!!document.querySelector(".sb-hint")'))throw Error('the hint stays after it was used')
    }
    await click('.sidebar button[title="Buka dan ubah file proyek"]')
    await has('.code-tree .code-row[title="src"]','file tree')
    await shot('kosong')
    await click('.code-row[title="src"]');await has('.code-row[title="src/hitung.ts"]')
    await click('.code-row[title="src/hitung.ts"]')
    await until(async()=>(await body()).includes('sum += item'),'file text')
    await until(()=>js('document.querySelectorAll(".code-view .cm-line span").length>5'),'colours')
    console.log('RAM window: '+before+' MB before, '+await memory()+' MB with the editor open')
    // Type and save.
    await type('// catatan\n')
    await until(()=>js('!!document.querySelector(".code-tab .unsaved")'),'unsaved mark')
    assert.equal(read(),start);key('S',['control'])
    await until(()=>read().startsWith('// catatan\n'),'Ctrl+S')
    await until(()=>js('!document.querySelector(".code-tab .unsaved")'),'saved mark')
    console.log('PASS: open, type and save')
    // Ask for a change, look at it, take it back, ask again and accept.
    const next=read().replace(/  let sum[\s\S]*return sum/,'  return items.reduce((sum, item) => sum + item, 0)')
    for(const accept of [false,true]){
      reply=next
      key('I',['control']);await has('.code-ask input','ask box')
      await js('(()=>{const el=document.querySelector(".code-ask input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"pakai reduce");el.dispatchEvent(new Event("input",{bubbles:true}))})()')
      if(!accept)await shot('minta')
      await js('document.querySelector(".code-ask").requestSubmit()')
      await has('.code-bar.review','review');assert.ok((await body()).includes('reduce'));assert.ok(!read().includes('reduce'),'not saved before a yes')
      assert.ok(await js('!!document.querySelector(".cm-deletedChunk")'),'the old lines are shown')
      if(!accept)await shot('tinjau')
      await button(accept?'Terima semua':'Kembalikan semua')
      await until(()=>js('!document.querySelector(".code-bar.review")'),'review ends')
      if(!accept)assert.ok((await body()).includes('sum += item'))
    }
    await until(()=>read()===next,'accepted change is saved')
    assert.match(prompts[0],/pakai reduce/)
    console.log('PASS: an AI change is reviewed, taken back, and accepted')
    // The agent in the chat edits the open file.
    turns.push({edit:()=>fs.writeFileSync(file,next.replace('total','jumlah')),events:[{type:'item.completed',item:{type:'file_change',id:'f',changes:[{path:file,kind:'update'}]}},{type:'item.completed',item:{type:'agent_message',id:'m',text:'Nama fungsi sudah diganti.'}}]})
    await js('window.hermes.saveSettings({provider:"codex",apiKeys:{},workspaceAccess:true})')
    win.webContents.reload();await delay(1200);await has('.composer-wrap textarea','reloaded')
    await click('.sidebar button[title="Buka dan ubah file proyek"]')
    await until(async()=>(await body()).includes('reduce'),'tab restored after a reload')
    await type('// belum disimpan\n');await until(()=>js('!!document.querySelector(".code-tab .unsaved")'),'dirty before sending')
    turns[0].edit=()=>fs.writeFileSync(file,read().replace('total','jumlah'))
    await send('Perbaiki nama fungsi total di src/hitung.ts menjadi jumlah')
    assert.ok(read().includes('// belum disimpan'),'typed text was saved before the agent started')
    await until(async()=>(await body()).includes('jumlah'),'agent change appears')
    assert.match(await js('document.querySelector(".code-bar.review").innerText'),/Cik Hermes baru saja mengubah file ini/)
    await has('.file-links button','file link under the answer')
    await shot('agent');await button('Terima semua')
    console.log('PASS: the agent\'s change shows up for review')
    // Both sides changed: nothing is overwritten without a choice.
    await type('// punyaku\n');fs.writeFileSync(file,read()+'// dari luar\n')
    await has('.code-bar.warn','conflict bar');key('S',['control']);await delay(400)
    assert.ok(read().includes('dari luar')&&!read().includes('punyaku'));await shot('bentrok')
    await button('Pakai versi disk');await until(async()=>(await body()).includes('dari luar'),'disk version')
    console.log('PASS: a conflict waits for the person')
    // Unsaved text survives a reload of the window.
    await type('// draf\n');await delay(1700);win.webContents.reload();await delay(1200);await has('.composer-wrap textarea','reloaded again')
    await click('.sidebar button[title="Buka dan ubah file proyek"]')
    await until(async()=>(await body()).includes('// draf'),'draft restored');assert.ok(!read().includes('// draf'))
    // Find a file, search all files, compare with Git, terminal in place of the chat.
    key('P',['control']);await has('.code-finder input','quick open');await win.webContents.insertText('readme')
    await until(()=>js('document.querySelector(".code-finder [aria-selected=true]")?.innerText.includes("README.md")'),'found README');key('Enter')
    await until(async()=>(await body()).includes('Latihan'),'README open')
    key('F',['control','shift']);await has('.code-search input','search');await js('document.querySelector(".code-search input").focus()');await win.webContents.insertText('reduce')
    await has('.code-search section button','search hit');await shot('cari');await click('.code-search section button')
    await until(async()=>(await body()).includes('reduce'),'hit opened')
    await click('[aria-label="Bandingkan dengan commit terakhir"]');await has('.code-bar.review','git compare');await button('Selesai')
    if(process.argv.includes('--preview')){await js('document.documentElement.dataset.theme="light"');await shot('terang');await js('document.documentElement.dataset.theme="dark"')}
    await click('[aria-label="Terminal di editor"]');await has('.shell-pane .xterm','terminal next to the editor');await shot('terminal')
    assert.ok(await js('!!document.querySelector(".code-editor")'),'the editor stays open');await click('[aria-label="Tampilkan chat"]');await has('.chat-layout','chat is back')
    if(await js('!!document.querySelector(".app-shell.folded")'))await click('[aria-label="Tampilkan sidebar"]')
    await until(()=>js('getComputedStyle(document.querySelector(".sidebar")).visibility==="visible"'),'the sidebar can always be opened');await shot('sidebar');await click('[aria-label="Sembunyikan sidebar"]')
    for(const w of [1250,1100,900]){win.setSize(w,760);await until(()=>js('Math.abs(outerWidth-'+w+')<30'),'window '+w);await shot('lebar-'+w,w,760);assert.ok(await js('document.documentElement.scrollWidth<=innerWidth+1&&document.querySelector(".code-main").clientWidth>250'),'fits at '+w)}
    console.log('PASS: drafts, quick open, search, Git compare and three widths')
  }finally{server.close()}
}
module.exports={prepare,run}
