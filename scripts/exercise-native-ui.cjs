const assert=require('node:assert/strict')
const os=require('node:os')
const fs=require('node:fs')
const path=require('node:path')
const root=process.env.CIKHARMES_PACKAGED_TEST?path.join(process.env.CIKHARMES_PACKAGED_TEST,'resources','app.asar','electron'):path.resolve(__dirname,'../electron')
const {fixture}=require(path.join(root,'native-practice.cjs'))
const {runNative}=require(path.join(root,'native-control.cjs'))

module.exports=async function({js,send,win,until,delay}){
  const signal=AbortSignal.timeout(170000)
  const stats=()=>js('window.hermes.trainingPanel().then(s=>s.adaptive)')
  const click=selector=>js('document.querySelector('+JSON.stringify(selector)+').click()')
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.show()
    win.webContents.invalidate()
    await delay(360)
    fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())
  }
  async function review(action,approve=true){
    await until(()=>js('!!document.querySelector(".accept-operation")'),'waiting for review')
    const {BrowserWindow}=require('electron')
    const frame=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kursor remote Cik Hermes'&&w.isVisible()),'native blue frame')
    assert.equal(frame.isFocusable(),false)
    assert.equal(frame.isAlwaysOnTop(),true)
    const top=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kontrol remote Cik Hermes')
    assert.equal(await top.webContents.executeJavaScript('document.getElementById("heading").innerText'),'Cik Hermes sedang remote')
    assert.equal(await top.webContents.executeJavaScript('document.getElementById("mode").innerText'),expectedApp)
    assert.equal(await js('document.querySelector(".accept-operation")?.innerText||document.querySelector(".message:last-child")?.innerText'),action+' sekali')
    if(action==='Ketik')assert.equal(await js('document.querySelector(".operation pre").innerText'),'Latihan CikHarmes 20')
    await click(approve?'.accept-operation':'.operation footer button')
  }
  assert.match(await send('latihan remote'),/4\/4 lulus/)
  assert.equal((await stats()).passed,4)
  console.log('PASS: 4/4 Windows + Chrome via chat, no provider')
  let expectedApp
  for(const chrome of [false,true]){
    expectedApp=chrome?'Chrome':'cikpractice'
    const target=await fixture(chrome,signal)
    try{
      // Obtain a handle only from our own fixture, never inspect a user's tabs in this test.
      let title=''
      const app=chrome?'chrome':'cikpractice'
      const ctx={agent:true,signal,activity(){},fixture:{pid:target.pid,url:target.url},
        update:op=>{title=op.title},outcome:async()=>{}}
      await runNative({action:'list',app,label:''},ctx)
      const handle=Number(/#(\d+)/.exec(title)?.[1])
      assert.ok(handle)
      const dest=app+' #'+handle+(chrome?' situs '+new URL(target.url).host:'')
      assert.match(await send('Sorot tombol Periksa di '+dest,async()=>{
        const {BrowserWindow}=require('electron')
        await until(async()=>{
          const overlay=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kursor remote Cik Hermes'&&w.isVisible())
          return overlay&&overlay.webContents.executeJavaScript('!document.getElementById("focus-box").hidden && document.getElementById("focus-box").offsetWidth>10')
        },'visible highlight bound to accessible button')
      }),/Tidak ada klik/)
      assert.equal(target.passed(),false)
      console.log('PASS: '+app+' highlights verified control bounds without invoking the button')
      assert.match(await send('lihat kontrol di '+dest),/Terlihat \d+ kontrol/)
      await until(()=>js('Array.from(document.querySelectorAll(".native-controls button")).some(b=>!b.disabled&&b.innerText.includes("Catatan"))'),'enabled control')
      await js('Array.from(document.querySelectorAll(".native-controls button")).find(b=>b.innerText.includes("Catatan")).click()')
      await until(()=>js('document.querySelector("textarea").selectionStart===7'),'caret between quotes')
      const draft=await js('document.querySelector("textarea").value')
      assert.equal(draft.toLowerCase(),'ketik "" di kolom “catatan” di '+dest)
      const type=draft.replace('""','"Latihan CikHarmes 20"')
      assert.match(await send(type,()=>review('Ketik',false)),/dibatalkan/)
      assert.match(await send(type,()=>review('Ketik')),/Teks terverifikasi/)
      assert.match(await send(type),/sudah berisi/)
      assert.match(await send('klik tombol Periksa di '+dest,()=>review('Klik')),/Klik dilakukan sekali/)
      await until(()=>target.passed(),'independent fixture verification')
      console.log('PASS: '+app+' list, prefill, cancel, confirm, reject overwrite and verify button')
      if(chrome){
        assert.match(await send('pilih tab 1 di Chrome #'+handle),/sudah aktif/)
        assert.match(await send('gulir ke bawah di '+dest+' lalu gulir ke atas di '+dest,async()=>{
          for(const direction of ['bawah','atas']){
            await until(()=>js('document.querySelector(".operation strong")?.innerText==='+JSON.stringify('Gulir ke '+direction)),'scroll approval '+direction)
            await click('.accept-operation')
          }
        }),/berubah ke atas/)
        console.log('PASS: active Chrome tab and two separately approved scroll operations')
      }
    }finally{await target.close()}
  }
  await js('window.flushChatOnClose()')
  const saved=await js('window.hermes.listConversations().then(rows=>window.hermes.loadConversation(rows[0].id))')
  assert.match(JSON.stringify(saved),/isi disamarkan/)
  assert.doesNotMatch(JSON.stringify([saved,await stats()]),/Latihan CikHarmes 20/)
  await click('[aria-label="Buka pengaturan"]')
  await js('document.querySelector(".mode-switch[aria-pressed=false]")?.click()')
  await until(()=>js('Array.from(document.querySelectorAll(".settings-tabs button")).some(b=>b.innerText==="Training")'),'advanced settings')
  await js('Array.from(document.querySelectorAll(".settings-tabs button")).find(b=>b.innerText==="Training").click()')
  await until(()=>js('!!document.querySelector(".practice-native button")'),'training tab')
  await click('.practice-native button')
  await until(()=>js('document.querySelector(".native-result")?.innerText'),'results')
  assert.match(await js('document.querySelector(".native-result").innerText'),/4\/4 lulus/)
  await shot('native')
  console.log('PASS: no typed text in saved chat or training data, 4/4 from Settings')
}
