const {randomUUID}=require('node:crypto')
const pending=new Map()
function decide(event,id,token,allow){
  const item=pending.get(id)
  if(!item||item.sender!==event.sender||event.senderFrame!==event.sender.mainFrame||item.token!==token||typeof allow!=='boolean')return false
  item.finish(allow)
  return true
}
function operator({id,sender,signal,valid}){
  function update(data){
    if(!signal.aborted&&!sender.isDestroyed())sender.send('chat:event',{type:'operation',id,data})
  }
  async function ask(data){
    signal.throwIfAborted()
    if(pending.has(id)||!valid()||sender.isDestroyed())throw Error('Proyek atau sesi telah berubah.')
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
module.exports={operator,decide}
