// GitHub Copilot through GitHub's own Copilot CLI (`copilot -p`), signed in with `copilot login`.
// Cik Hermes never reads the CLI's login. An npm install only has a .cmd shim, and a .cmd needs cmd.exe,
// which would parse the prompt as a command line, so the package's script is started with Node instead.
const path=require('node:path')
const fs=require('node:fs')
const {spawnSync}=require('node:child_process')

function where(name,lookup=spawnSync){
  const result=lookup(process.platform==='win32'?'where.exe':'which',[name],{encoding:'utf8',windowsHide:true,timeout:5000})
  return result.status===0?String(result.stdout||'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean):[]
}
function locate({lookup=spawnSync,exists=fs.existsSync,read=fs.readFileSync}={}){
  const found=where('copilot',lookup)
  const exe=found.find(file=>/\.exe$/i.test(file)||(process.platform!=='win32'&&!/\.(cmd|bat|ps1)$/i.test(file)))
  if(exe)return {command:exe,prefix:[]}
  for(const shim of found.filter(file=>/\.cmd$/i.test(file))){
    const root=path.join(path.dirname(shim),'node_modules','@github','copilot')
    let bin
    try{
      const pkg=JSON.parse(read(path.join(root,'package.json'),'utf8'))
      bin=typeof pkg.bin==='string'?pkg.bin:pkg.bin?.copilot
    }catch{continue}
    const script=bin&&path.resolve(root,bin)
    if(!script||!script.startsWith(root+path.sep)||!exists(script))continue
    const node=where('node',lookup).find(file=>/node(\.exe)?$/i.test(file))
    return node?{command:node,prefix:[script]}:{command:process.execPath,prefix:[script],env:{ELECTRON_RUN_AS_NODE:'1'}}
  }
  return null
}
// Plan mode reads only. Agent mode may edit files in the project, but never runs shell commands,
// because Copilot CLI has no sandbox like Codex's.
function args({prompt,mode='plan',model='',isolated=false}){
  const list=['-p',prompt,'-s','--no-ask-user','--output-format=text','--deny-tool=shell']
  if(isolated||mode!=='agent')list.push('--deny-tool=write')
  else list.push('--allow-tool=write')
  if(model)list.push('--model='+model)
  return list
}
// The Windows command line holds 32,767 characters; longer prompts keep their end, where the request is.
const fit=(text,max=24000)=>text.length<=max?text:'[Konteks awal dipotong]\n'+text.slice(-max)
module.exports={locate,args,fit}
