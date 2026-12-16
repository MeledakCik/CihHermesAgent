// Lets the terminal UI (tui/) talk to the running desktop app on this computer only.
// Transport: newline-delimited JSON over a named pipe, the same shape as the gateway in
// NousResearch hermes-agent's ui-tui (MIT). Keys, settings and models never leave this process.
const net=require('node:net')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {createHmac,randomBytes,randomUUID,timingSafeEqual}=require('node:crypto')

const home=()=>path.join(process.env.LOCALAPPDATA||path.join(os.homedir(),'AppData','Local'),'CikHermes')
const discoveryFile=()=>process.env.CIKHERMES_TUI_FILE||path.join(home(),'tui.json')
const mac=(key,text)=>createHmac('sha256',key).update(text).digest('hex')
const same=(a,b)=>typeof a==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))

function startTuiBridge({version,chat,status,conversations,jobs}){
  const key=randomBytes(32).toString('hex')
  const pipe=process.platform==='win32'?'\\\\.\\pipe\\cikhermes-tui-'+randomUUID():path.join(os.tmpdir(),'cikhermes-tui-'+randomUUID().slice(0,8)+'.sock')
  const sockets=new Set()
  const server=net.createServer(socket=>{
    sockets.add(socket)
    socket.setEncoding('utf8')
    socket.on('error',()=>{})
    const nonce=randomUUID()
    const runs=new Map()
    let ready=false,buffer=''
    const write=data=>{if(!socket.destroyed)socket.write(JSON.stringify(data)+'\n')}
    const event=(name,data)=>write({event:name,data})
    const authTimer=setTimeout(()=>{if(!ready)socket.destroy()},10000)
    write({hello:'cikhermes-tui',version,nonce})
    const methods={
      status:()=>status(),
      'chat.start':({prompt,history,id})=>{
        if(typeof prompt!=='string'||!prompt.trim()||prompt.length>80000)throw Error('Pesan kosong atau terlalu panjang.')
        const run=chat({id,prompt,conversationHistory:Array.isArray(history)?history.filter(t=>t&&['user','assistant'].includes(t.role)&&typeof t.text==='string').slice(-96).map(t=>({role:t.role,text:t.text.slice(0,80000)})):[]},{
          onEvent:data=>event('chat',data),
          // A card waits for the person in the terminal; it is declined if they close it.
          onAsk:data=>new Promise(resolve=>{runs.get(run.id)?.asks.set(data.token,resolve)}),
        })
        runs.set(run.id,{run,asks:new Map()})
        run.done.finally(()=>{const item=runs.get(run.id);item?.asks.forEach(r=>r(false));runs.delete(run.id)})
        return {id:run.id}
      },
      'chat.decide':({id,token,allow})=>{
        const ask=runs.get(id)?.asks
        const resolve=ask?.get(token)
        if(!resolve||typeof allow!=='boolean')return false
        ask.delete(token);resolve(allow);return true
      },
      'chat.cancel':({id})=>{const item=runs.get(id);return item?item.run.cancel():false},
      'conversation.list':()=>conversations.list(),
      'conversation.load':({id})=>conversations.load(id),
      'conversation.save':({conversation})=>conversations.save(conversation),
      'jobs.list':()=>jobs?jobs():null,
    }
    socket.on('data',chunk=>{
      buffer+=chunk
      if(buffer.length>2_000_000)return socket.destroy()
      let at
      while((at=buffer.indexOf('\n'))>=0){
        const line=buffer.slice(0,at);buffer=buffer.slice(at+1)
        let msg
        try{msg=JSON.parse(line)}catch{continue}
        if(!ready){
          if(!same(msg?.auth,mac(key,nonce)))return socket.destroy()
          ready=true;clearTimeout(authTimer);write({ready:true});continue
        }
        const fn=methods[msg?.method]
        if(!fn){write({id:msg?.id,error:'Perintah tidak dikenal.'});continue}
        Promise.resolve().then(()=>fn(msg.params||{})).then(result=>write({id:msg.id,result:result??null}),error=>write({id:msg.id,error:String(error?.message||'Gagal.').slice(0,2000)}))
      }
    })
    socket.on('close',()=>{sockets.delete(socket);clearTimeout(authTimer);for(const {run,asks} of runs.values()){asks.forEach(r=>r(false));run.cancel()}runs.clear()})
  })
  server.maxConnections=4
  server.on('error',()=>{})
  server.listen(pipe,()=>{
    try{
      fs.mkdirSync(path.dirname(discoveryFile()),{recursive:true})
      fs.writeFileSync(discoveryFile(),JSON.stringify({pipe,key,pid:process.pid,version}),{mode:0o600})
    }catch{}
  })
  const stop=()=>{
    server.close()
    // Switching terminal access off also ends the terminals that are still connected.
    for(const socket of sockets)socket.destroy()
    try{if(JSON.parse(fs.readFileSync(discoveryFile(),'utf8')).pid===process.pid)fs.rmSync(discoveryFile())}catch{}
  }
  return {stop}
}
module.exports={startTuiBridge,discoveryFile}
