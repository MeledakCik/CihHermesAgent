// Fills two made-up projects with a few chats, then checks and photographs the sidebar.
// Run: node scripts/smoke-workbench.cjs --sidebar-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {turns}=require('./exercise-operator.cjs')

const reply=text=>({events:[{type:'item.completed',item:{type:'agent_message',id:'m'+Math.random(),text}}]})
module.exports=async function sidebarLook({win,js,until,send,delay}){
  const dir=process.env.CIKHARMES_LOOK_DIR||os.tmpdir()
  const tag=process.env.CIKHARMES_LOOK_TAG||'sidebar'
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(500)
    const [x,y,w,h]=await js('(()=>{const r=document.querySelector(".sidebar").getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)})()')
    fs.writeFileSync(path.join(dir,tag+'-'+name+'.png'),(await win.webContents.capturePage({x,y,width:w,height:h})).toPNG())
  }
  // Kept off the screen, also for previews, so a test never covers a game or other work.
  win.setPosition(-5000,-5000);win.showInactive()
  win.setSize(1280,860)
  const chat=async text=>{
    if(await js('document.querySelectorAll(".message").length>0'))await js('document.querySelector(".new-chat").click()')
    await until(()=>js('!document.querySelector(".message")'),'empty chat')
    turns.push(reply('Siap, sudah saya kerjakan.'))
    await send(text)
  }
  await chat('Perbaiki urutan daftar tugas di timeline')
  await chat('Tambahkan mode gelap ke halaman pengaturan')
  await chat('Tulis pengujian untuk modul pembayaran')
  await js('document.querySelector("[aria-label=\'Tambah folder proyek\']").click()')
  await until(()=>js('document.querySelector(".breadcrumbs")?.innerText.includes("Proyek B")'),'second project')
  await chat('Buat landing page toko sepatu')
  await chat('Ringkas laporan penjualan minggu ini')
  await delay(400)
  const titles=await js('Array.from(document.querySelectorAll(".sidebar .recent-chat")).map(b=>b.innerText)')
  console.log('sidebar chats:',titles.length)
  assert.ok(titles.length>=2)
  // The sidebar never scrolls sideways.
  assert.equal(await js('(()=>{const s=document.querySelector(".sidebar");return s.scrollWidth<=s.clientWidth+1})()'),true)
  await shot('utama')
  const menu=await js('!!document.querySelector(".sb-account")')
  if(menu){
    await js('document.querySelector(".sb-account").click()')
    await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu')
    await shot('menu-akun')
    await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
    await until(()=>js('!document.querySelector(".sb-menu")'),'menu closes')
    // A chat from the other project opens it and switches the folder.
    await js('Array.from(document.querySelectorAll(".sidebar .sb-project")).find(b=>b.innerText.includes("Proyek A")).click()')
    await delay(300)
    await js('Array.from(document.querySelectorAll(".sidebar .recent-chat")).find(b=>b.innerText.includes("mode gelap")).click()')
    await until(()=>js('document.querySelector(".breadcrumbs")?.innerText.includes("Proyek A")&&document.querySelector(".message.user")?.innerText.includes("mode gelap")'),'chat from the other project')
    await shot('pindah-proyek')
    // Deleting a chat asks in the app's own dialog: Esc keeps it, Hapus removes it.
    const del=title=>js('Array.from(document.querySelectorAll(".sidebar .sb-chat")).find(r=>r.innerText.includes('+JSON.stringify(title)+')).querySelector(".sb-delete").click()')
    const count=()=>js('Array.from(document.querySelectorAll(".sidebar .recent-chat")).filter(b=>b.innerText.includes("pembayaran")).length')
    const before=await count()
    await del('pembayaran')
    await until(()=>js('!!document.querySelector(".confirm-box")'),'delete dialog')
    assert.match(await js('document.querySelector(".confirm-box").innerText'),/Hapus chat ini\?[\s\S]*pembayaran/)
    assert.equal(await js('document.activeElement?.className'),'confirm-ok danger')
    if(process.argv.includes('--preview')){
      win.setSize(1280,860);win.webContents.invalidate();await delay(500)
      fs.writeFileSync(path.join(dir,tag+'-hapus.png'),(await win.webContents.capturePage()).toPNG())
    }
    await js('document.querySelector(".confirm-box").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
    await until(()=>js('!document.querySelector(".confirm-box")'),'Esc closes the dialog')
    assert.equal(await count(),before,'Esc keeps the chat')
    await del('pembayaran')
    await until(()=>js('!!document.querySelector(".confirm-ok")'),'delete dialog again')
    await js('document.querySelector(".confirm-ok").click()')
    await until(async()=>await count()===0,'chat deleted')
    console.log('PASS: delete asks in the app dialog, Esc keeps the chat, Hapus removes it')
    win.setSize(820,760);await delay(500)
    assert.equal(await js('(()=>{const s=document.querySelector(".sidebar");return s.scrollWidth<=s.clientWidth+1})()'),true)
    await shot('sempit')
  }
  // Every chat is one click away on its own page, with search and an options menu.
  win.setSize(1280,860);await delay(300)
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.includes("Semua chat")).click()')
  await until(()=>js('!!document.querySelector(".lib")'),'library page')
  const rows=await js('Array.from(document.querySelectorAll(".lib-open b")).map(b=>b.innerText)')
  assert.ok(rows.length>=4,'all chats listed: '+rows.length)
  assert.match(await js('document.querySelector(".lib-open span").innerText'),/^Diperbarui /)
  // A long list scrolls inside the page (it once sat in the heading row and could not scroll). The window has a
  // minimum height, so the list is made taller than the window instead.
  await js('(()=>{const s=document.createElement("style");s.id="tall";s.textContent=".lib-list{min-height:2400px}";document.head.append(s)})()');await delay(200)
  assert.ok(await js('(()=>{const l=document.querySelector(".lib");l.scrollTop=9999;return l.scrollTop>0&&l.getBoundingClientRect().bottom<=innerHeight+1})()'),'library scrolls')
  await js('document.getElementById("tall").remove();document.querySelector(".lib").scrollTop=0')
  const typeIn=text=>js('(()=>{const i=document.querySelector(".lib-search input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,'+JSON.stringify(text)+');i.dispatchEvent(new Event("input",{bubbles:true}));return true})()')
  await typeIn('sepatu')
  await until(()=>js('document.querySelectorAll(".lib-open").length===1'),'search narrows the list')
  assert.match(await js('document.querySelector(".lib-open b").innerText'),/sepatu/i)
  if(process.argv.includes('--preview')){
    await typeIn('');await delay(200)
    win.webContents.invalidate();await delay(500)
    fs.writeFileSync(path.join(dir,tag+'-semua-chat.png'),(await win.webContents.capturePage()).toPNG())
    await typeIn('sepatu');await delay(200)
  }
  await js('document.querySelector(".lib-more").click()')
  await until(()=>js('!!document.querySelector(".lib-menu")'),'options menu')
  assert.match(await js('document.querySelector(".lib-menu").innerText'),/Buka[\s\S]*Hapus/)
  await js('document.querySelector(".lib-menu button").click()')
  await until(()=>js('!document.querySelector(".lib")&&!!document.querySelector(".message")'),'Buka opens the chat')
  console.log('PASS: every chat on its own page, search and menu work')
  console.log('PASS: sidebar look')
}
