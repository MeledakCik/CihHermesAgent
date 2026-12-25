// The simple view: what a new user sees, what stays visible for safety, and the way to the full view and back.
// Run: node scripts/smoke-workbench.cjs --simple-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')

module.exports=async function simple({win,js,until,send,delay,first}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(600)
    fs.writeFileSync(path.join(process.env.CIKHARMES_LOOK_DIR||os.tmpdir(),'simpel-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  const text=selector=>js('document.querySelector('+JSON.stringify(selector)+')?.innerText||""')
  const count=selector=>js('document.querySelectorAll('+JSON.stringify(selector)+').length')
  const press=(selector,label)=>js('(()=>{const b=Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).find(b=>b.innerText.trim()==='+JSON.stringify(label)+');if(!b)throw Error("missing button '+label+'");b.click()})()')
  const tab=async name=>{await press('.settings-tabs button',name);await delay(300);return text('.settings-page')}
  let menuShot=false
  const mode=async()=>{
    await js('document.querySelector(".sb-account").click()')
    await until(()=>js('!!document.querySelector(".sb-mode")'),'account menu')
    if(!menuShot){menuShot=true;await shot('menu')}
    await js('document.querySelector(".sb-mode").click()')
    await delay(300)
  }
  win.showInactive();win.setSize(1280,860);await delay(500)

  // A new profile starts in the simple view.
  assert.equal(await js('localStorage.getItem("advanced")'),null)
  assert.match(await text('.sb-hint'),/Mode lanjutan/)
  await press('.sb-hint button','Oke')
  assert.equal(await count('.sb-hint'),0)
  const nav=await text('.sb-nav')
  assert.match(nav,/Chat baru[\s\S]*Semua chat[\s\S]*Browser kerja/)
  assert.doesNotMatch(nav,/Editor|Terminal|Skills|MCP/)
  assert.equal(await count('[aria-label="Antrean"],.skill-quick,.thinking-select'),0)
  assert.doesNotMatch(await text('.topbar-actions'),/Progres/)
  assert.equal(await count('.access-select'),1,'the work mode stays in the composer')
  assert.match(await text('.launchpad'),/Cek kondisi laptop/)
  assert.doesNotMatch(await text('.launchpad'),/kesiapan proyek/)
  await shot('awal')

  await js('document.querySelector(".composer-wrap textarea").focus()')
  const draft=value=>js('(()=>{const el=document.querySelector(".composer-wrap textarea");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("input",{bubbles:true}))})()')
  win.webContents.focus();await draft('/')
  if(await until(()=>js('document.activeElement.matches(".composer-wrap textarea")'),'composer focus').catch(()=>false)&&await count('.tool-suggest')){
    await until(()=>js('document.querySelectorAll(".tool-options button").length>3'),'examples')
    assert.doesNotMatch(await text('.tool-options'),/Latihan|PowerShell|Build|MCP/i)
    console.log('PASS: the / list has no training or build commands')
  }else console.log('SKIP: the / list needs a focused window')
  await draft('')

  const reply=await send('cek komputer')
  assert.match(reply,/RAM/)
  await shot('chat')

  // A risky step still stops at its permission card, and nothing runs until the person agrees.
  const ran=path.join(first,'sudah-jalan.txt')
  fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{test:'node -e "require(\'fs\').writeFileSync(\'sudah-jalan.txt\',\'ya\')"'}}))
  await send('uji proyek',async()=>{
    await until(()=>js('!!document.querySelector(".accept-operation")'),'permission card')
    await shot('kartu-izin')
    assert.equal(fs.existsSync(ran),false,'nothing runs before the card is accepted')
    await js('document.querySelector(".accept-operation").click()')
  })
  assert.equal(fs.existsSync(ran),true)

  // Permission and safety controls are all still there.
  await js('document.querySelector("[aria-label=\'Buka pengaturan\']").click()')
  await until(()=>js('!!document.querySelector(".settings-page")'),'settings')
  assert.equal((await text('.settings-tabs')).includes('Training'),false)
  await until(async()=>/Bantu latih model/.test(await text('.settings-page')),'privacy choices')
  const account=await text('.settings-page')
  assert.match(account,/Persetujuan aksi sensitif/)
  assert.match(account,/Batas per permintaan/)
  assert.match(account,/Bantu latih model Cik Hermes[\s\S]*Kebijakan privasi/)
  assert.doesNotMatch(account,/Nous Portal|Hasil tes|HWID|Windows Sandbox/)
  await shot('pengaturan')
  const computer=await tab('Komputer')
  assert.match(computer,/Mode kerja/);assert.match(computer,/Sandbox tools Hermes/)
  await shot('komputer')
  await tab('Proyek')

  // The full view is one click away from the account menu, and so is the way back.
  await mode()
  assert.match(await text('.settings-tabs'),/Training/)
  assert.match(await text('.sb-nav'),/Editor kode[\s\S]*Terminal[\s\S]*Skills[\s\S]*Server MCP/)
  await tab('Training')
  await until(()=>js('!!document.querySelector(".training-overview")'),'training screen')
  await shot('lengkap-training')
  await mode()
  assert.doesNotMatch(await text('.settings-tabs'),/Training/)
  assert.equal(await count('.training-overview'),0,'training closes with the full view')
  await mode()
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.includes("Skills")).click()')
  await until(()=>js('!!document.querySelector(".skill-grid")'),'skills page')
  await mode()
  await until(()=>js('!!document.querySelector(".composer-wrap")'),'back in the chat')

  // A choice made in the full view is never hidden.
  await mode()
  await js('document.querySelector(".skill-quick button").click()')
  await until(()=>js('document.querySelectorAll(".skill-quick [role=option]").length>3'),'skill options')
  await js('document.querySelectorAll(".skill-quick [role=option]")[3].click()')
  await delay(500)
  await mode()
  assert.equal(await count('.skill-quick.picked'),1,'a skill that was chosen stays visible')
  assert.equal(await count('.thinking-select'),0)
  await js('document.querySelector("[aria-label=\'Panel kerja\']").click()')
  await until(()=>js('!!document.querySelector(".work-launch")'),'work panel')
  assert.equal((await text('.work-launch')).replace(/\s+/g,' ').trim(),'Halaman File')
  await shot('panel')
  console.log('PASS: simple view, safety controls, and the switch to the full view and back')
}
