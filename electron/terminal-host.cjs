// One isolated helper per shell. Its lifetime bounds ConPTY workers, even after "exit".
if(!process.send)process.exit(1)
let pty,finished=false,waiting=0,paused=false
function finish(code,error){
  if(finished)return
  finished=true
  if(!process.connected)process.exit(0)
  process.send({type:'exit',code,error},()=>process.exit(0))
}
function close(){
  if(finished)return
  finished=true
  try{pty?.kill()}finally{setTimeout(()=>process.exit(0),600)}
}
process.on('disconnect',close)
process.on('message',m=>{
  if(finished)return
  try{
    if(m.op==='close'){close();return}
    if(m.op==='start'&&!pty){
      const env={...process.env}
      delete env.ELECTRON_RUN_AS_NODE
      pty=require('node-pty').spawn(m.file,m.args,{name:'xterm-256color',cwd:process.cwd(),env,cols:m.cols,rows:m.rows,useConpty:true})
      pty.onData(text=>{
        if(finished||!process.connected)return
        waiting+=text.length
        if(waiting>256*1024&&!paused){paused=true;pty.pause()}
        process.send({type:'data',text})
      })
      pty.onExit(e=>finish(e.exitCode))
      process.send({type:'ready',pid:pty.pid})
    }else if(pty&&m.op==='input')pty.write(m.text)
    else if(pty&&m.op==='resize')pty.resize(m.cols,m.rows)
    else if(pty&&m.op==='ack'){
      waiting=Math.max(0,waiting-m.n)
      if(paused&&waiting<64*1024){paused=false;pty.resume()}
    }
  }catch{
    try{pty?.kill()}catch{/* already closed */}
    finish(-1,'Terminal Windows tidak merespons. Buka sesi baru.')
  }
})
