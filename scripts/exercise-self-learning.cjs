// Cik Hermes learns by itself in the real app: a corrected sentence is learned while the laptop is idle, used in a new
// chat, shown on the page “Otak”, and gone after it is cancelled. The model is a stand-in and the profile is made up.
// Run: node scripts/smoke-workbench.cjs --learning-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
let idle=0
// Stand-in for the lessons in the account. Every other cloud address is offline in this test.
const cloud=new Map()
// What the app sends to /api/shared, and what enough other accounts are said to agree on.
const votes=[],asked=[]
let allowed=null
function prepare(){
  // The five minute timer runs every second here, and the laptop is idle when the test says so.
  const real=global.setInterval
  global.setInterval=(fn,ms,...rest)=>real(fn,ms===300000?1000:ms,...rest)
  const web=global.fetch
  global.fetch=async(url,init)=>{
    if(!String(url).startsWith('https://cikharmes-be.vercel.app/'))return web(url,init)
    if(init?.headers?.authorization!=='Bearer tes')throw Error('offline')
    if(String(url).endsWith('/api/me'))return Response.json({data:{userId:'a76a2506-cda6-413e-b315-8715e934ce4a',accessStatus:'active',trainingStore:'turso',trainingVersion:2}})
    if(String(url).endsWith('/api/consent')){
      return Response.json({data:{granted:false,at:0,current:'2026-12-14'}})
    }
    if(String(url).endsWith('/api/shared')){
      if(init.method==='GET')return Response.json({data:{routes:[{words:['cari','kelas'],steps:['code.map']},{words:['cari','kelas'],steps:['shell.run']}],on:allowed}})
      const said=JSON.parse(init.body)
      if('on' in said){allowed=said.on;return Response.json({data:{on:allowed}})}
      votes.push(init.body);return Response.json({data:{saved:1}})
    }
    if(!String(url).endsWith('/api/learned'))throw Error('offline')
    for(const row of JSON.parse(init.body).rows)if(!(cloud.get(row.id)?.at>=row.at))cloud.set(row.id,row)
    return Response.json({data:{rows:[...cloud.values()]}})
  }
  const {app,powerMonitor}=require('electron')
  app.whenReady().then(()=>{powerMonitor.getSystemIdleTime=()=>idle})
}
// A look-up through a model: the vote it leaves, and the hint that comes from others. The model is a local server.
async function shared({js,until,send,fresh,shot}){
  const {sources}=require('../electron/model-sources.cjs'),real=sources.groq.base
  const folder=await js('window.hermes.bootstrap().then(b=>b.settings.workspacePath)'),file=path.join(folder,'gaji-budi.md')
  fs.writeFileSync(file,'gaji Budi 9 juta\n')
  const fake=require('node:http').createServer((request,response)=>{
    let body='';request.on('data',part=>{body+=part}).on('end',()=>{
      if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'uji-model'}]}))
      const said=JSON.parse(body);asked.push(said)
      const first=said.tools&&said.messages.at(-1).role!=='tool'
      response.writeHead(200,{'content-type':'text/event-stream'})
      response.end('data: '+JSON.stringify({choices:[first?{delta:{tool_calls:[{index:0,id:'c'+asked.length,function:{name:'file_read',arguments:'{"path":"gaji-budi.md"}'}}]},finish_reason:'tool_calls'}:{delta:{content:'Isinya soal gaji.'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
    })})
  await new Promise(done=>fake.listen(0,'127.0.0.1',done))
  sources.groq.base='http://127.0.0.1:'+fake.address().port
  try{
    await js('window.hermes.saveSettings({provider:"hermes",modelProvider:"groq",modelId:"uji-model",mode:"agent",apiKeys:{groq:"uji"}})')
    const sync=()=>js('window.hermes.trainingPanel("sync")')
    await fresh();await send('baca isi file gaji-budi.md lalu ringkas');await send('makasih');await sync()
    await new Promise(done=>setTimeout(done,1500));assert.equal(votes.length,0,'nothing before the person was told');assert.equal(allowed,null)
    await fresh();await until(()=>js('/belajar dari semua pengguna/.test(document.querySelector(".training-invite")?.innerText||"")'),'the notice in a new chat');await shot('pemberitahuan')
    await js('Array.from(document.querySelectorAll(".training-invite button")).find(b=>b.innerText==="Oke").click()');await until(()=>allowed===true,'the server knows the choice')
    assert.doesNotMatch(await js('document.querySelector(".training-invite")?.innerText||""'),/semua pengguna/)
    await fresh();await send('baca isi file gaji-budi.md lalu ringkas');await send('makasih')
    await until(async()=>{if(!votes.length)await sync();return votes.length},'a vote after Oke')
    assert.deepEqual(JSON.parse(votes[0]),{votes:[{words:['baca','file','ringkas'],steps:['file.read'],good:1,bad:0}]})
    assert.doesNotMatch(votes.join(),/gaji|budi|juta/i)
    console.log('PASS: after the notice only general words and tool names are sent:',votes[0])
    await fresh();asked.length=0;await send('cari kelas Pegawai di kode')
    const system=asked[0].messages[0].content
    assert.match(system,/biasanya beres dengan code_map/);assert.doesNotMatch(system,/biasanya beres[^.]*shell/)
    await js('document.querySelector("[aria-label=\'Buka pengaturan\']").click()');await until(()=>js('document.querySelector("[aria-label=\'Belajar bersama\']")?.checked'),'the switch is on');await shot('tombol')
    await js('document.querySelector("[aria-label=\'Belajar bersama\']").click()');await until(()=>allowed===false,'switched off on the server too');console.log('PASS: the switch turns it off for the account')
    console.log('PASS: what others agree on becomes a hint, and a pattern with a terminal command is refused')
  }finally{sources.groq.base=real;fake.closeAllConnections();fake.close();fs.rmSync(file,{force:true})}
}
async function run({win,js,until,send,delay}){
  const dir=process.env.CIKHARMES_LOOK_DIR||os.tmpdir()
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(600)
    fs.writeFileSync(path.join(dir,'belajar-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  win.webContents.setBackgroundThrottling(false);win.setPosition(-5000,-5000);win.showInactive();win.setSize(1360,860)
  const view=()=>js('window.hermes.selfLearning()')
  const fresh=async()=>{await js('document.querySelector(".new-chat, .sb-new, [aria-label=\'Chat baru\']").click()');await until(()=>js('!document.querySelector(".message")'),'empty chat')}
  const said='laptopku kok panas banget'
  assert.doesNotMatch(await send(said),/Kondisi laptop/)
  await send('bukan, maksudku cek kondisi laptop')
  await delay(2500);assert.equal((await view()).rows.length,0,'nothing is learned while the person is busy')
  idle=200
  const learned=await until(async()=>{const data=await view();return data.rows.length&&data},'a lesson after idle time')
  idle=0
  assert.deepEqual([learned.rows[0].said,learned.rows[0].means],[said,'cek kondisi laptop'])
  console.log('PASS: learned while idle:',learned.rows[0].said,'→',learned.rows[0].means)
  await fresh()
  assert.match(await send(said+' nih'),/Kondisi laptop/)
  await shot('chat');console.log('PASS: the lesson is used in a new chat')
  assert.match(await send('kalau aku bilang sumpek banget disknya maksudnya cek kondisi laptop'),/mulai sekarang/i)
  assert.match(await send('kalau aku bilang beresin semuanya maksudnya hapus file laporan.docx'),/belum bisa kupelajari/)
  assert.match(await send('apa yang kamu pelajari?'),/sumpek banget[\s\S]*panas banget/)
  await js('document.querySelector(".sb-account").click()');await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu')
  await js('Array.from(document.querySelectorAll(".sb-menu button")).find(b=>b.innerText.includes("Otak Cik Hermes")).click()')
  await until(()=>js('document.querySelectorAll(".brain-study li").length===2'),'two lessons on the page')
  assert.equal(cloud.size,0,'nothing is sent without an account');assert.match(await js('document.querySelector(".brain-study").innerText'),/Masuk ke akun/)
  const key='kalimat/gerah banget kamarku',id=require('node:crypto').createHash('sha256').update(key).digest('hex')
  cloud.set(id,{id,at:Date.now(),kind:'kalimat',said:'gerah banget kamarku',means:'cek kondisi laptop',taught:false})
  await js('window.hermes.trainingAuth("a76a2506-cda6-413e-b315-8715e934ce4a","tes")')
  await until(()=>js('document.querySelectorAll(".brain-study li").length===3&&/Tersimpan di akunmu/.test(document.querySelector(".brain-study").innerText)'),'the lesson from another laptop, and the saved line')
  assert.equal([...cloud.values()].filter(row=>row.said).length,3);console.log('PASS: lessons are saved in the account and one from another laptop arrives')
  await delay(3000);await shot('otak')
  await js('Array.from(document.querySelectorAll(".brain-lesson")).find(b=>b.innerText.includes("panas")).click()')
  await until(()=>js('/Dipelajari sendiri/.test(document.querySelector(".brain-detail")?.innerText||"")'),'the lesson is a part of the brain');await delay(2200);await shot('pelajaran')
  await js('document.querySelector(".brain-undo").click()')
  await until(()=>js('document.querySelector(".brain-study details small")?.innerText==="1"'),'cancelled lesson is listed')
  await until(()=>[...cloud.values()].filter(row=>row.gone).length===1&&!JSON.stringify([...cloud.values()]).includes('panas'),'the account copy is gone too');console.log('PASS: cancelling also removes the account copy');await shot('dibatalkan')
  const width=await js('(()=>{const s=document.querySelector(".brain-side");return s.scrollWidth<=s.clientWidth})()');assert.equal(width,true,'the side list fits')
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.trim()==="Chat").click()')
  await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'back to chat')
  await fresh();assert.doesNotMatch(await send(said),/Kondisi laptop/)
  console.log('PASS: a cancelled lesson is no longer used')
  await shared({js,until,send,fresh,shot})
}
module.exports={prepare,run}
