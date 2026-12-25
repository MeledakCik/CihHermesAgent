// Publishing through the real app window: node scripts/exercise-publish.cjs (after npm run build), --preview saves pictures.
// Depup, the browser sign-in and the model are stand-ins here, so nothing reaches the internet.
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib')
const prefix='cikharmes-publish-'

if(!process.versions.electron){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),prefix))
  try{
    const run=require('node:child_process').spawnSync(require('electron'),[__filename,...process.argv.slice(2)],{stdio:'inherit',timeout:180000,
      env:{...process.env,CIKHARMES_TEST_ROOT:tmp,CIKHARMES_WORKSPACE:path.join(tmp,'Warung Kopi')}})
    process.exitCode=run.status??1
    if(run.error)console.error(run.error.message)
  }finally{fs.rmSync(tmp,{force:true,recursive:true,maxRetries:8,retryDelay:250})}
}else{
  const {app,BrowserWindow,shell}=require('electron')
  const tmp=process.env.CIKHARMES_TEST_ROOT,folder=process.env.CIKHARMES_WORKSPACE
  fs.mkdirSync(folder,{recursive:true})
  app.setPath('userData',path.join(tmp,'profile'))
  Object.defineProperty(app,'isPackaged',{value:true})
  app.setAsDefaultProtocolClient=()=>true
  app.setLoginItemSettings=()=>{}
  require('./exercise-operator.cjs').mockProviders(path.resolve(__dirname,'../electron'))
  const sites=new Map(),asked=[],outside=[],real=globalThis.fetch
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms))
  shell.openExternal=async address=>{
    const url=new URL(address),q=url.searchParams
    assert.equal(url.origin+url.pathname,'https://depup.cloud/connect/authorize')
    void real(q.get('redirect_uri')+'?'+new URLSearchParams({code:'kode',state:q.get('state'),iss:'https://depup.cloud'})).then(r=>r.text())
  }
  const unpack=f=>f.encoding==='gzip+base64'?zlib.gunzipSync(Buffer.from(f.content,'base64')):Buffer.from(f.content,'base64')
  const answer={
    list_websites:()=>({sites:[...sites.values()].map(({id,url,expiresAt})=>({id,url,expiresAt,views:4})),maxSites:3}),
    inspect_website:a=>({files:[...sites.get(a.site_id).files].map(([p,b])=>({path:p,size:b.length}))}),
    deploy_website:a=>{const id=a.name+'-uji',s={id,url:'https://'+id+'.contoh.test/',expiresAt:Date.now()+a.ttl_hours*36e5,files:new Map(a.files.map(f=>[f.path,unpack(f)]))};sites.set(id,s);return s},
    update_website:a=>{const s=sites.get(a.site_id);for(const f of a.files||[])s.files.set(f.path,unpack(f));for(const p of a.delete_paths||[])s.files.delete(p);return s},
    delete_website:a=>{sites.delete(a.site_id);return {id:a.site_id}},
  }
  const stream=(...rows)=>new Response(rows.map(row=>'data: '+JSON.stringify(row)+'\n\n').join('')+'data: [DONE]\n\n')
  globalThis.fetch=async(input,init={})=>{
    const url=String(input?.url||input)
    if(/^http:\/\/127\.0\.0\.1:/.test(url))return real(input,init)
    if(url.endsWith('.contoh.test/'))return new Response('ok')
    if(url==='https://depup.cloud/api/mcp/oauth/register')return Response.json({client_id:'klien'},{status:201})
    if(url==='https://depup.cloud/api/mcp/oauth/token')return Response.json({access_token:'akses',refresh_token:'segar',expires_in:3600})
    if(url==='https://depup.cloud/api/mcp'){const {params}=JSON.parse(init.body);return Response.json({result:{content:[],structuredContent:answer[params.name](params.arguments)}})}
    if(url.startsWith('https://api.groq.com/')){
      if(url.endsWith('/models'))return Response.json({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'}]})
      const body=JSON.parse(init.body);asked.push(body)
      if(body.tools?.some(t=>t.function.name==='file_write')&&!body.messages.some(m=>m.role==='tool'))return stream({choices:[{delta:{tool_calls:[{index:0,id:'c1',function:{name:'file_write',arguments:JSON.stringify({path:'toko/index.html',content:'<!doctype html><title>Toko Bunga</title><h1>Toko Bunga</h1>\n'})}}]},finish_reason:'tool_calls'}]})
      return stream({choices:[{delta:{content:'Halaman toko bunga sudah jadi.'},finish_reason:'stop'}]})
    }
    outside.push(url);throw Error('No network in this test: '+url)
  }
  require('../electron/main.cjs')
  async function until(check,label){
    for(let i=0;i<200;i++){const value=await check();if(value)return value;await delay(150)}
    throw Error('Timeout: '+label)
  }
  async function test(){
    const win=await until(()=>BrowserWindow.getAllWindows().find(w=>/dist\/index\.html$/.test(w.webContents.getURL())),'main window')
    const js=source=>win.webContents.executeJavaScript(source).catch(error=>{console.error('Page step failed:',source.slice(0,160));throw error})
    const shot=async name=>{
      if(!process.argv.includes('--preview'))return
      win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
      fs.writeFileSync(path.join(os.tmpdir(),prefix+name+'.png'),(await win.webContents.capturePage()).toPNG())
    }
    // Settings sits in the account menu since 0.31.
    const click=async text=>{if(text==='Pengaturan'){await js('document.querySelector(".sb-account")?.click()');await new Promise(r=>setTimeout(r,200));return js('(()=>{const el=[...document.querySelectorAll(".sb-menu button")].find(e=>e.innerText.trim().startsWith("Pengaturan"));el?.click();return !!el})()')}return clickNow(text)}
    const clickNow=text=>js('(()=>{const el=[...document.querySelectorAll("button,[role=tab],summary")].find(e=>e.innerText.trim().startsWith('+JSON.stringify(text)+'));el?.click();return !!el})()')
    const composer=()=>until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'composer')
    // Answers one card and returns its text.
    const card=async(title,yes=true,name)=>{
      const text=await until(async()=>{const t=await js('document.querySelector(".accept-operation")?.closest("section,article,[role=dialog],.operation-card,div[class*=operation]")?.innerText||document.body.innerText');return await js('!!document.querySelector(".accept-operation")')&&t.includes(title)&&t},'card '+title)
      if(name)await shot(name)
      if(yes)await js('document.querySelector(".accept-operation").click()')
      else assert.ok(await js('(()=>{const b=document.querySelector(".accept-operation"),o=[...b.parentElement.querySelectorAll("button")].find(x=>x!==b);o?.click();return !!o})()'),'a button that says no')
      return text
    }
    const send=async(prompt,interact)=>{
      const before=await js('document.querySelectorAll(".message.assistant").length')
      await js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,'+JSON.stringify(prompt)+');el.dispatchEvent(new Event("input",{bubbles:true}))})()')
      await until(()=>js('document.querySelector("[aria-label=\'Kirim pesan\']")?.disabled===false'),'enabled send')
      await js('document.querySelector("[aria-label=\'Kirim pesan\']").click()')
      await interact?.()
      await until(()=>js('document.querySelectorAll(".message.assistant").length>'+before+'&&!document.querySelector("[aria-label=\'Hentikan agent\']")'),'answer to '+prompt)
      return js('document.querySelector(".message.assistant:last-child .markdown-body, .message.assistant:last-child .error-box")?.innerText||""')
    }
    await composer()
    const step=text=>console.log('PASS:',text)
    assert.match(await send('publikasikan web ini'),/Belum ada website di proyek ini/)
    step('a project without a website is explained')
    fs.writeFileSync(path.join(folder,'index.html'),'<!doctype html><title>Kopi</title><script src="app.js"></script><h1>Kopi</h1>')
    fs.writeFileSync(path.join(folder,'app.js'),'1');fs.writeFileSync(path.join(folder,'.env'),'KUNCI=1');fs.writeFileSync(path.join(folder,'pelanggan.csv'),'Ani')
    assert.match(await send('publikasikan web ini',()=>card('Sambungkan akun Depup?',false)),/Dibatalkan/)
    assert.equal(sites.size,0)
    step('saying no to the sign-in sends nothing')
    let shown
    const online=await send('publikasikan web ini',async()=>{await card('Sambungkan akun Depup?',true,'login');shown=await card('Publikasikan website ini?',true,'kartu')})
    assert.match(online,/sudah tayang: https:\/\/warung-kopi-uji\.contoh\.test/);assert.match(shown,/pelanggan\.csv/);assert.match(shown,/\.env/)
    await shot('tayang')
    assert.deepEqual([...sites.get('warung-kopi-uji').files.keys()].sort(),['app.js','index.html'])
    step('sign-in and publish from chat, private files stay home')
    fs.writeFileSync(path.join(folder,'index.html'),'<h1>Kopi baru</h1>')
    assert.match(await send('publikasikan web ini',()=>card('Perbarui website publik ini?')),/link yang sama/)
    assert.equal(sites.get('warung-kopi-uji').files.get('index.html').toString(),'<h1>Kopi baru</h1>')
    step('a second time updates the same link')
    await click('Pengaturan');await delay(500);await click('Akun & model');await until(()=>js('document.body.innerText.includes("Tersambung. Buka proyek website")'),'connected in settings')
    await js('[...document.querySelectorAll("b")].find(b=>b.innerText==="Website publik lewat Depup").scrollIntoView({block:"center"})');await shot('pengaturan')
    step('the settings card shows the account')
    await click('Chat');await composer()
    await js('window.hermes.saveSettings({provider:"hermes",modelProvider:"groq",modelId:"openai/gpt-oss-20b",apiKeys:{groq:"uji"}})')
    const both=await send('Buatkan website toko bunga satu halaman, lalu publikasikan',async()=>{await card('toko/index.html');shown=await card('Publikasikan website ini?',true,'gabungan')})
    assert.match(both,/toko bunga sudah jadi/i);assert.match(both,/sudah tayang: https:\/\/toko-uji/)
    assert.ok(asked.length&&!asked.some(b=>JSON.stringify(b.messages.slice(-1)).includes('lalu publikasikan')),'the model only gets the building part')
    step('the model builds a website and the app publishes the new one')
    assert.match(await send('daftar website publik'),/2 dari 3/)
    assert.match(await send('turunkan website publik 1',()=>card('Matikan link ini?')),/sudah dimatikan/)
    assert.equal(sites.size,1)
    step('list and remove')
    const saved=fs.readdirSync(path.join(tmp,'profile')).filter(name=>/depup|published/.test(name))
    assert.equal(saved.length,2)
    for(const name of saved)assert.ok(!/segar|akses|contoh\.test/.test(fs.readFileSync(path.join(tmp,'profile',name),'utf8')),name+' is encrypted')
    step('the sign-in is stored encrypted')
    if(outside.length)console.log('Blocked requests:',[...new Set(outside.map(u=>new URL(u).hostname))].join(', '))
  }
  app.whenReady().then(test).then(()=>app.exit(0)).catch(async error=>{
    console.error(error)
    const win=BrowserWindow.getAllWindows().find(w=>/dist\/index\.html$/.test(w.webContents.getURL()))
    if(win)console.error('SCREEN',(await win.webContents.executeJavaScript('document.body.innerText').catch(()=>'')).slice(-1500))
    app.exit(1)
  })
}
