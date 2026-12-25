const path=require('node:path')
const {screen,clipboard,dialog}=require('electron')
const tools=require('./workspace-tools.cjs')
const channel=require('./tool-channel.cjs')
const toolkit=require('./toolkit.cjs')
const {randomUUID}=require('node:crypto')

function workspaceBridge({register,settings,currentSession,window,browser,busy,show,hide,registerRun,endRun,trash,backups}){
  let live
  let queue=Promise.resolve()
  const context=(folder,options={})=>({folder,browser,screen,...options})
  async function serve(rotate=false){
    const session=await currentSession()
    if(rotate)await session.rotate()
    if(!rotate && live?.scope===session.scope)return
    live?.server.close()
    live=null
    const key=await session.capability()
    // The built-in tools for an MCP client. Off until the person allows it, and each write or command is asked in a Windows dialog.
    async function useTool(value,signal){
      const current=await settings(),folder=current.workspacePath
      if(live?.key!==key||(await currentSession()).scope!==session.scope||busy())throw Error()
      if(!await session.allowsMcpTools())throw channel.visible('Nyalakan “Izinkan tool bawaan lewat MCP” di Pengaturan → Training.')
      const id=randomUUID(),ctrl=new AbortController()
      registerRun(id,ctrl)
      const stop=AbortSignal.any([ctrl.signal,signal])
      const still=()=>{stop.throwIfAborted();if(live?.key!==key)throw Error()}
      const ask=async({title,info,detail,button})=>{
        if(detail.length>3000)throw Error('Perubahan terlalu panjang untuk ditinjau. Bagi menjadi beberapa langkah.')
        const {response}=await dialog.showMessageBox(window(),{type:'question',title:'Permintaan tool lewat MCP',message:title,detail:info+'\n\n'+detail,buttons:['Tolak',button],defaultId:0,cancelId:0,noLink:true,signal:stop})
        still()
        return response===1
      }
      try{
        const text=await toolkit.call(value?.id,value?.args,{folder,browser,learning:session,source:'mcp',signal:stop,agent:require('./operator.cjs').enabled(current.mode),ask,trash,backups,
          valid:()=>live?.key===key,off:await session.toolsOff(),timeout:240000,
          revealBrowser:async()=>{if(!browser.panels.attached(folder))await browser.panels.control(window(),folder,'attach')},activity:label=>show(id,'MCP · '+label)})
        still()
        return text
      }catch(error){still();throw channel.visible(error.message)}
      finally{hide(id);endRun(id)}
    }
    const server=await channel.listen(session.scope,key,async({op,value},signal)=>{
      if(op==='use_tool')return useTool(value,signal)
      const folder=(await settings()).workspacePath
      if(live?.key!==key||typeof value!=='string'||value.length>120 || (await currentSession()).scope!==session.scope || busy())throw Error()
      if(op==='find_tools'){
        return JSON.stringify((await session.workflows(value)).map(row=>({id:row.id,...row.tool})))
      }
      if(op!=='run_tool'||!/^[a-f0-9]{64}$/.test(value))throw Error()
      const row=await session.match(value)
      if(!row||row.tool.action!=='workflow'||row.id!==value||busy()||live?.key!==key)throw Error()
      const id=randomUUID()
      const ctrl=new AbortController()
      registerRun(id,ctrl)
      try{
        const result=await tools.workflow(row.tool.steps,context(folder,{learning:session,source:'mcp',signal:AbortSignal.any([ctrl.signal,signal]),activity:label=>show(id,'MCP · '+label)}))
        if(live?.key!==key||(await currentSession()).scope!==session.scope)throw Error()
        await session.used(row.id)
        await session.usage('MCP',0,result.length,true)
        return tools.render(result)
      }catch(error){
        if(!signal.aborted&&!ctrl.signal.aborted)await session.used(row.id,false)
        throw error
      }finally{hide(id);endRun(id)}
    })
    live={scope:session.scope,server,key}
  }
  const refresh=(rotate=false)=>queue=queue.catch(()=>{}).then(()=>serve(rotate))
  register('workspace:browser',async(op,value)=>{
    return browser.panels.control(window(),(await settings()).workspacePath,op,value)
  })
  register('workspace:tools',async(op,value)=>{
    const folder=(await settings()).workspacePath
    const session=await currentSession()
    if(op==='files')return tools.files(folder)
    if(op==='file')return tools.preview(folder,value)
    if(op==='catalog')return {tasks:tools.tasks,saved:(await session.workflows('',200)).map(({id,tool,uses,source})=>({id,...tool,uses,source}))}
    if(op==='rotate'){
      await refresh(true)
      return true
    }
    if(op==='copy'){
      await refresh()
      if(!live || live.scope!==session.scope)throw Error('Buka kembali proyek ini.')
      const config=serverConfig(session)
      config.env.CIKHARMES_TRAINING_KEY=live.key
      clipboard.writeText(JSON.stringify({mcpServers:{'cikharmes-training':config}},null,2))
      return true
    }
    if(busy())throw Error('Tunggu hingga tugas atau sesi privat selesai.')
    if(op==='save'){
      if(!tools.validSteps(value?.steps)||typeof value.trigger!=='string')throw Error('Langkah tidak valid.')
      const saved=await session.propose({action:'workflow',trigger:value.trigger,steps:value.steps},'Pengguna',true)
      return saved
    }
    if(op==='run'){
      const row=value?.id?await session.match(value.id):null
      if(value?.id && (row?.id!==value.id||row?.tool.action!=='workflow'))throw Error('Tool tidak aktif.')
      const steps=row?.tool.steps||tools.parseSteps(String(value?.line||''))
      if(!steps)throw Error('Perintah ini tidak tersedia sebagai tool. Ketik help atau pilih Terminal.')
      try{
        const results=await tools.workflow(steps,context(folder,{learning:session,source:'panel'}))
        if(row)await session.used(row.id)
        else await session.observe(steps).catch(()=>{})
        return {results,steps}
      }catch(error){
        if(row)await session.used(row.id,false)
        throw error
      }
    }
    throw Error('Opsi tidak tersedia.')
  })
  function serverConfig(session){
    return {command:process.execPath,env:{ELECTRON_RUN_AS_NODE:'1'},args:[path.join(__dirname,'training-mcp.cjs'),require('electron').app.getPath('userData'),session.scope]}
  }
  return {refresh,serverConfig}
}
module.exports={workspaceBridge}
