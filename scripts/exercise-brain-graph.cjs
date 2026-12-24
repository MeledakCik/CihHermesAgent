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
  const both=()=>{const rows=require('electron').app.getAppMetrics(),mb=m=>Math.round((m?.memory.privateBytes||m?.memory.workingSetSize||0)/1024);return 'page '+mb(rows.find(m=>m.pid===win.webContents.getOSProcessId()))+' GPU '+mb(rows.find(m=>m.type==='GPU'))}
  const before=memory();console.log('MB in chat:',both())
  await js('document.querySelector(".sb-account").click()')
  await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu')
  await js('Array.from(document.querySelectorAll(".sb-menu button")).find(b=>b.innerText.includes("Otak Cik Hermes")).click()')
  await until(()=>js('document.querySelectorAll(".brain-groups details").length===7'),'seven groups')
  const view=name=>js('document.querySelector(".brain-views [aria-label=\''+name+'\']").click()')
  const count=await js('document.querySelector(".brain-count").innerText');console.log('graph:',count,'| renderer MB before/after:',Math.round(before/1024),Math.round(memory()/1024))
  assert.ok(parseInt(count)>250,count)
  // Every 3D world draws a real picture. The mean light of a few rows of the window tells.
  await js('document.hasFocus=()=>true;window.dispatchEvent(new Event("focus"))')
  for(const name of ['Lubang hitam','Lubang putih','Singularitas','Pusaran','Kepulauan','Beringin','Alur pesan']){
    await view(name)
    await until(()=>js('document.querySelector(".brain-views .on")?.innerText.trim()==='+JSON.stringify(name)+'&&document.querySelectorAll(".brain-space canvas").length===2'),name)
    await delay(2700);win.webContents.invalidate();await delay(200)
    const picture=(await win.webContents.capturePage()).crop({x:400,y:200,width:500,height:450}).toBitmap()
    let bright=0;for(let i=0;i<picture.length;i+=4)if(Math.max(picture[i],picture[i+1],picture[i+2])>70)bright++
    assert.ok(bright>1500,name+' shows light: '+bright)
    assert.equal(await js('!!document.querySelector(".brain-note")'),false,name+' runs without a warning')
    await shot(name.toLowerCase().replace(' ','-'))
  }
  await until(()=>js('/^\\d+\\. /.test(document.querySelector(".brain-step b")?.innerText||"")'),'the stage of the message is named')
  console.log('3D worlds, renderer and GPU MB:',Math.round(memory()/1024),Math.round((require('electron').app.getAppMetrics().find(m=>m.type==='GPU')?.memory.workingSetSize||0)/1024))
  // Paused, or behind another window such as a game, nothing is drawn.
  const drawn=async()=>{await js('(()=>{const p=WebGL2RenderingContext.prototype;window.__old??=p.clear;window.__draws=0;p.clear=function(...a){window.__draws++;return window.__old.apply(this,a)}})()');await delay(1200);return js('window.__draws')}
  // Behind bent light a part is still found where it is seen, and its clock is told.
  await view('Lubang hitam');await delay(3200)
  const spot=await js(`(async()=>{
    const el=document.querySelector(".brain-space"),r=el.getBoundingClientRect(),seen=new Set()
    for(let y=r.y+90;y<r.bottom-90;y+=16)for(let x=r.x+40;x<r.right-40;x+=16){
      el.dispatchEvent(new PointerEvent("pointermove",{bubbles:true,clientX:x,clientY:y}));await new Promise(done=>setTimeout(done))
      const tip=document.querySelector(".brain-tip");if(tip)seen.add(tip.querySelector("b").innerText)
      if(seen.size>25&&/Jam di orbit/.test(tip?.innerText||""))return {x:Math.round(x),y:Math.round(y),name:tip.querySelector("b").innerText}
    }
    return {count:seen.size}
  })()`)
  assert.ok(spot.name,'parts around the hole can be pointed at: '+JSON.stringify(spot));await shot('hitam-tunjuk')
  for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,x:spot.x,y:spot.y,button:'left',clickCount:1})
  await until(()=>js('document.querySelector(".brain-detail h2")?.innerText.trim()==='+JSON.stringify(spot.name)),'click on '+spot.name);await delay(1500);await shot('hitam-pilih')
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await js('document.querySelector(".brain-space").dispatchEvent(new PointerEvent("pointerout",{bubbles:true}))');await delay(2600)
  const rate=await drawn();assert.ok(rate>5&&rate<48,'moves at a modest rate: '+rate)
  await js('document.hasFocus=()=>false;window.dispatchEvent(new Event("blur"))');await delay(150);assert.equal(await drawn(),0,'still behind another window')
  await js('document.hasFocus=()=>true;window.dispatchEvent(new Event("focus"))');await delay(150);assert.ok(await drawn()>5,'moves again in front')
  await js('document.querySelector("[aria-label=\'Jeda gerak\']").click()');await delay(300);assert.equal(await drawn(),0,'paused page does not redraw')
  await js('document.querySelector("[aria-label=\'Putar gerak\']").click()')
  await type('auditText');await until(async()=>/Hasil/.test(await text()),'search lights the 3D picture');await delay(400);await shot('cari')
  await pick('security');await delay(2400);await shot('dekat')
  await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');await type('')
  await js('document.querySelector("[aria-label=\'Layar lebar\']").click()');await delay(1600)
  assert.equal(await js('(()=>{const r=document.querySelector(".brain-space").getBoundingClientRect();return r.width===innerWidth&&r.height===innerHeight})()'),true,'wide view fills the window')
  await shot('lebar');await js('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
  await until(()=>js('!document.querySelector(".brain.wide")'),'Esc leaves the wide view')
  await view('Peta ringan');await until(()=>js('!!document.querySelector(".brain-stage>canvas")&&!document.querySelector(".brain-space")'),'flat map')
  // The flat map is really drawn, and does not keep drawing.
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
  assert.equal(await js('!!document.querySelector(".brain-views [aria-label=\'Alur pesan\']")'),false,'a project has no message flow')
  await view('Beringin');await delay(3000);await shot('proyek-3d')
  await js('Array.from(document.querySelectorAll(".brain [role=tab]"))[0].click()');await until(()=>js('document.querySelectorAll(".brain-groups details").length===7'),'the whole graph again')
  await view('Lubang hitam');await delay(3000);console.log('MB with 3D open:',both())
  await js('Object.defineProperty(document,"hidden",{value:true,configurable:true});document.dispatchEvent(new Event("visibilitychange"))');await delay(200)
  assert.equal(await drawn(),0,'a hidden window does not draw')
  await js('delete document.hidden;document.dispatchEvent(new Event("visibilitychange"))');await delay(200);assert.ok(await drawn()>5,'draws again when shown')
  assert.equal(await js('document.documentElement.scrollWidth<=innerWidth'),true)
  // Leaving the page frees the drawing.
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.trim()==="Chat").click()')
  await until(()=>js('!document.querySelector(".brain")&&!!document.querySelector(".composer-wrap textarea")'),'back to chat')
  assert.equal(await drawn(),0,'a closed page does not draw')
  await delay(18000);console.log('MB 18 s after closing the page:',both())
  // Everything was let go, and the page still opens again.
  await js('document.querySelector(".sb-account").click()');await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu again')
  await js('Array.from(document.querySelectorAll(".sb-menu button")).find(b=>b.innerText.includes("Otak Cik Hermes")).click()')
  await until(()=>js('document.querySelectorAll(".brain-space canvas").length===2'),'3D page again');await delay(1500);assert.ok(await drawn()>5,'draws after everything was let go')
  console.log('PASS: base brain graph')
}
