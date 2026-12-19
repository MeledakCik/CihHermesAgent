const {randomUUID}=require('node:crypto')
const pending=new Map()
// Only a main-process call site can classify an operation as routine.
// No card text, model response, saved tool or IPC payload can supply this symbol.
const routine=Symbol('routine local action')
const enabled=mode=>mode==='agent'||mode==='full'
const normalize=mode=>enabled(mode)?mode:'plan'
function access(saved,request,folder,internal=false){
  const agent=enabled(saved.mode)&&enabled(request.mode)
  return {agent,full:!internal&&!request.scheduled&&agent&&saved.mode==='full'&&request.mode==='full'&&
    require('node:path').resolve(saved.workspacePath)===folder}
}
const automatic=(full,card)=>full===true&&card?.[routine]===true
function decide(event,id,token,allow){
  const item=pending.get(id)
  if(!item||item.sender!==event.sender||event.senderFrame!==event.sender.mainFrame||item.token!==token||typeof allow!=='boolean')return false
  item.finish(allow)
  return true
}
function operator({id,sender,signal,valid,full=false}){
  function update(data){
    if(!signal.aborted&&!sender.isDestroyed())sender.send('chat:event',{type:'operation',id,data})
  }
  async function ask(data){
    signal.throwIfAborted()
    if(pending.has(id)||!valid()||sender.isDestroyed())throw Error('Proyek atau sesi telah berubah.')
    if(automatic(full,data))return true
    const token=randomUUID()
    const accepted=await new Promise(resolve=>{
      const timer=setTimeout(()=>finish(false),90000)
      const stop=()=>finish(false)
      function finish(value){
        clearTimeout(timer)
        pending.delete(id)
        signal.removeEventListener('abort',stop)
        sender.removeListener('destroyed',stop)
        update({clear:true})
        resolve(value)
      }
      pending.set(id,{token,sender,finish})
      signal.addEventListener('abort',stop,{once:true})
      sender.once('destroyed',stop)
      update({...data,token})
    })
    signal.throwIfAborted()
    if(accepted&&(!valid()||sender.isDestroyed()))throw Error('Proyek atau sesi telah berubah.')
    return accepted
  }
  return {ask,update}
}
module.exports={operator,decide,routine,enabled,normalize,access,automatic}
