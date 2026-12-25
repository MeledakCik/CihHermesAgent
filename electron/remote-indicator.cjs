const path = require('node:path')
const { BrowserWindow, screen, ipcMain, globalShortcut } = require('electron')

const planner=require('./planner.cjs')
const {humanPath,landing}=require('./cursor-path.cjs')
const visualKinds = new Set(['desktop','browser','practice','observe','prepare'])
const boundsKey = ({x,y,width,height}) => [x,y,width,height].join(',')
const inside = ({x,y},r) => x>=r.x && x<r.x+r.width && y>=r.y && y<r.y+r.height
function controlBounds(area) {
  const width = Math.min(412,area.width-16)
  return {x:area.x+Math.round((area.width-width)/2),y:area.y+10,width,height:76}
}

// Only the small, draggable control can receive input. The desktop layer never takes focus.
function surface(title,bounds,preload,interactive) {
  const win=new BrowserWindow({
    ...bounds,title,show:false,frame:false,transparent:true,backgroundColor:'#00000000',
    hasShadow:false,focusable:interactive,skipTaskbar:true,resizable:false,movable:interactive,
    minimizable:false,maximizable:false,fullscreenable:false,alwaysOnTop:true,
    webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,preload:path.join(__dirname,preload)}
  })
  win.setMenu(null)
  if(!interactive)win.setIgnoreMouseEvents(true)
  win.setAlwaysOnTop(true,interactive?'screen-saver':'pop-up-menu')
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',event=>event.preventDefault())
  return win
}

