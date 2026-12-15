const net=require('node:net')
const {createHmac,randomUUID}=require('node:crypto')
const path=require('node:path')
const os=require('node:os')
const address=scope=>process.platform==='win32'?'\\\\.\\pipe\\ch-tools-'+scope:path.join(os.tmpdir(),'ch-'+scope.slice(0,38)+'.sock')
// Only messages marked here reach the client. Anything else may hold a local path.
const visible=text=>Object.assign(Error(text),{visible:true})
const mac=(key,message)=>createHmac('sha256',key).update(message).digest('hex')
function readLine(socket,limit,callback){
  let input=''
  socket.setEncoding('utf8')
  socket.on('data',function read(chunk){
    input+=chunk
    if(input.length>limit)return socket.destroy()
    if(!input.includes('\n'))return
    socket.off('data',read)
    try{callback(JSON.parse(input.split('\n')[0]))}catch{socket.destroy()}
  })
}
async function listen(scope,key,execute){
  const server=net.createServer(socket=>{
    socket.on('error',()=>{})
    socket.setTimeout(15000,()=>socket.destroy())
    const nonce=randomUUID()
    socket.write(JSON.stringify({nonce})+'\n')
    readLine(socket,600000,msg=>{
      if(typeof msg.payload!=='string'||msg.signature!==mac(key,nonce+msg.payload))return socket.destroy()
      const command=JSON.parse(msg.payload)
      // A built-in tool may wait for the person's answer.
      if(command.op==='use_tool')socket.setTimeout(330000)
      const cancel=new AbortController()
      socket.once('close',()=>cancel.abort())
      const reply=data=>{if(!socket.destroyed)socket.end(JSON.stringify(data)+'\n')}
      Promise.resolve().then(()=>execute(command,cancel.signal)).then(text=>reply({text})).catch(error=>reply({error:error?.visible?String(error.message).slice(0,3500):'Tool tidak aktif, proyek tidak sesuai, atau tindakan gagal.'}))
    })
  })
  server.maxConnections=5
  return new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(address(scope),()=>resolve(server))
  })
}
function request(scope,key,command){
  return new Promise((resolve,reject)=>{
    if(!key)return reject(Error('Salin kembali konfigurasi MCP dari tab Training.'))
    const socket=net.createConnection(address(scope))
    const failed=()=>reject(Error('Buka proyek terkait di Cik Hermes dan periksa konfigurasi MCP.'))
    socket.on('error',failed)
    socket.once('close',failed)
    socket.setTimeout(command.op==='use_tool'?331000:16000,()=>socket.destroy())
    readLine(socket,128,({nonce})=>{
      const payload=JSON.stringify(command)
      socket.write(JSON.stringify({payload,signature:mac(key,nonce+payload)})+'\n')
      readLine(socket,400000,msg=>{
        socket.destroy()
        if(msg.error)reject(Error(msg.error))
        else resolve(msg.text)
      })
    })
  })
}
module.exports={listen,request,visible}
