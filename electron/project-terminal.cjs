const path=require('node:path')
const fs=require('node:fs')
const {fork}=require('node:child_process')

// This channel is exclusive to the first-party workbench. No tool or chat accepts terminal input.
function shellSpec(shell,root=process.env.SystemRoot){
  const system=path.join(root,'System32')
  if(shell==='powershell')return [path.join(system,'WindowsPowerShell','v1.0','powershell.exe'),['-NoLogo']]
  if(shell==='cmd')return [path.join(system,'cmd.exe'),['/D']]
  throw Error('Shell tidak tersedia.')
}
function availableShells(root=process.env.SystemRoot,stat=fs.statSync){
  if(!root||!path.win32.isAbsolute(root))return []
  return ['powershell','cmd'].filter(shell=>{
    try{return stat(shellSpec(shell,root)[0],{throwIfNoEntry:false})?.isFile()===true}catch{return false}
  })
}
function terminalEnv(source,codex){
  const env={}
  for(const [name,value] of Object.entries(source)){
    if(/^(?:CIKHARMES_|CIK_|VITE_|ELECTRON_|NODE_OPTIONS$|NODE_PATH$|SUPABASE_|TURSO_|VERCEL_|AWS_(?:ACCESS_KEY_ID|SECRET_ACCESS_KEY)|(?:DIRECT_URL|DATABASE_URL|POSTGRES_URL|REDIS_URL)$|.*(?:_API_KEY|_SECRET|_TOKEN|_PASSWORD|_PRIVATE_KEY|_CREDENTIALS|_CONNECTION_STRING)$)/i.test(name))continue
    env[name]=value
  }
  // Explorer and a Start menu launch may not include the installed Codex CLI.
  if(codex){
    const key=Object.keys(env).find(k=>k.toLowerCase()==='path')||'Path'
    const dir=path.win32.dirname(codex)
    const dirs=(env[key]||'').split(';').filter(Boolean)
    if(path.win32.isAbsolute(dir)&&!dirs.some(d=>d.toLowerCase()===dir.toLowerCase()))env[key]=[...dirs,dir].join(';')
  }
  return {...env,TERM:'xterm-256color',COLORTERM:'truecolor',TERM_PROGRAM:'CikHarmes'}
}
function dimensions(cols,rows){
  return {cols:Number.isInteger(cols)?Math.min(500,Math.max(10,cols)):80,rows:Number.isInteger(rows)?Math.min(240,Math.max(2,rows)):25}
}
function createTerminals({workspace,sessionBusy,send}){
  const sessions=new Map()
  function close(id){
    const row=sessions.get(id)
    if(!row)return
    sessions.delete(id)
    if(row.child.connected)row.child.send({op:'close'},()=>{})
    const timer=setTimeout(()=>{if(row.child.exitCode===null)row.child.kill()},3500)
    timer.unref()
    row.child.once('exit',()=>clearTimeout(timer))
  }
  function reset(){
    for(const id of sessions.keys())close(id)
  }
  function control(op,id,params={}){
    if(typeof id!=='string'||!/^[0-9a-f-]{36}$/.test(id))throw Error('ID terminal tidak valid.')
    const row=sessions.get(id)
    if(op==='open'){
      if(process.platform!=='win32')throw Error('Terminal ini memerlukan Windows.')
      if(row||sessions.size>=8)throw Error('Tutup salah satu sesi terminal sebelum membuka sesi baru.')
      if(sessionBusy())throw Error('Tutup sesi privat terlebih dahulu.')
      const folder=workspace()
      if(!folder||folder!==params.folder||!fs.statSync(folder,{throwIfNoEntry:false})?.isDirectory())throw Error('Buka kembali folder proyek yang aktif.')
      const [file,args]=shellSpec(params.shell)
      if(!availableShells().includes(params.shell))throw Error('Shell tidak ditemukan di Windows. Pilih shell lain.')
      const host=path.join(__dirname.replace(/app\.asar(?=[\\/]|$)/,'app.asar.unpacked'),'terminal-host.cjs')
      const codex=require('./codex-location.cjs').windowsCodex()
      const child=fork(host,[],{cwd:folder,windowsHide:true,stdio:['ignore','ignore','ignore','ipc'],
        execArgv:[],env:{...terminalEnv(process.env,codex),ELECTRON_RUN_AS_NODE:'1'}})
      sessions.set(id,{folder,child})
      const finish=(code,error)=>{
        if(sessions.get(id)?.child!==child)return
        sessions.delete(id)
        send({id,type:'exit',code,error})
      }
      child.on('message',m=>{
        if(sessions.get(id)?.child!==child)return
        if(m.type==='exit')finish(m.code,m.error)
        else if(m.type==='data'||m.type==='ready')send({...m,id})
      })
      child.once('error',()=>finish(-1,'Proses terminal gagal dimulai.'))
      child.once('exit',code=>finish(code??-1,'Koneksi terminal terputus.'))
      child.send({op:'start',file,args,...dimensions(params.cols,params.rows)})
      return
    }
    if(!row)return
    if(op==='close')return close(id)
    if(!row.child.connected)return
    if(op==='ack'&&Number.isSafeInteger(params)&&params>0&&params<=1048576)row.child.send({op,n:params})
    if(row.folder!==workspace())return
    if(op==='resize')row.child.send({op,...dimensions(params.cols,params.rows)})
    if(op==='input'&&!sessionBusy()&&typeof params==='string'&&params.length<=65536)row.child.send({op,text:params})
  }
  return {control,reset,count:()=>sessions.size}
}
module.exports={createTerminals,shellSpec,terminalEnv,dimensions,availableShells}
