const assert=require('node:assert/strict')
const {app,BrowserWindow,screen,nativeTheme}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const os=require('node:os')
const {setTimeout:delay}=require('node:timers/promises')
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cikharmes-glow-'))
app.setPath('userData',profile)
if(process.argv.includes('--reduced'))app.commandLine.appendSwitch('force-prefers-reduced-motion')
const root=process.env.CIKHARMES_PACKAGED_TEST?path.join(process.env.CIKHARMES_PACKAGED_TEST,'resources','app.asar','electron'):path.resolve(__dirname,'../electron')
const {createRemoteIndicator,controlBounds}=require(path.join(root,'remote-indicator.cjs'))
const find=title=>BrowserWindow.getAllWindows().find(w=>w.getTitle()===title)
const frame=()=>find('Kursor remote Cik Hermes')
const control=()=>find('Kontrol remote Cik Hermes')
const js=(win,script)=>win.webContents.executeJavaScript(script)
const key=async(win,keyCode)=>{
  for(const type of keyCode==='Enter'?['keyDown','char','keyUp']:['keyDown','keyUp'])win.webContents.sendInputEvent({type,keyCode})
  await delay(120)
}
const capture=async win=>{
  win.webContents.invalidate()
  await delay(90)
  const image=await win.webContents.capturePage()
  assert.ok(!image.isEmpty())
  return image
}
// Composite only our own two renderers over the offline training fixture. Never capture a user's desktop.
async function preview(theme,width,bar,layer){
  const height=width<600?690:810
  const doc=new BrowserWindow({width,height,frame:false,show:false,webPreferences:{sandbox:true,backgroundThrottling:false}})
  await doc.loadFile(path.join(root,'computer-practice.html'))
  doc.setBounds({x:0,y:0,width,height})
  const sample=require(path.join(root,'practice-plan.cjs')).exercises[0]
  const input={theme,width,height,sample}
  const pos=await js(doc,'('+function({theme,width,height,sample}){
    window.startExercise(sample,0,4)
    const light=theme==='light'
    document.querySelector('footer').remove()
    document.body.style.cssText='background:'+(light?'#f6f8fc;color:#1b283b':'#131821')+';margin:'+Math.round(height*.31)+'px auto 0;width:'+Math.min(500,width-64)+'px;'
    if(light){
      for(const item of document.querySelectorAll('header,p'))item.style.color='#405474'
      for(const item of document.querySelectorAll('button,input'))item.style.cssText='color:#182b45;background:#fff;border-color:#ccd5e1'
    }
    const r=document.querySelector('button').getBoundingClientRect()
    return {x:Math.round(r.x+r.width*.71),y:Math.round(r.y+r.height/2)}
  }.toString()+')('+JSON.stringify(input)+')')
  const size=controlBounds({width,height,x:0,y:0})
  bar.setBounds({...bar.getBounds(),width:size.width})
  layer.setBounds({...layer.getBounds(),width,height})
  await delay(120)
  await js(layer,'document.querySelector("#pointer").style.transform="translate3d('+pos.x+'px,'+pos.y+'px,0)"')
  await js(layer,'document.querySelector("#pointer").className="own"')
  await delay(450)
  assert.equal(await js(bar,'document.documentElement.scrollWidth===innerWidth && document.querySelector("strong").scrollWidth<=document.querySelector("strong").clientWidth'),true)
  const parts=[(await capture(layer)).toDataURL(),(await capture(bar)).toDataURL()]
  const background=(await capture(doc)).toDataURL()
  await doc.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"></head><body style="margin:0;overflow:hidden"><img style="display:block;width:100vw;height:100vh" src="'+background+'"></body></html>'))
  await js(doc,'Promise.all('+JSON.stringify(parts)+'.map((url,i)=>{const img=document.createElement("img");img.src=url;img.style.cssText=i?"position:fixed;left:'+size.x+'px;top:10px;width:'+size.width+'px;height:76px":"position:fixed;inset:0;width:100%;height:100%";document.body.append(img);return img.decode()}))')
  const result=await capture(doc)
  fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-glow-'+theme+'-'+width+'.png'),result.resize({width}).toPNG())
  doc.destroy()
}
async function run(){
  const stopped=[]
  const session=createRemoteIndicator(id=>{stopped.push(id);session.hide(id)})
  const exercise=new BrowserWindow({width:600,height:360,show:false,webPreferences:{sandbox:true}})
  await exercise.loadFile(path.join(root,'computer-practice.html'))
  exercise.show()
  await delay(180)
  const focused=BrowserWindow.getFocusedWindow()
  session.show('short','Membuka aplikasi')
  session.hide('short')
  session.show('native','Memeriksa kontrol di Chrome','desktop')
  await session.ready('native')
  await delay(300)
  const bar=control(),layer=frame()
  assert.ok(layer?.isVisible()&&bar?.isVisible()&&layer.isAlwaysOnTop()&&!layer.isFocusable())
  assert.ok(BrowserWindow.getFocusedWindow()===focused)
  const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  assert.deepEqual(layer.getBounds(),display.bounds)
  if(process.argv.includes('--reduced')){
    assert.ok(await js(layer,'matchMedia("(prefers-reduced-motion: reduce)").matches && document.getAnimations().length===0'))
    assert.ok(await js(bar,'document.getAnimations().length===0'))
    console.log('PASS: reduced motion')
  }
  const point={x:display.bounds.x+155,y:display.bounds.y+210}
  session.point('native',point)
  // The assistant's own cursor travels there and stays, whatever the person does with the mouse.
  await delay(900)
  const spot='document.querySelector(".own")?.style.transform'
  assert.equal(await js(layer,spot),'translate3d(155px, 210px, 0px)')
  session.point('native',{...point,x:point.x+600})
  await delay(110)
  if(!process.argv.includes('--reduced'))assert.notEqual(await js(layer,spot),'translate3d(755px, 210px, 0px)')
  await delay(1000)
  assert.equal(await js(layer,spot),'translate3d(755px, 210px, 0px)')
  console.log('PASS: non-focusable full display, own cursor travels and stays, rapid restart')
  session.show('native','Membuka aplikasi','prepare')
  session.show('native','Menjalankan perintah','terminal')
  assert.equal(layer,frame())
  for(const [kind,app,label,expected] of [
    ['browser','Chrome','Membaca linimasa LMS UNIKOM','Chrome'],
    ['desktop','notepad','Meninjau target di notepad','Notepad'],
    ['desktop','Chrome','Memilih tab Chrome','Chrome'],
    ['practice','Chrome','Menyiapkan latihan Chrome','Chrome'],
    ['practice','Windows','Menyiapkan latihan Windows','Windows'],
    ['browser',undefined,'Membuka halaman','Browser kerja']
  ]){
    session.show('native',label,kind,app)
    await delay(80)
    assert.equal(await js(bar,'document.querySelector("#mode").innerText'),expected)
    if(app==='Chrome')assert.equal(await js(bar,'document.querySelector("small").innerText.includes("Browser kerja")'),false)
  }
  console.log('PASS: Chrome, Notepad and Browser kerja labels track the app in use')
  const planner=require(path.join(root,'planner.cjs'))
  let unlock,completed=0,paused=false
  const gate=new Promise(r=>{unlock=r})
  const plan=planner.runPlan({steps:[{key:'project.files'},{key:'project.tests'}]},{
    id:'native',agent:true,valid:()=>true,signal:new AbortController().signal,
    emit:state=>{paused=state.paused;session.planState('native',paused)},
    learning:{async observe(){},async recordPlan(){}},
    execute:async()=>{completed++;await gate;return {text:'ok'}}
  })
  await delay(140)
  assert.equal(await js(bar,'document.querySelector("#pause").hidden'),false)
  await js(bar,'document.querySelector("#pause").click()')
  await delay(150)
  assert.equal(paused,true)
  unlock()
  await delay(120)
  assert.equal(completed,1)
  assert.equal(await js(bar,'document.querySelector("#pause").innerText'),'Lanjut')
  await js(bar,'document.querySelector("#pause").click()')
  await plan
  assert.equal(completed,2)
  assert.equal(planner.canPause('native'),false)
  console.log('PASS: actual remote pause button halts next step, resume completes exactly once')
  session.hide('native')
  assert.equal(frame(),undefined)
  session.show('shell','Terminal lokal','terminal')
  await session.ready('shell')
  assert.equal(frame(),undefined)
  session.hide('shell')
  for(const theme of ['dark','light']){
    nativeTheme.themeSource=theme
    session.show(theme,'Memilih dokumen','practice')
    await session.ready(theme)
    const top=control(),glow=frame()
    await delay(200)
    assert.ok(await js(top,'document.getElementById("heading").innerText==="Cik Hermes sedang remote"'))
    assert.ok(await js(top,'document.querySelector("#stop").innerText==="Ambil alih"'))
    assert.equal(await js(top,'matchMedia("(prefers-color-scheme: dark)").matches'),theme==='dark')
    if(process.argv.includes('--preview')){
      for(const width of [1440,390])await preview(theme,width,top,glow)
    }
    top.focus()
    await delay(150)
    await key(top,'Tab')
    assert.equal(await js(top,'document.activeElement.id'),'stop')
    await key(top,theme==='dark'?'Enter':'Escape')
    assert.equal(stopped.at(-1),theme)
    assert.ok(top.isDestroyed()&&glow.isDestroyed())
  }
  session.show('close','Latihan komputer','practice')
  await session.ready('close')
  control().close()
  await delay(150)
  assert.deepEqual(stopped,['dark','light','close'])
  assert.ok(!control()&&!frame())
  exercise.destroy()
  console.log('PASS: terminal isolation, remote session continuity, Tab/Enter, focused Escape, window close and teardown')
}
app.whenReady().then(run).then(()=>app.exit(0)).catch(err=>{console.error(err);app.exit(1)})
