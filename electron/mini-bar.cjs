const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {BrowserWindow,screen,globalShortcut,ipcMain,Notification}=require('electron')

const shortcuts=['Alt+Space','Control+Alt+Space','Control+Shift+Space','off']
const WIDTH=640

// A small always-on-top bar for quick questions. It only talks to the main process through four channels.
function createMiniBar({submit,openMain,icon,onShow,onDismissVoice}){
  const file=path.join(__dirname,'mini.html')
  const address=pathToFileURL(file).href
  let win,loaded,bound='',wanted='Alt+Space',last={state:'idle',at:0},working=false,listener=()=>{}
  const trusted=event=>win&&!win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame?.url===address
  function build(){
    if(win&&!win.isDestroyed())return win
    win=new BrowserWindow({width:WIDTH,height:76,show:false,frame:false,transparent:true,backgroundColor:'#00000000',hasShadow:false,
      resizable:false,movable:true,minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,alwaysOnTop:true,title:'Cik Hermes · Tanya cepat',
      webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'mini-preload.cjs')}})
    win.setMenu(null)
    win.setAlwaysOnTop(true,'pop-up-menu')
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',event=>event.preventDefault())
    win.on('blur',()=>{if(win&&!win.isDestroyed()&&!win.webContents.isDevToolsOpened())win.hide()})
    win.on('hide',dismissVoice)
    win.on('closed',()=>{win=null;loaded=null;dismissVoice()})
    loaded=win.loadFile(file).catch(()=>{})
    return win
  }
  function place(){
    const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const area=display.workArea
    const width=Math.min(WIDTH,area.width-24)
    win.setBounds({x:area.x+Math.round((area.width-width)/2),y:area.y+Math.round(area.height*0.2),width,height:win.getBounds().height})
  }
  async function show(){
    build()
    await loaded
    if(!win||win.isDestroyed())return
    place()
    onShow?.()
    const fresh=!working&&Date.now()-last.at>90000
    win.webContents.send('mini:open',{fresh,shortcut:bound})
    win.show();win.focus()
  }
  function dismissVoice(){
    if(!working||last.state!=='listening'||!onDismissVoice?.())return
    working=false;last={state:'idle',at:0}
    if(win&&!win.isDestroyed())win.webContents.send('mini:state',last)
  }
  function hide(){dismissVoice();if(win&&!win.isDestroyed())win.hide()}
  function toggle(){if(win&&!win.isDestroyed()&&win.isVisible()&&win.isFocused())hide();else void show()}
  function reply(state){
    if(!['working','listening','answer','error'].includes(state.state))return
    working=['working','listening'].includes(state.state)
    last={...state,at:Date.now()}
    if(win&&!win.isDestroyed())win.webContents.send('mini:state',state)
    if(!working&&(!win||win.isDestroyed()||!win.isVisible())&&Notification.isSupported()){
      const body=String(state.text||'').replace(/[*_`#>]/g,'').replace(/\s+/g,' ').trim().slice(0,180)
      const note=new Notification({title:state.state==='error'?'Cik Hermes belum bisa menjawab':'Jawaban Cik Hermes',body:body||'Jawaban siap.',silent:false,...(icon?{icon}:{})})
      note.on('click',()=>void show())
      note.show()
    }
  }
  function bind(choice){
    wanted=shortcuts.includes(choice)?choice:'Alt+Space'
    if(bound)globalShortcut.unregister(bound)
    bound=''
    if(wanted==='off')return {shortcut:'off',active:false}
    let ok=false
    try{ok=globalShortcut.register(wanted,toggle)}catch{ok=false}
    if(ok)bound=wanted
    return {shortcut:wanted,active:ok}
  }
  function status(){return {shortcut:wanted,active:wanted==='off'||Boolean(bound)}}
  ipcMain.on('mini:listen',event=>{if(trusted(event)&&(!working||last.state==='listening'))listener()})
  ipcMain.handle('mini:submit',async(event,text,spoken)=>{
    if(!trusted(event))throw Error('Pemanggil tidak dipercaya.')
    if(typeof text!=='string'||!text.trim()||text.length>2000)return {state:'error',text:'Tulis pertanyaan atau perintah dulu.'}
    if(working)return {state:'error',text:'Tunggu jawaban sebelumnya selesai dulu.'}
    try{
      const result=await submit(text.trim(),spoken===true)
      if(result.state!=='working')last={...result,at:Date.now()}
      working=result.state==='working'
      return result
    }catch(error){
      working=false
      return {state:'error',text:error instanceof Error&&error.message?error.message:'Perintah gagal dijalankan.'}
    }
  })
  ipcMain.on('mini:hide',event=>{if(trusted(event))hide()})
  ipcMain.on('mini:open-main',event=>{if(trusted(event)){hide();openMain()}})
  ipcMain.on('mini:size',(event,height)=>{
    if(!trusted(event)||!Number.isFinite(height))return
    const bounds=win.getBounds()
    const next=Math.max(64,Math.min(520,Math.ceil(height)))
    if(next!==bounds.height)win.setBounds({...bounds,height:next})
  })
  // Loaded up front so the first Alt+Space opens without a blank frame.
  build()
  return {
    show,hide,toggle,reply,bind,status,
    onListen(fn){listener=fn},
    heard(text){working=false;if(win&&!win.isDestroyed())win.webContents.send('mini:heard',text)},
    visible:()=>Boolean(win&&!win.isDestroyed()&&win.isVisible()),
    dispose(){if(bound)globalShortcut.unregister(bound);bound='';if(win&&!win.isDestroyed())win.destroy()},
  }
}
module.exports={createMiniBar,shortcuts}
