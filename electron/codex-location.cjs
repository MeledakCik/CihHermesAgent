const path=require('node:path')
const fs=require('node:fs')
const {spawnSync}=require('node:child_process')
let cache
// A standalone CLI has no connection to its parent's desktop provisioning service.
function cliEnvironment(env=process.env){
  const child={...env}
  delete child.CODEX_WINDOWS_REGISTERED_CORE
  return child
}
// Explorer does not inherit paths contributed by Codex's own terminal.
function windowsCodex({lookup=spawnSync,exists=fs.existsSync,env=process.env}={}){
  const candidates=String(env.PATH||env.Path||'').split(';')
    .map(s=>s.trim().replace(/^"|"$/g,'')).filter(s=>path.win32.isAbsolute(s)&&!s.startsWith('\\\\'))
  const desktop=[]
  for(const dir of candidates){
    const file=path.win32.join(dir,'codex.exe')
    if(!exists(file))continue
    if(!/\\WindowsApps\\/i.test(file))return file
    desktop.push(file)
  }
  const target=(process.arch==='arm64'?'aarch64':'x86_64')+'-pc-windows-msvc'
  const pkg='codex-win32-'+process.arch
  for(const dir of [env.APPDATA&&path.win32.join(env.APPDATA,'npm'),...candidates].filter(Boolean)){
    const root=path.win32.join(dir,'node_modules','@openai')
    for(const base of ['codex\\node_modules\\@openai\\'+pkg,pkg,'codex']){
      for(const sub of ['bin','codex']){
        const file=path.win32.join(root,base,'vendor',target,sub,'codex.exe')
        if(exists(file))return file
      }
    }
  }
  if(desktop.length)return desktop[0]
  if(cache&&Date.now()-cache.at<(cache.command?3600000:10000)&&(!cache.command||exists(cache.command)))return cache.command
  const powershell=path.win32.join(env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const result=lookup(powershell,['-NoLogo','-NoProfile','-NonInteractive','-Command',
    "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-AppxPackage -Name OpenAI.Codex | Where-Object { $_.PublisherId -eq '2p2nqsd0c76g0' } | Select-Object -First 1 -ExpandProperty InstallLocation"
  ],{encoding:'utf8',windowsHide:true,timeout:5000,maxBuffer:16384})
  const root=String(result.stdout||'').trim()
  if(result.status===0 && /^[a-z]:\\[^"\r\n]+\\OpenAI\.Codex_[\w.]+__2p2nqsd0c76g0$/i.test(root)){
    const command=path.win32.join(root,'app','resources','codex.exe')
    if(exists(command)){cache={command,at:Date.now()};return command}
  }
  cache={command:null,at:Date.now()}
  return null
}
module.exports={windowsCodex,cliEnvironment}
