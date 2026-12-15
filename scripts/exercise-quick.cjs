// The mini bar hands a question to the main window, which answers it as a fresh chat and sends the answer back.
// Only read-only Windows actions run here: the volume level is read, never changed.
const assert=require('node:assert/strict')
module.exports=async function exerciseQuick({BrowserWindow,js,until,send}){
  const volume=await send('volume sekarang berapa')
  assert.match(volume,/^Volume sekarang \d{1,3}%/)
  assert.equal(await js('document.querySelector(".message.assistant:last-child .message-meta span")?.innerText'),'Aksi cepat')
  const mini=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Cik Hermes · Tanya cepat'),'mini bar window')
  const bar=source=>mini.webContents.executeJavaScript(source)
  await until(()=>bar('document.readyState==="complete"&&Boolean(document.getElementById("input"))'),'mini bar page')
  await bar('(()=>{const i=document.getElementById("input");i.value="antrean";i.dispatchEvent(new Event("input"));document.getElementById("form").requestSubmit()})()')
  await until(()=>bar('document.querySelector("main").dataset.state==="answer"'),'answer in the mini bar')
  assert.equal(await bar('document.getElementById("text").textContent'),'Belum ada tugas latar belakang.')
  const rows=await js('[...document.querySelectorAll(".message")].map(m=>m.innerText)')
  assert.equal(rows.length,2,'the mini bar question starts its own chat')
  assert.match(rows[0],/antrean/)
  const saved=await js('window.hermes.listConversations()')
  assert.ok(saved.length>=2,'the earlier chat is kept')
  await bar('(()=>{const i=document.getElementById("input");i.value="volume sekarang berapa";i.dispatchEvent(new Event("input"));document.getElementById("form").requestSubmit()})()')
  await until(async()=>/^Volume sekarang \d{1,3}%/.test(await bar('document.getElementById("text").textContent')),'local action in the mini bar')
  assert.equal((await js('[...document.querySelectorAll(".message")].length')),2,'local actions from the mini bar do not touch the chat')
  console.log('PASS: mini bar answers through a fresh chat, keeps the old one, and runs a local action without the model')
}
