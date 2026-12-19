// The renderer can subscribe to a task, never choose a window or a screen.
// Only a post-consent observation from the current task supplies a handle.
const {isPrivate,blocked}=require('./computer-intent.cjs')
function allowed(view,app){
  return view&&Number.isSafeInteger(view.handle)&&view.handle>0&&view.title&&
    !isPrivate(app,view.host)&&!blocked({app,host:view.host||''})&&
    !/\b(?:password|passcode|otp|sign in|login|sandi|incognito|inprivate)\b/i.test(view.title)&&
    !view.items.some(i=>i.secret||i.kind==='sandi'||i.state==='dilarang')
}
function matchSource(sources,view){
  return sources.find(s=>s.id.split(':')[0]==='window'&&s.id.split(':')[1]===String(view.handle)&&
    s.name.slice(0,90).trim()===view.title.trim())
}
function start({id,sender,signal,valid,ipc,images,period=1100}){
  let target=null,timer=null,pending=false,closed=false
  const ready=()=>!closed&&!signal.aborted&&!sender.isDestroyed()&&valid()
  function publish(data){
    if(timer&&ready())sender.send('chat:preview-frame',id,data)
  }
  async function refresh(){
    const current=target
    if(!current||!timer||pending||!ready())return
    pending=true
    try{
      const sources=await images.getSources({types:['window'],thumbnailSize:{width:760,height:520},fetchWindowIcons:false})
      if(current!==target||!ready())return
      const picture=matchSource(sources,current)?.thumbnail
      if(!picture||picture.isEmpty()){publish(null);return}
      const {width,height}=picture.getSize()
      publish({app:current.app,w:width,h:height,image:'data:image/jpeg;base64,'+picture.toJPEG(68).toString('base64')})
    }catch{if(current===target)publish(null)}
    finally{pending=false}
  }
  function observe(app,view){
    if(!ready())return
    if(!allowed(view,app)){target=null;publish(null);return}
    if(target&&target.handle!==view.handle)publish(null)
    target={app,handle:view.handle,title:view.title}
    void refresh()
  }
  function watch(event,task,on){
    if(event.sender!==sender||event.senderFrame!==sender.mainFrame||task!==id)return
    clearInterval(timer);timer=null
    if(on===true&&ready()){timer=setInterval(refresh,period);void refresh()}
  }
  function close(){
    if(closed)return
    publish(null)
    closed=true
    clearInterval(timer);timer=null;target=null
    ipc.removeListener('chat:preview-watch',watch)
    signal.removeEventListener('abort',close)
    sender.removeListener('destroyed',close)
  }
  ipc.on('chat:preview-watch',watch)
  signal.addEventListener('abort',close,{once:true})
  sender.once('destroyed',close)
  // The panel can already be open before the computer lane starts.
  if(ready())sender.send('chat:preview-ready',id)
  return {observe,close}
}
module.exports={start,matchSource,allowed}
