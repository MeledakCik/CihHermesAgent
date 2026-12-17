// A chat keeps running when you open a new chat or the settings, and shows its result when you come back.
// Run: node scripts/smoke-workbench.cjs --background-only
const assert=require('node:assert/strict')
const {turns}=require('./exercise-operator.cjs')

const reply=(text,wait=0)=>({wait,events:[{type:'item.completed',item:{type:'agent_message',id:'m'+Math.random(),text}}]})
module.exports=async function background({win,js,until,send,submit,delay}){
  const shot=async name=>{if(!process.argv.includes('--preview'))return;win.show();win.setSize(1280,860);win.webContents.invalidate();await delay(500);require('node:fs').writeFileSync(require('node:path').join(process.env.CIKHARMES_LOOK_DIR||require('node:os').tmpdir(),'latar-'+name+'.png'),(await win.webContents.capturePage()).toPNG())}
  const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
  const openChat=text=>js('Array.from(document.querySelectorAll(".sidebar .recent-chat")).find(b=>b.innerText.includes('+JSON.stringify(text)+')).click()')
  const running=()=>js('document.querySelectorAll(".sidebar .sb-spin").length')

  // 1. Start a slow task, open a new chat and run a second task next to it.
  turns.push(reply('Daftar tugas sudah diurutkan di latar.',5000))
  await submit('Perbaiki urutan daftar tugas di timeline')
  await until(()=>js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),'first task running')
  await click('.new-chat')
  await until(()=>js('!document.querySelector(".message")'),'new chat while the first one runs')
  assert.ok(await running()>=1,'the sidebar shows the first chat still running')
  await shot('chat-baru')
  turns.push(reply('Ini jawaban tugas kedua.'))
  assert.match(await send('Tulis pengujian untuk modul pembayaran'),/tugas kedua/)
  // 2. Open the settings while the first task is still going.
  await click('[aria-label="Buka pengaturan"]')
  await until(()=>js('!document.querySelector(".chat-column")'),'settings page')
  await until(async()=>await running()===0,'first task finished in the background')
  // 3. Come back: the first chat has its answer and was not stopped.
  await openChat('timeline')
  await until(()=>js('document.querySelector(".message.assistant:last-child")?.innerText.includes("diurutkan di latar")'),'background answer')
  assert.equal(await js('!!document.querySelector(".message.assistant:last-child .error-box")'),false)
  assert.doesNotMatch(await js('document.querySelector(".message.assistant:last-child").innerText'),/dihentikan|terputus/i)
  const saved=await js('window.hermes.listConversations().then(rows=>window.hermes.loadConversation(rows.find(r=>r.title.includes("timeline")).id)).then(c=>c.messages.at(-1).text)')
  assert.match(saved,/diurutkan di latar/)
  console.log('PASS: a task keeps running behind a new chat and the settings, and its answer is saved')

  // 4. Return to a chat while it is still running: the live run comes back with its Stop button.
  turns.push(reply('Laporan selesai diringkas.',4000))
  await click('.new-chat')
  await until(()=>js('!document.querySelector(".message")'),'fresh chat')
  await submit('Ringkas laporan penjualan minggu ini')
  await until(()=>js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),'third task running')
  await openChat('pembayaran')
  await until(()=>js('document.querySelector(".message.user")?.innerText.includes("pembayaran")'),'other chat open')
  assert.equal(await js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),false,'the open chat is not busy')
  await openChat('laporan')
  await until(()=>js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),'running chat comes back live')
  await until(()=>js('document.querySelector(".message.assistant:last-child")?.innerText.includes("Laporan selesai")'),'live answer arrives')
  await until(()=>js('!document.querySelector("[aria-label=\'Hentikan agent\']")'),'run ends')
  console.log('PASS: going back to a running chat shows it live and it finishes there')

  // 5. A follow-up brief typed while a task runs waits, then goes out by itself in the same chat.
  const type=text=>js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,'+JSON.stringify('x')+'.replace("x",'+JSON.stringify(text)+'));el.dispatchEvent(new Event("input",{bubbles:true}))})()')
  turns.push(reply('Halaman produk sudah dibuat.',3000),reply('Tombol beli sudah ditambahkan.'))
  await submit('Buat halaman produk sepatu')
  await until(()=>js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),'task for follow-up')
  await type('tambahkan tombol beli juga')
  await until(()=>js('!!document.querySelector("[aria-label=\'Kirim brief lanjutan\']")'),'follow-up button')
  await click('[aria-label="Kirim brief lanjutan"]')
  await until(()=>js('document.querySelector(".message.queued")?.innerText.includes("tombol beli")'),'queued brief shown')
  assert.equal(await js('document.querySelector(".composer-wrap textarea").value'),'')
  await shot('brief-lanjutan')
  await until(()=>js('document.querySelector(".message.assistant:last-child")?.innerText.includes("Tombol beli sudah")'),'follow-up answered after the first task')
  assert.equal(await js('document.querySelectorAll(".message.queued").length'),0)
  const order=await js('Array.from(document.querySelectorAll(".message")).map(m=>m.innerText.split("\\n").find(l=>/sepatu|tombol beli|sudah/.test(l))||"")')
  assert.ok(order.findIndex(t=>/Halaman produk sudah/.test(t))<order.findIndex(t=>/^tambahkan tombol beli/.test(t)),'the brief goes out after the first answer')
  // 6. Stop keeps waiting briefs: they go back into the composer.
  turns.push(reply('tidak dipakai',8000))
  await submit('Cek semua gambar produk')
  await until(()=>js('!!document.querySelector("[aria-label=\'Hentikan agent\']")'),'task to stop')
  await type('lalu kompres gambarnya')
  await click('[aria-label="Kirim brief lanjutan"]')
  await until(()=>js('!!document.querySelector(".message.queued")'),'brief queued before stop')
  await click('[aria-label="Hentikan agent"]')
  await until(()=>js('document.querySelector(".composer-wrap textarea").value.includes("kompres gambarnya")'),'brief back in the composer after stop')
  assert.equal(await js('document.querySelectorAll(".message.queued").length'),0)
  console.log('PASS: follow-up briefs wait for the running task, go out by themselves, and return to the composer on Stop')
  await delay(200)
}
