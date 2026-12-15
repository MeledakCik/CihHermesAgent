// Opt-in: needs the Whisper model already downloaded (CIKHARMES_VOICE_CACHE, the folder that holds voice/)
// and a spoken request as a WAV file (CIKHARMES_VOICE_WAV). The microphone is replaced by that file,
// played into the recorder only, so nothing is heard from the speakers.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
module.exports=async function exerciseVoice({app,BrowserWindow,js,until}){
  const cache=process.env.CIKHARMES_VOICE_CACHE,wav=process.env.CIKHARMES_VOICE_WAV
  assert.ok(cache&&wav,'set CIKHARMES_VOICE_CACHE and CIKHARMES_VOICE_WAV')
  fs.cpSync(path.join(cache,'voice'),path.join(app.getPath('userData'),'voice'),{recursive:true})
  assert.equal((await js('window.hermes.voiceState()')).model,'ready')
  await js('window.hermes.bootstrap().then(b=>window.hermes.saveSettings({...b.settings,voiceSpeak:false}))')
  const audio=fs.readFileSync(wav).toString('base64')
  await js(`(()=>{
    const bytes=Uint8Array.from(atob(${JSON.stringify(audio)}),c=>c.charCodeAt(0))
    navigator.mediaDevices.getUserMedia=async()=>{
      const context=new AudioContext()
      const buffer=await context.decodeAudioData(bytes.buffer.slice(0))
      const source=context.createBufferSource()
      const target=context.createMediaStreamDestination()
      source.buffer=buffer
      source.connect(target)
      setTimeout(()=>source.start(),300)
      return target.stream
    }
  })()`)
  const mini=await until(()=>BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Cik Hermes · Tanya cepat'),'mini bar window')
  const bar=source=>mini.webContents.executeJavaScript(source)
  await until(()=>bar('document.readyState==="complete"&&Boolean(document.getElementById("mic"))'),'mini bar page')
  // The main window records. People use the bar while that window is in the tray.
  const main=BrowserWindow.getAllWindows().find(w=>w!==mini&&w.getTitle()!==mini.getTitle())
  main.hide()
  await until(()=>js('document.visibilityState==="hidden"'),'main window hidden')
  const started=Date.now()
  await bar('document.getElementById("mic").click()')
  await until(()=>bar('document.querySelector("main").dataset.state==="listening"'),'listening')
  await until(()=>bar('["answer","error"].includes(document.querySelector("main").dataset.state)'),'answer after speaking')
  const reply=await bar('document.getElementById("text").textContent')
  const heard=await js('[...document.querySelectorAll(".message.user")].map(m=>m.innerText).join(" | ")')
  console.log('Heard and answered in',Math.round((Date.now()-started)/1000)+'s:',JSON.stringify(reply.slice(0,160)),heard?'chat: '+JSON.stringify(heard.slice(0,120)):'')
  assert.equal(await bar('document.querySelector("main").dataset.state'),'answer',reply)
  if(process.env.CIKHARMES_VOICE_EXPECT)assert.match(reply,new RegExp(process.env.CIKHARMES_VOICE_EXPECT,'i'))
  console.log('PASS: spoken request recognised on this PC by Whisper and answered through the mini bar')
}