function createRemoteIndicator(stop,quitting=()=>false) {
  const tasks=new Map()
  let control,layer,frameTimer,displayKey,previous,glided,spot
  const key='CommandOrControl+Shift+F12'
  let hotkey=false
  function arm(enabled){
    if(enabled===hotkey)return
    try{
      if(enabled)hotkey=globalShortcut.register(key,()=>stopAll('hotkey'))
      else {globalShortcut.unregister(key);hotkey=false}
    }catch{hotkey=false}
  }
  const current=()=>Array.from(tasks.values()).at(-1)
  function releaseLayer(){
    clearInterval(frameTimer)
    const old=layer
    layer=previous=frameTimer=glided=spot=null
    if(old&&!old.win.isDestroyed())old.win.destroy()
  }
  function follow(){
    const task=current()
    if(!task||!layer?.ready||!control?.ready)return
    const target=task.target?.until>Date.now()?task.target:null
    // After its first step the assistant has a cursor of its own, which stays where it was used last.
    const own=!task.remoteSession&&task.last
    const point=target||own||screen.getCursorScreenPoint()
    const display=screen.getDisplayNearestPoint(point)
    const key=display.id+':'+boundsKey(display.bounds)+':'+boundsKey(display.workArea)
    if(key!==displayKey){
      displayKey=key
      layer.win.setBounds(display.bounds)
      control.win.setBounds(controlBounds(display.workArea))
      previous=glided=spot=null
    }
    const x=point.x-display.bounds.x,y=point.y-display.bounds.y
    if(previous?.x===x&&previous.y===y&&previous.target===target)return
    previous={x,y,target}
    const box=target?.box&&{x,y,...target.box}
    if(!own)return layer.win.webContents.send('indicator:point',{x,y,box,hidden:!task.remoteSession})
    layer.win.webContents.send('indicator:box',{box:own.quiet?undefined:box})
    if(glided===own)return
    glided=own
    const mouse=screen.getCursorScreenPoint(),edge=display.bounds
    const from=spot||(inside(mouse,edge)?{x:mouse.x-edge.x,y:mouse.y-edge.y}:{x:edge.width/2,y:edge.height/2}),to=landing({x,y},own.box)
    const {ms,points}=humanPath(from,to,{width:own.box?Math.min(own.box.width,own.box.height):40})
    spot=to;own.ms=ms
    layer.win.webContents.send('indicator:glide',{path:points,ms,text:!!own.text,covered:!!own.covered})
  }
  function publish(){
    const task=current()
    if(!task||!control?.ready)return
    const {id,kind,start,label,visual,targetApp}=task
    control.win.webContents.send('indicator:state',{id,kind,start,label,visual,targetApp,hotkey,pausable:planner.canPause(id),paused:!!task.paused})
    if(!control.win.isVisible())control.win.showInactive()
    if(layer?.ready){
      follow()
      if(!layer.win.isVisible()){
        layer.win.showInactive()
        // Windows clamps the initial size to the work area during creation.
        layer.win.setBounds(screen.getDisplayMatching(layer.win.getBounds()).bounds)
        control.win.moveTop()
      }
    }
  }
  function stopAll(why){
    if(!quitting())for(const id of [...tasks.keys()])stop(id,why)
  }
  function openControl(area){
    const win=surface('Kontrol remote Cik Hermes',controlBounds(area),'indicator-preload.cjs',true)
    control={win,ready:false}
    win.on('close',event=>{
      if(!tasks.size||quitting())return
      event.preventDefault()
      stop(current().id,'closed')
    })
    win.on('closed',()=>{
      if(control?.win!==win)return
      control=null
      arm(false)
      releaseLayer()
      stopAll('closed')
    })
    win.webContents.once('render-process-gone',()=>{if(!win.isDestroyed())win.destroy()})
    control.loaded=win.loadFile(path.join(__dirname,'indicator.html')).then(()=>{
      if(control?.win===win){control.ready=true;publish()}
    }).catch(()=>{if(!win.isDestroyed())win.destroy()})
  }
  function openLayer(display){
    const win=surface('Kursor remote Cik Hermes',display.bounds,'cursor-preload.cjs',false)
    displayKey=display.id+':'+boundsKey(display.bounds)+':'+boundsKey(display.workArea)
    layer={win,ready:false}
    win.once('closed',()=>{if(layer?.win===win)releaseLayer()})
    win.webContents.once('render-process-gone',()=>{if(!win.isDestroyed())win.destroy()})
    layer.loaded=win.loadFile(path.join(__dirname,'cursor.html')).then(()=>{
      if(layer?.win!==win)return
      layer.ready=true
      frameTimer=setInterval(follow,32)
      publish()
    }).catch(()=>{if(!win.isDestroyed())win.destroy()})
  }
  function render(){
    const task=current()
    arm([...tasks.values()].some(t=>t.visual))
    if(!task){
      releaseLayer()
      const old=control
      control=null
      if(old&&!old.win.isDestroyed())old.win.destroy()
      return
    }
    const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    if(!control)openControl(display.workArea)
    if(!task.visual)releaseLayer()
    else if(!layer)openLayer(display)
    publish()
  }
  ipcMain.on('indicator:pause',(event,id,paused)=>{
    if(control?.win.webContents===event.sender&&current()?.id===id&&planner.pause(id,paused)){
      current().paused=paused
      publish()
    }
  })
  ipcMain.on('indicator:stop',(event,id)=>{
    if(control?.win.webContents===event.sender && current()?.id===id)stop(id,'bar')
  })
  return {
    planState(id,paused){
      const task=tasks.get(id)
      if(!task)return
      task.paused=paused
      publish()
    },
    show(id,label,kind='desktop',targetApp){
      if(/^(Memeriksa (aplikasi yang terlihat|jendela Windows)|Membaca daftar tab)/i.test(label))kind='observe'
      const old=tasks.get(id)
      const remoteSession=kind==='prepare'||!!old?.remoteSession
      const visual=remoteSession||visualKinds.has(kind)
      tasks.delete(id)
      tasks.set(id,{id,label,kind,targetApp,remoteSession,visual,paused:old?.paused,start:old?.start??Date.now(),target:visual?old?.target:null,last:visual?old?.last:null})
      render()
    },
    async ready(id){
      if(current()?.id===id)await Promise.all([control?.loaded,layer?.loaded])
    },
    // Coordinates are ephemeral. Never forward them to the chat, training history or the model.
    point(id,position,physical=false){
      const task=tasks.get(id)
      if(!task?.visual||!Number.isFinite(position?.x)||!Number.isFinite(position?.y))return
      const raw={x:Math.round(position.x),y:Math.round(position.y)}
      if(Math.abs(raw.x)>100000||Math.abs(raw.y)>100000)return
      const point=physical&&process.platform==='win32'?screen.screenToDipPoint(raw):raw
      if(!inside(point,screen.getDisplayNearestPoint(point).bounds))return
      let box
      if(Number.isFinite(position.width)&&Number.isFinite(position.height)&&position.width>2&&position.height>2){
        const ratio=physical&&process.platform==='win32'?screen.getDisplayNearestPoint(point).scaleFactor:1
        box={width:Math.min(2400,Math.round(position.width/ratio)),height:Math.min(1400,Math.round(position.height/ratio))}
      }
      task.last={...point,box,text:position.text===true,covered:position.covered===true,quiet:position.quiet===true}
      task.target={...point,box,until:Date.now()+(position.preview?1600:720)}
      follow()
      // How long the cursor needs to get there, for who wants to wait for it.
      return task.last.ms||0
    },
    press(id){if(current()?.id===id&&layer?.ready&&spot)layer.win.webContents.send('indicator:press')},
    hide(id){
      if(tasks.delete(id))render()
    }
  }
}
module.exports={createRemoteIndicator,controlBounds}
