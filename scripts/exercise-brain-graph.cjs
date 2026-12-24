// Opens the graph page in the real app with a made-up profile and checks that it shows, finds and explains its parts.
// Run: node scripts/smoke-workbench.cjs --brain-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
module.exports=async function brainGraph({win,js,until,delay,first}){
  const dir=process.env.CIKHARMES_LOOK_DIR||os.tmpdir(),tag=process.env.CIKHARMES_LOOK_TAG||'brain'
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(500)
    fs.writeFileSync(path.join(dir,tag+'-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  win.webContents.setBackgroundThrottling(false)
  win.setPosition(-5000,-5000);win.showInactive();win.setSize(1360,860)
  fs.mkdirSync(path.join(first,'src'),{recursive:true})
  fs.writeFileSync(path.join(first,'src/hitung.js'),'export function tambah(a,b){return a+b}')
  fs.writeFileSync(path.join(first,'src/utama.js'),"import {tambah} from './hitung.js'\nconsole.log(tambah(1,2))")
  const text=()=>js('document.querySelector(".brain-side").innerText')
  const type=value=>js('(()=>{const i=document.querySelector(".brain .lib-search input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(i,'+JSON.stringify(value)+');i.dispatchEvent(new Event("input",{bubbles:true}))})()')
  const pick=name=>js('Array.from(document.querySelectorAll(".brain-list button")).find(b=>b.innerText.trim()==='+JSON.stringify(name)+').click()')
  const memory=()=>win.webContents.getOSProcessId&&require('electron').app.getAppMetrics().find(m=>m.pid===win.webContents.getOSProcessId())?.memory.workingSetSize
  const before=memory()
  await js('document.querySelector(".sb-account").click()')
  await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu')
  await js('Array.from(document.querySelectorAll(".sb-menu button")).find(b=>b.innerText.includes("Otak Cik Hermes")).click()')
  await until(()=>js('document.querySelectorAll(".brain-groups details").length===7'),'seven groups')
  const count=await js('document.querySelector(".brain-count").innerText');console.log('graph:',count,'| renderer MB before/after:',Math.round(before/1024),Math.round(memory()/1024))
  assert.ok(parseInt(count)>250,count)
  // Something is really drawn, and an idle page does not keep drawing.
  assert.ok(await js('(()=>{const c=document.querySelector(".brain canvas"),d=c.getContext("2d").getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=40)if(d[i])n++;return n>500})()'),'canvas has a drawing')
  await js('(()=>{const p=CanvasRenderingContext2D.prototype,old=p.clearRect;window.__draws=0;p.clearRect=function(...a){window.__draws++;return old.apply(this,a)}})()')
  await delay(1500);assert.equal(await js('window.__draws'),0,'idle page does not redraw')
  await shot('semua')
  await type('auditText');await until(async()=>/Hasil/.test(await text()),'search by function name')
  await pick('security');await until(async()=>/Dipakai oleh/.test(await text()),'file detail')
  assert.match(await js('document.querySelector(".brain-detail").textContent'),/auditText[\s\S]*dipanggil/)
  await shot('fungsi')
  await type('peta kode');await until(async()=>/Hasil/.test(await text()),'search a tool')
  await js('document.querySelector(".brain-list button").click()')
  await until(async()=>/Contoh di chat/.test(await text()),'tool detail');await shot('tool')
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await type('')
  await until(()=>js('!!document.querySelector(".brain-groups")'),'Esc goes back')
  // Moving over the drawing names its parts, and a click selects one.
  await js('(()=>{document.querySelector("[aria-label=\'Tampilkan semua\']").click()})()')
  const at=await js(`(async()=>{
    const el=document.querySelector(".brain canvas"),r=el.getBoundingClientRect()
    for(let y=r.y+30;y<r.bottom;y+=20)for(let x=r.x+r.width*.3;x<r.x+r.width*.7;x+=20){
      el.dispatchEvent(new PointerEvent("pointermove",{bubbles:true,clientX:x,clientY:y}));await new Promise(done=>setTimeout(done))
      if(document.querySelector(".brain-tip b")?.innerText==="Cik Hermes")return {x:Math.round(x),y:Math.round(y)}
    }
  })()`)
  assert.ok(at,'the core is found by hovering')
  for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,...at,button:'left',clickCount:1})
  await until(()=>js('document.querySelector(".brain-detail h2")?.innerText.trim()==="Cik Hermes"'),'click on the drawing')
  await js('document.documentElement.dataset.theme="light"');await delay(300);await shot('terang')
  await js('document.documentElement.dataset.theme="dark"')
  await js('Array.from(document.querySelectorAll(".brain [role=tab]")).at(-1).click()')
  await until(()=>js('Array.from(document.querySelectorAll(".brain-list button")).some(b=>b.textContent.includes("hitung.js"))'),'project graph')
  await shot('proyek')
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true)
  // Leaving the page frees the drawing.
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.trim()==="Chat").click()')
  await until(()=>js('!document.querySelector(".brain")&&!!document.querySelector(".composer-wrap textarea")'),'back to chat')
  console.log('PASS: base brain graph')
}
