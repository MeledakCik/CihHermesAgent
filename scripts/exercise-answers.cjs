// A spent quota is reported once and remembered, the answer appears while it is written, and a dropped
// connection keeps the text. The model is a small local server, so nothing leaves the laptop.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const os=require('node:os')
const path=require('node:path')
const {calls,turns}=require('./exercise-operator.cjs')
module.exports=async function exerciseAnswers({js,until,send,win,delay}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate()
    await delay(600)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  const date=new Date(Date.now()+4*86400000)
  const month=date.toLocaleString('en-US',{month:'short'})
  turns.push({err:'x',events:[{type:'turn.started'},{type:'turn.failed',error:{message:'You’ve hit your usage limit. Try again at '+month+' '+date.getDate()+'th, '+date.getFullYear()+' 11:54 AM.'}}]})
  await js('window.hermes.saveSettings({provider:"auto",hermesProvider:"openai-codex"})')
  const first=await send('jelaskan dns dalam satu kalimat')
  assert.match(first,/Jatah pemakaian ChatGPT[\s\S]+habis sampai[\s\S]+11[.:]54/)
  const spawned=calls.length,at=Date.now()
  const second=await send('jelaskan http dalam satu kalimat')
  const waited=Date.now()-at
  assert.equal(calls.length,spawned,'a spent quota is not tried again')
  assert.match(second,/Jatah pemakaian ChatGPT/)
  let mode='ok',finish
  const server=http.createServer((request,response)=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'uji:1b'}]}))
    request.resume()
    response.writeHead(200,{'content-type':'text/event-stream'})
    const part=(content,end=null)=>response.write('data: '+JSON.stringify({choices:[{delta:{content},finish_reason:end}]})+'\n\n')
    part('DNS mengubah nama')
    finish=()=>{if(mode==='drop')return response.destroy();part(' menjadi alamat IP.\nCIK_TO');part('OL salah','stop');response.end('data: [DONE]\n\n')}
  })
  await new Promise((done,fail)=>server.once('error',fail).listen(11434,'127.0.0.1',done))
  try{
    await js('window.hermes.saveSettings({provider:"auto",modelProvider:"local",modelId:"uji:1b",localModel:"uji:1b"})')
    const partial=()=>js('document.querySelector(".message.assistant:last-child .draft")?.innerText||""')
    const answer=await send('jelaskan dns dalam satu kalimat',async()=>{
      assert.equal(await until(partial,'text while it is written'),'DNS mengubah nama')
      finish()
    })
    assert.equal(answer.trim().startsWith('DNS mengubah nama menjadi alamat IP.'),true)
    assert.doesNotMatch(answer,/CIK_/)
    mode='drop'
    const kept=await send('jelaskan lagi soal dns',async()=>{await until(partial,'text before the drop');finish()})
    assert.match(kept,/^DNS mengubah nama[\s\S]+Jawaban berhenti di sini[\s\S]+lanjutkan/)
    assert.equal(calls.length,spawned)
    await shot('jawaban')
  }finally{server.closeAllConnections();server.close()}
  if(!process.env.CIKHARMES_PACKAGED_TEST)await toolTask()
  // Settings sits in the account menu since 0.31.
  const click=async text=>{if(text==='Pengaturan'){await js('document.querySelector(".sb-account")?.click()');await new Promise(r=>setTimeout(r,200));return js('(()=>{const el=[...document.querySelectorAll(".sb-menu button")].find(e=>e.innerText.trim().startsWith("Pengaturan"));el?.click();return !!el})()')}return clickNow(text)}
  const clickNow=text=>js('(()=>{const el=[...document.querySelectorAll("button,summary,[role=tab]")].find(e=>e.innerText.trim().startsWith('+JSON.stringify(text)+'));el?.click();return !!el})()')
  if(process.argv.includes('--preview')){
    await click('Pengaturan');await delay(500)
    await click('Mode lanjutan');await delay(400);await click('Training');await delay(900);await js('document.querySelector(".training-check")?.scrollIntoView()');await shot('training')
    await click('Uji tool bawaan');await delay(6000);await shot('training-uji')
    console.log(await js('[...document.querySelectorAll("button,summary")].map(b=>b.innerText.trim().slice(0,30)).join(" | ")'))
    console.log(await js('document.querySelector(".training-check")?.innerText||""'))
  }
  // A model behind an API key reads and edits the project with the built-in tools. The provider is a local server.
  async function toolTask(){
    const {sources}=require('../electron/model-sources.cjs')
    const folder=await js('window.hermes.bootstrap().then(b=>b.settings.workspacePath)'),file=path.join(folder,'uji-tool.md')
    fs.writeFileSync(file,'judul lama\n')
    const bodies=[]
    const fake=http.createServer((request,response)=>{
      let body=''
      request.on('data',part=>{body+=part}).on('end',()=>{
        if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'uji-model'}]}))
        bodies.push(JSON.parse(body))
        const call=[['file_read',{path:'uji-tool.md'}],['file_edit',{path:'uji-tool.md',old:'judul lama',new:'judul baru'}]][bodies.length-1]
        response.writeHead(200,{'content-type':'text/event-stream'})
        response.end('data: '+JSON.stringify({choices:[call?{delta:{tool_calls:[{index:0,id:'c'+bodies.length,function:{name:call[0],arguments:JSON.stringify(call[1])}}]},finish_reason:'tool_calls'}:{delta:{content:'Judul sudah diganti.'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
      })
    })
    await new Promise(done=>fake.listen(0,'127.0.0.1',done))
    const real=sources.groq.base
    sources.groq.base='http://127.0.0.1:'+fake.address().port
    const ran=calls.length
    try{
      await js('window.hermes.saveSettings({provider:"hermes",modelProvider:"groq",modelId:"uji-model",mode:"agent",apiKeys:{groq:"uji"}})')
      const answer=await send('ganti judul di file uji-tool.md jadi judul baru',async()=>{
        await until(()=>js('!!document.querySelector(".accept-operation")'),'approval before the file changes')
        assert.equal(fs.readFileSync(file,'utf8'),'judul lama\n')
        await shot('tool-model')
        await js('document.querySelector(".accept-operation").click()')
      })
      assert.match(answer,/Judul sudah diganti/)
      assert.equal(fs.readFileSync(file,'utf8'),'judul baru\n')
      assert.match(bodies[1].messages.at(-1).content,/judul lama/)
      await send('Kasih aku 3 ide nama kucing yang lucu')
      const direct=bodies.at(-1)
      assert.equal(direct.tools,undefined)
      assert.match(JSON.stringify(direct.messages),/nama kucing/)
      assert.ok(!JSON.stringify(direct.messages).includes('CIK_TOOL'),'a direct answer is not asked to make a tool')
      assert.equal(calls.length,ran,'no agent runtime was started')
      console.log('PASS: API model read and edited a file with built-in tools after one approval')
    }finally{sources.groq.base=real;fake.closeAllConnections();fake.close();fs.rmSync(file,{force:true})}
  }
  console.log('PASS: spent quota remembered (second answer after '+waited+' ms), live answer, dropped answer kept')
}
