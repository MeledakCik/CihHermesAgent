// Reminders and memory through the real window, mini bar and Settings. One real Windows notification is shown.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {execFile}=require('node:child_process')
const {hushed}=require('../electron/reminder-card.cjs')
// Presses a button on the notification the way assistive software does.
const press=name=>new Promise(resolve=>execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes
$c=New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty,'${name}')
for($i=0;$i -lt 20;$i++){
  foreach($w in [System.Windows.Automation.AutomationElement]::RootElement.FindAll('Children',[System.Windows.Automation.Condition]::TrueCondition)){
    if($w.Current.ClassName -ne 'Windows.UI.Core.CoreWindow'){continue}
    $b=$w.FindFirst('Descendants',$c)
    if($b){$b.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke();'ditekan';exit}
  }
  Start-Sleep -Milliseconds 400
}
'tidak ketemu'`],{windowsHide:true,timeout:30000},(error,out)=>resolve(String(out||error).trim())))
module.exports=async function exerciseAssistant({BrowserWindow,js,until,send,win,delay}){
  const source=()=>js('document.querySelector(".message.assistant:last-child .message-meta span")?.innerText')
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  assert.match(await send('ingetin aku besok jam 8 bayar listrik'),/Bayar listrik[\s\S]*besok jam 08\.00/)
  assert.equal(await source(),'Pengingat')
  assert.match(await send('ingetin aku masuk kerja tiap hari kerja jam 7 pagi'),/Senin sampai Jumat jam 07\.00/)
  assert.match(await send('panggil aku Ival'),/Ival/)
  assert.equal(await source(),'Ingatan')
  await send('ingat, aku lebih suka jawaban singkat')
  assert.match(await send('halo'),/^Halo, Ival!/)
  const mini=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Cik Hermes · Tanya cepat'),'mini bar window')
  const bar=script=>mini.webContents.executeJavaScript(script)
  await until(()=>bar('document.readyState==="complete"&&Boolean(document.getElementById("input"))'),'mini bar page')
  await bar('(()=>{const i=document.getElementById("input");i.value="timer 3 detik uji notifikasi";i.dispatchEvent(new Event("input"));document.getElementById("form").requestSubmit()})()')
  await until(async()=>/Timer 3 detik mulai/.test(await bar('document.getElementById("text").textContent')),'timer from the mini bar')
  win.hide()
  const snoozed=()=>until(async()=>(await js('window.hermes.reminders()')).some(r=>/Uji notifikasi/.test(r.title)),'snoozed from the notification')
  if(await hushed()){
    // Windows is on "do not disturb": the card in the corner must appear, without taking the keyboard.
    const card=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Pengingat Cik Hermes'&&w.isVisible()),'reminder card')
    assert.equal(card.isFocused(),false)
    await delay(500)
    if(process.argv.includes('--preview'))fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-kartu-preview.png'),(await card.webContents.capturePage()).toPNG())
    const [width,height]=card.getContentSize()
    for(const type of ['mouseDown','mouseUp'])card.webContents.sendInputEvent({type,x:Math.round(width*.25),y:height-28,button:'left',clickCount:1})
    await snoozed()
    assert.ok(card.isDestroyed(),'the card closes after a button')
    console.log('Jangan ganggu aktif: kartu tampil dan tombol Tunda bekerja')
  }else{
    assert.equal(await press('Tunda 10 menit'),'ditekan')
    await snoozed()
    console.log('Notifikasi Windows tampil dan tombol Tunda bekerja')
  }
  // Settings sits in the account menu since 0.31.
  const click=async text=>{if(text==='Pengaturan'){await js('document.querySelector(".sb-account")?.click()');await new Promise(r=>setTimeout(r,200));return js('(()=>{const el=[...document.querySelectorAll(".sb-menu button")].find(e=>e.innerText.trim().startsWith("Pengaturan"));el?.click();return !!el})()')}return clickNow(text)}
  const clickNow=text=>js('(()=>{const el=[...document.querySelectorAll("button")].find(e=>e.innerText.trim()==='+JSON.stringify(text)+');el?.click();return !!el})()')
  await click('Pengaturan');await delay(400);assert.ok(await click('Ingatan'));await delay(600)
  const page=()=>js('document.querySelector(".settings-page").innerText')
  assert.match(await page(),/Panggilan: Ival[\s\S]*Bayar listrik/)
  await shot('ingatan')
  await js('document.querySelector("[aria-label=\\"Lupakan Panggilan: Ival\\"]").click()')
  await until(async()=>!/Panggilan: Ival/.test(await page()),'memory removed in Settings')
  const folder=require('electron').app.getPath('userData')
  for(const name of ['reminders.secure','personal-memory.secure'])assert.ok(!fs.readFileSync(path.join(folder,name)).toString('latin1').includes('istrik'),name+' is encrypted')
  console.log('PASS: reminders and memory work from chat, the mini bar, the notification and Settings')
}
