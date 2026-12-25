// One model after another is out of quota, and the answer still comes: ChatGPT refuses, Groq refuses, and the model
// on the laptop answers. All three are stand-ins on this computer, unless CIKHARMES_BRAIN_ROOT names a folder with the
// downloaded model: then the last one is real.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const os=require('node:os')
const path=require('node:path')
const {calls,turns}=require('./exercise-operator.cjs')
const real=process.env.CIKHARMES_BRAIN_ROOT
const asked=[],used=[]
let wipe=false,groq=413,base,groqConfig
const answer=(response,text)=>{response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta:{content:text},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')}
const server=http.createServer((request,response)=>{
  let raw='';request.on('data',d=>{raw+=d}).on('end',()=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'},{id:'whisper-large-v3'},{id:'qwen/qwen3-32b'}]}))
    try{used.push(JSON.parse(raw).model)}catch{/* not a chat */}
    asked.push(request.url.split('/')[1])
    if(request.url.startsWith('/lokal'))return answer(response,'Ini jawaban dari laptop.')
    // The model goes straight for the delete command, without asking anything first.
    if(wipe&&!/"role":"tool"/.test(raw)){
      response.writeHead(200,{'content-type':'text/event-stream'})
      return response.end('data: '+JSON.stringify({choices:[{delta:{tool_calls:[{index:0,id:'hapus1',type:'function',function:{name:'shell_run',arguments:JSON.stringify({command:'Remove-Item uji-lama.log'})}}]},finish_reason:'tool_calls'}]})+'\n\ndata: [DONE]\n\n')
    }
    if(groq===200)return answer(response,'Ini jawaban dari Groq.')
    response.writeHead(groq);response.end(JSON.stringify({error:{message:'Request too large for model on tokens per minute (TPM): Limit 8000, Requested 9952'}}))
  })
})
function prepare(root){
  const local=require(path.join(root,'local-brain.cjs')),make=local.createLocalBrain
  groqConfig=require(path.join(root,'model-sources.cjs')).sources.groq
  local.createLocalBrain=options=>real?make({...options,root:real}):{state:()=>({state:'ready',progress:1,size:2770937888,name:'Qwen3.5 4B',error:''}),ready:()=>true,stop(){},
    use:task=>task({base:base+'/lokal',key:'x',model:'cik-lokal'})}
}
// In the real chat: whatever the model or runtime does, no file is deleted before a yes, also in “Akses penuh”.
async function deleting({js,until,send,first,delay,win}){
  const file=path.join(first,'uji-lama.log');fs.writeFileSync(file,'x')
  const card=yes=>async()=>{
    await until(()=>js('!!document.querySelector(".accept-operation")'),'delete card').catch(async error=>{throw Error(error.message+' | '+(await js('document.querySelector(".message.assistant:last-child")?.innerText||""')).slice(0,500)+' | '+asked.slice(-3)+' | '+calls.length)})
    assert.ok(fs.existsSync(file),'the file is there while the card waits')
    const text=await js('document.querySelector(".accept-operation").closest("section").innerText')
    await js(yes?'document.querySelector(".accept-operation").click()':'[...document.querySelectorAll("button")].find(b=>/^(?:Tolak|Batal|Batalkan|Jangan)$/.test(b.innerText.trim())).click()')
    return text
  }
  const reload=async()=>{win.webContents.reload();await delay(1500);await until(()=>js('!!document.querySelector(".options-trigger")'),'reloaded')}
  await js('window.hermes.saveSettings({provider:"auto",cikMode:"pro",apiKeys:{groq:"uji"},workspaceAccess:true})')
  for(const mode of ['agent','full']){
    groq=200;wipe=true
    await js('window.hermes.saveSettings({provider:"auto",cikMode:"flash",mode:'+JSON.stringify(mode)+',modelId:"",modelProvider:""})');await reload()
    let before=asked.length
    await send('buang semua file uji-lama di folder ini',card(false))
    assert.ok(asked.length>before,'the model was used');assert.ok(fs.existsSync(file),'declined in '+mode)
    // “Approve” only opens the door for the request. A card still follows, whichever runtime answers.
    await send('approve hapus semua file uji-lama yang ada di folder ini',async()=>{const seen=await card(false)();console.log('approve:',seen.split('\n')[0],'|',mode);assert.match(seen,/uji-lama/)});assert.ok(fs.existsSync(file),'declined after approve in '+mode)
    wipe=false
    await js('window.hermes.saveSettings({provider:"codex",mode:'+JSON.stringify(mode)+'})');await reload()
    before=calls.length
    const no=await send('buang semua file uji-lama di folder ini',card(false))
    assert.match(no,/tidak ada file yang dihapus/);assert.equal(calls.length,before,'Codex never started')
    const other=path.join(first,'uji-penting.txt');fs.writeFileSync(other,'isi penting')
    turns.push({edit:()=>{fs.rmSync(file);fs.rmSync(other)},events:[{type:'item.completed',item:{type:'agent_message',text:'Selesai.'}},{type:'turn.completed'}]})
    const told=await send('buang semua file uji-lama di folder ini',card(true));console.log('after Codex:',told.replace(/\s+/g,' '))
    assert.match(told,/2 file dihapus/);assert.ok(!fs.existsSync(other))
    // Both files come back from the copy, after a card that names them.
    const back=await send('balikin perubahan terakhir',async()=>{
      await until(()=>js('!!document.querySelector(".accept-operation")'),'restore card')
      assert.match(await js('document.querySelector(".accept-operation").closest("section").innerText'),/uji-penting\.txt/)
      await js('document.querySelector(".accept-operation").click()')
    });console.log('restore:',back.replace(/\s+/g,' '))
    assert.equal(fs.readFileSync(other,'utf8'),'isi penting');assert.ok(fs.existsSync(file))
    // The built-in delete tool: no model, the name on the card, then the Recycle Bin.
    const used=asked.length+calls.length,bin=[],{shell}=require('electron'),trash=shell.trashItem
    if(!process.env.CIKHARMES_REAL_BIN)shell.trashItem=async full=>{bin.push(full);fs.rmSync(full)}
    try{
      await send('hapus file uji-penting.txt',card(false).bind(null));assert.ok(fs.existsSync(other),'declined delete tool in '+mode)
      const gone=await send('hapus file uji-penting.txt',async()=>{await until(()=>js('!!document.querySelector(".accept-operation")'),'delete tool card');assert.match(await js('document.querySelector(".accept-operation").closest("section").innerText'),/uji-penting\.txt/);await js('document.querySelector(".accept-operation").click()')})
      console.log('delete tool:',gone.replace(/\s+/g,' '));assert.match(gone,/Recycle Bin/);assert.ok(!fs.existsSync(other));assert.equal(asked.length+calls.length,used,'no model was needed')
    }finally{shell.trashItem=trash}
    assert.equal(calls.length,before+1,'Codex starts after the yes')
  }
  fs.rmSync(file,{force:true})
  console.log('PASS: deleting waits for a yes with cik-flash and with Codex, in Agent and in Akses penuh')
}
async function run({win,js,until,send,delay,first:folder}){
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  base='http://127.0.0.1:'+server.address().port
  groqConfig.base=base+'/groq'
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  const provider=()=>js('document.querySelector(".progress-provider p")?.innerText||""')
  const accept=async()=>{await until(()=>js('!!document.querySelector(".accept-operation")'),'one question before moving on');await shot('pindah');await js('document.querySelector(".accept-operation").click()')}
  try{
    if(process.argv.includes('--delete')||process.env.CIKHARMES_DELETE_ONLY)return await deleting({js,until,send,first:folder,delay,win})
    const basic=await send('info komputer cek yang aktif di pc ku atau yang sedang di buka itu projek apa??')
    assert.match(basic,/Proyek yang sedang dibuka|Tidak ada editor/)
    assert.equal(calls.length+asked.length,0,'no model was used')
    await js('window.hermes.saveSettings({provider:"auto",cikMode:"pro",apiKeys:{groq:"uji"},workspaceAccess:true})')
    turns.push({err:'x',events:[{type:'turn.started'},{type:'turn.failed',error:{message:'You’ve hit your usage limit. Try again later.'}}]})
    const first=await send('ceritakan tentang kucing dalam satu kalimat',accept)
    console.log('first:',first.slice(0,300),'|',await provider())
    if(!real)assert.match(first,/jawaban dari laptop/)
    assert.equal(calls.length,1);assert.equal(asked[0],'groq')
    assert.equal(await js('window.hermes.bootstrap().then(b=>b.settings.autoFallback)'),true)
    groq=200
    const second=await send('ceritakan tentang burung dalam satu kalimat')
    console.log('second:',second.slice(0,200),'|',await provider())
    assert.match(second,/jawaban dari Groq/)
    assert.equal(calls.length,1,'the used-up account is not tried again')
    groq=429
    const third=await send('ceritakan tentang ikan dalam satu kalimat')
    console.log('third:',third.slice(0,300))
    if(!real)assert.match(third,/jawaban dari laptop/)
    win.webContents.reload();await delay(1500);await until(()=>js('!!document.querySelector(".options-trigger")'),'reloaded')
    // The model menu: one provider opens into its own models, and the Cik group stays apart.
    const option=key=>'document.querySelector("[data-key=\\"'+key+'\\"]")',label=()=>js('document.querySelector(".options-trigger").innerText')
    await js('document.querySelector(".options-trigger").click()');await until(()=>js('!!'+option('open/groq')),'model menu')
    const menu=await js('document.querySelector(".choice-scroll").innerText')
    for(const name of ['Cik · modelmu','cik-flash-v1','cik-pro-v1','cik-base-v1','Pilih dari penyedia','Groq','Belum tersambung'])assert.ok(menu.toLowerCase().includes(name.toLowerCase()),name)
    await shot('menu')
    await js(option('open/groq')+'.click()');await until(()=>js('!!'+option('provider/groq/openai/gpt-oss-20b')),'Groq models')
    assert.equal(await js('!!'+option('provider/groq/whisper-large-v3')),false,'models that cannot chat are left out');await shot('groq')
    await js(option('provider/groq/openai/gpt-oss-20b')+'.click()');await until(async()=>await label()==='openai/gpt-oss-20b','chosen Groq model')
    groq=200
    assert.match(await send('ceritakan tentang kuda dalam satu kalimat'),/jawaban dari Groq/);assert.equal(used.at(-1),'openai/gpt-oss-20b')
    const before=asked.length
    await js('document.querySelector(".options-trigger").click()');await until(()=>js('!!'+option('auto/base')),'menu again')
    await js(option('auto/base')+'.click()');await until(async()=>await label()==='cik-base-v1','Cik base')
    const own=await send('ceritakan tentang rusa dalam satu kalimat')
    if(!real)assert.match(own,/jawaban dari laptop/)
    assert.ok(asked.slice(before).every(name=>name==='lokal'),'cik-base stays on the laptop')
    assert.ok((await js('document.body.innerText')).includes('cik-base-v1 · Model lokal'),'the answer names the laptop model')
    console.log('PASS: a Groq model chosen from its own list answers, cik-base-v1 only uses the laptop')
    await js('document.querySelector(".sb-account").click()')
    const settings='[...document.querySelectorAll("[role=menuitem]")].find(el=>el.innerText.trim().startsWith("Pengaturan"))'
    await until(()=>js('!!'+settings),'account menu')
    await js(settings+'.click()')
    await until(()=>js('!!document.querySelector(".settings-tabs")'),'settings tabs')
    await js('[...document.querySelectorAll(".settings-tabs button")].find(el=>el.innerText.trim()==="Akun & model").click()')
    await until(()=>js('!!document.querySelector(".usage-card")'),'token usage')
    const text=await js('document.querySelector(".settings-page").innerText')
    assert.match(text,/Pindah model otomatis/);assert.match(text,/Otak lokal/);assert.match(text,/Obrolan: [\d.]+ token, tanpa batas harian/)
    await js('[...document.querySelectorAll("b")].find(b=>b.innerText==="Pindah model otomatis").scrollIntoView({block:"center"})');await shot('akun')
    await js('document.querySelector(".usage-card").scrollIntoView({block:"center"})');await shot('pemakaian')
    console.log('PASS: basics without a model, ChatGPT then Groq then the laptop model, one question only, settings shown')
  }finally{server.closeAllConnections();server.close()}
}
module.exports={prepare,run}
