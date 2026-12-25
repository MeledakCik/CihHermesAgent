// Scheduled tasks through the real app: made in chat and in Settings, run in the background through the normal chat
// path with a stand-in model, saved as a chat, silent when there is nothing new, and removed again.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const asked=[]
let reply='**Berita teknologi hari ini**\n\n1. Contoh berita pertama.'
function prepare(){
  const real=globalThis.fetch
  globalThis.fetch=async(input,init={})=>{
    const url=String(input?.url||input)
    if(url.startsWith('https://api.groq.com/')){
      if(url.endsWith('/models'))return Response.json({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'}]})
      asked.push(String(init.body||''))
      return new Response('data: '+JSON.stringify({choices:[{delta:{content:reply},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n')
    }
    return real(input,init)
  }
}
async function run({win,js,until,send,delay}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  // Settings sits in the account menu since 0.31.
  const click=async text=>{if(text==='Pengaturan'){await js('document.querySelector(".sb-account")?.click()');await new Promise(r=>setTimeout(r,200));return js('(()=>{const el=[...document.querySelectorAll(".sb-menu button")].find(e=>e.innerText.trim().startsWith("Pengaturan"));el?.click();return !!el})()')}return clickNow(text)}
  const clickNow=text=>js('(()=>{const el=[...document.querySelectorAll("button,[role=tab],summary")].find(e=>e.innerText.trim().startsWith('+JSON.stringify(text)+'));el?.click();return !!el})()')
  const view=()=>js('window.hermes.scheduledJobs()')
  await js('window.hermes.saveSettings({provider:"hermes",modelProvider:"groq",modelId:"openai/gpt-oss-20b",apiKeys:{groq:"uji"}})')

  // In chat: made, listed, run now.
  assert.match(await send('jadwalkan tiap hari jam 7 pagi: rangkum berita teknologi hari ini'),/aktif tiap hari jam 07\.00/)
  assert.equal(asked.length,0,'making a schedule needs no model')
  assert.match(await send('daftar tugas terjadwal'),/Rangkum berita teknologi/)
  assert.match(await send('jalankan tugas terjadwal 1'),/Menjalankan/)
  const first=await until(async()=>{const v=await view();const r=v.runs[v.jobs[0].id]?.[0];return r&&!['running'].includes(r.status)&&r},'first run')
  assert.equal(first.status,'ok',JSON.stringify(first))
  assert.match(first.text,/Contoh berita pertama/)
  assert.ok(asked.some(body=>body.includes('[Tugas terjadwal Cik Hermes')),'the run is framed as a scheduled task')
  assert.ok(asked.every(body=>!body.includes('daftar tugas terjadwal')),'a run carries no chat history')
  const chats=await js('window.hermes.listConversations()')
  assert.ok(chats.some(c=>c.title.startsWith('Terjadwal · ')),'the answer is saved as a chat')

  // In Settings: the list, a template, the preview, and the form.
  await click('Pengaturan');await delay(500);assert.ok(await click('Tugas terjadwal'));await delay(600)
  await until(()=>js('document.body.innerText.includes("Rangkum berita teknologi")'),'job in settings')
  assert.ok(await click('Pantau harga'))
  await until(()=>js('document.querySelector(".scheduled-preview.ok")?.innerText.includes("tiap 3 jam")'),'schedule preview')
  await shot('terjadwal-form')
  // The form's own button: a chat in the sidebar can also be named "Jadwalkan ...".
  assert.ok(await js('(()=>{const b=document.querySelector(".scheduled-actions button[type=submit]");b?.click();return !!b})()'))
  await until(async()=>(await view()).jobs.length===2,'second job')
  await shot('terjadwal')

  // Nothing new: silent, and no chat saved.
  reply='[DIAM]'
  const price=(await view()).jobs.find(j=>j.name==='Pantau harga')
  const before=(await js('window.hermes.listConversations()')).length
  await js('window.hermes.scheduledJobs("run",'+JSON.stringify(price.id)+')')
  const quiet=await until(async()=>(await view()).runs[price.id]?.[0],'silent run')
  assert.equal(quiet.status,'silent')
  assert.equal((await js('window.hermes.listConversations()')).length,before)

  // Pause, resume and remove.
  await js('window.hermes.scheduledJobs("pause",'+JSON.stringify(price.id)+')')
  assert.equal((await view()).jobs.find(j=>j.id===price.id).enabled,false)
  await click('Chat');await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'chat')
  assert.match(await send('lanjutkan tugas terjadwal pantau harga'),/Aktif lagi/)
  assert.match(await send('hapus tugas terjadwal pantau harga'),/Dihapus/)
  assert.equal((await view()).jobs.length,1)
  console.log('PASS: scheduled task made in chat and settings, run in the background, saved as chat, silent when nothing new, paused, resumed and removed')
}
module.exports={prepare,run}
