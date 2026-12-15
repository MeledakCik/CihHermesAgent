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
const asked=[]
let groq=413,base
const answer=(response,text)=>{response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta:{content:text},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')}
const server=http.createServer((request,response)=>{
  let body=''
  request.on('data',part=>{body+=part}).on('end',()=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'}]}))
    asked.push(request.url.split('/')[1])
    if(request.url.startsWith('/lokal'))return answer(response,'Ini jawaban dari laptop.')
    if(groq===200)return answer(response,'Ini jawaban dari Groq.')
    response.writeHead(groq);response.end(JSON.stringify({error:{message:'Request too large for model on tokens per minute (TPM): Limit 8000, Requested 9952'}}))
  })
})
function prepare(){
  const local=require('../electron/local-brain.cjs'),make=local.createLocalBrain
  local.createLocalBrain=options=>real?make({...options,root:real}):{state:()=>({state:'ready',progress:1,size:1310835840,name:'Qwen3.5 2B',error:''}),ready:()=>true,stop(){},
    use:task=>task({base:base+'/lokal',key:'x',model:'cik-lokal'})}
}
async function run({win,js,until,send,delay}){
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  base='http://127.0.0.1:'+server.address().port
  require('../electron/model-sources.cjs').sources.groq.base=base+'/groq'
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  const provider=()=>js('document.querySelector(".progress-provider p")?.innerText||""')
  const accept=async()=>{await until(()=>js('!!document.querySelector(".accept-operation")'),'one question before moving on');await shot('pindah');await js('document.querySelector(".accept-operation").click()')}
  try{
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
    await js('(()=>{[...document.querySelectorAll("button")].find(e=>e.innerText.trim().startsWith("Pengaturan"))?.click()})()');await delay(700)
    await js('(()=>{[...document.querySelectorAll("button,[role=tab]")].find(e=>e.innerText.trim().startsWith("Akun & model"))?.click()})()');await delay(900)
    const text=await js('document.body.innerText')
    assert.match(text,/Pindah model otomatis/);assert.match(text,/Otak lokal/);assert.match(text,/Obrolan: [\d.]+ token, tanpa batas harian/)
    await js('[...document.querySelectorAll("b")].find(b=>b.innerText==="Pindah model otomatis").scrollIntoView({block:"center"})');await shot('akun')
    await js('document.querySelector(".usage-card").scrollIntoView({block:"center"})');await shot('pemakaian')
    console.log('PASS: basics without a model, ChatGPT then Groq then the laptop model, one question only, settings shown')
  }finally{server.closeAllConnections();server.close()}
}
module.exports={prepare,run}
