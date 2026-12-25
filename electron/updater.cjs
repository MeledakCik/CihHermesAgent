// Checks GitHub Releases, downloads in the background and installs on quit or when the person asks.
// The library verifies the SHA-512 of each download, and the publisher once the installer is signed. With verify, the
// download must also carry our own signature before it can be installed, now or when the app closes.
function createUpdater({updater,supported,busy,verify=null,save=async()=>{},notify,report=()=>{},delay=45000,every=6*3600000}){
  let state={status:supported?'idle':'unsupported',version:'',percent:0}
  let timers=[],checking,refused=''
  const set=next=>{state={...state,...next};notify({...state})}
  const version=info=>typeof info?.version==='string'&&/^\d+\.\d+\.\d+$/.test(info.version)?info.version:''
  if(supported){
    updater.autoDownload=true
    updater.autoInstallOnAppQuit=true
    updater.allowDowngrade=false
    updater.allowPrerelease=false
    updater.logger=null
    updater.on('checking-for-update',()=>{if(state.status!=='ready')set({status:'checking'})})
    updater.on('update-not-available',()=>{if(state.status!=='ready')set({status:'current',version:'',percent:0})})
    updater.on('update-available',info=>{if(state.status!=='ready')set({status:'downloading',version:version(info),percent:0})})
    updater.on('download-progress',p=>{
      const percent=Math.max(0,Math.min(100,Math.floor(Number(p?.percent)||0)))
      if(state.status==='downloading'&&percent>=state.percent+5)set({percent})
    })
    updater.on('update-downloaded',info=>{
      if(!verify)return set({status:'ready',version:version(info),percent:100})
      // The library registers its install-on-close right after this event and looks at the switch again when the app closes.
      queueMicrotask(()=>{updater.autoInstallOnAppQuit=false})
      return Promise.resolve().then(()=>verify({file:info?.downloadedFile,version:version(info)})).then(ok=>{
        if(ok){updater.autoInstallOnAppQuit=true;return set({status:'ready',version:version(info),percent:100})}
        refused=version(info)
        report(Object.assign(Error('update signature'),{code:'ERR_UPDATE_SIGNATURE'}))
        set({status:'failed',percent:0})
      // The signature could not be fetched, for example offline. The next check tries again.
      },()=>set({status:'failed',percent:0}))
    })
    updater.on('error',error=>{
      // Being offline or having no release yet is normal. Only a broken download is worth reporting.
      if(state.status==='downloading'||state.status==='ready')report(error)
      if(state.status!=='ready')set({status:'failed',percent:0})
    })
  }
  const check=()=>{
    if(!supported||refused||['downloading','ready'].includes(state.status))return Promise.resolve({...state})
    return checking??=Promise.resolve().then(()=>updater.checkForUpdates()).catch(()=>{if(state.status==='checking')set({status:'failed'})}).then(()=>({...state})).finally(()=>{checking=undefined})
  }
  return {
    state:()=>({...state}),
    check,
    start(){
      if(!supported||timers.length)return
      timers=[setTimeout(check,delay),setInterval(check,every)]
      timers.forEach(t=>t.unref?.())
    },
    stop(){timers.forEach(t=>{clearTimeout(t);clearInterval(t)});timers=[]},
    async install(){
      if(state.status!=='ready')throw Error('Pembaruan belum siap.')
      const blocked=busy()
      if(blocked)throw Error(blocked)
      // Chats are written first, because the installer does not wait for the window to close.
      await save()
      if(busy())throw Error(busy())
      // Silent install, then open the app again.
      updater.quitAndInstall(true,true)
    }
  }
}
module.exports={createUpdater}
