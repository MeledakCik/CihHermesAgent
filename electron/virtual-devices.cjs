// Practice devices on this laptop: an Android emulator from the Android SDK (the one Android Studio uses), and Windows
// Sandbox. Cik Hermes uses what is already installed. The Android SDK may not be shipped inside another app (its licence
// forbids redistribution), so a missing piece is only named, with the place to get it; nothing is downloaded here.
// The emulator runs without a window and from a read-only copy of the device, so the person's own AVD is not changed.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFile,spawn}=require('node:child_process')

const exists=file=>{try{return fs.existsSync(file)}catch{return false}}
function sdkRoots(env=process.env){
  const home=env.USERPROFILE||os.homedir(),local=env.LOCALAPPDATA||path.join(home,'AppData','Local')
  const list=[env.ANDROID_HOME,env.ANDROID_SDK_ROOT,path.join(local,'Android','Sdk'),
    path.join(env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Android','android-sdk'),path.join(home,'Android','Sdk')]
  // Android Studio keeps the SDK folder the person chose in its own settings.
  try{
    const google=path.join(env.APPDATA||path.join(home,'AppData','Roaming'),'Google')
    for(const dir of fs.readdirSync(google).filter(n=>/^AndroidStudio/.test(n)).sort().reverse()){
      try{const m=/androidSdkAbsolutePath" value="([^"]+)"/.exec(fs.readFileSync(path.join(google,dir,'options','android.sdk.path.xml'),'utf8'));if(m)list.splice(2,0,m[1])}catch{}
    }
  }catch{}
  return [...new Set(list.filter(Boolean))]
}
// The first SDK that has an emulator wins; otherwise the first one with adb, so the answer can say what is missing.
function findSdk(env=process.env,has=exists){
  const roots=sdkRoots(env).filter(r=>has(r))
  const full=roots.find(r=>has(path.join(r,'emulator','emulator.exe')))
  const root=full||roots.find(r=>has(path.join(r,'platform-tools','adb.exe')))||roots[0]||''
  return {root,emulator:full?path.join(full,'emulator','emulator.exe'):'',adb:root&&has(path.join(root,'platform-tools','adb.exe'))?path.join(root,'platform-tools','adb.exe'):''}
}
const run=(file,args,opts={})=>new Promise(resolve=>execFile(file,args,{windowsHide:true,timeout:opts.timeout||20000,encoding:'utf8',...opts},(error,stdout,stderr)=>resolve({ok:!error,out:String(stdout||'')+String(stderr||'')})))

// A device name the emulator accepts, and nothing else is passed to it.
const avdName=name=>/^[\w.-]{1,60}$/.test(String(name||''))?String(name):''
const freeGb=()=>Math.round(os.freemem()/2**30*10)/10

async function androidStatus({sdk=findSdk(),exec=run}={}){
  if(!sdk.root)return {ready:false,reason:'Android SDK belum ada di laptop ini. Pasang Android Studio (developer.android.com/studio), lalu buat satu perangkat virtual di Device Manager.',avds:[]}
  if(!sdk.emulator)return {ready:false,sdk:sdk.root,reason:'Android SDK ada di '+sdk.root+', tapi emulatornya belum dipasang. Di Android Studio: SDK Manager → SDK Tools → Android Emulator.',avds:[]}
  const list=await exec(sdk.emulator,['-list-avds'])
  const avds=list.out.split(/\r?\n/).map(s=>s.trim()).filter(s=>avdName(s)&&!/^INFO|^WARNING|^ERROR/.test(s))
  const accel=await exec(sdk.emulator,['-accel-check'])
  const fast=/usable|is installed and usable|accel\s*$/im.test(accel.out)&&!/not usable|disabled/i.test(accel.out)
  const memory=freeGb()
  const reason=!avds.length?'Belum ada perangkat virtual. Buat satu di Android Studio → Device Manager.'
    :!fast?'Akselerasi virtualisasi (WHPX/Hyper-V) belum aktif, jadi emulator akan sangat lambat.'
    :memory<2.5?'RAM kosong tinggal '+memory+' GB. HP virtual butuh sekitar 2,5 GB; tutup game atau aplikasi berat dulu.':''
  return {ready:!reason,reason,sdk:sdk.root,avds,fast,memory}
}

// Starts a device without a window. Resolves with its adb serial once Android has finished starting.
async function startAndroid(name,{sdk=findSdk(),signal,spawnFn=spawn,exec=run,wait=180000,port=5584}={}){
  const avd=avdName(name)
  if(!avd)throw Error('Nama perangkat virtual tidak valid.')
  if(!sdk.emulator||!sdk.adb)throw Error('Emulator Android belum terpasang.')
  const serial='emulator-'+port
  const child=spawnFn(sdk.emulator,['-avd',avd,'-port',String(port),'-no-window','-no-audio','-no-boot-anim','-read-only','-no-snapshot-save','-memory','2048','-gpu','swiftshader_indirect'],
    {windowsHide:true,detached:false,stdio:'ignore'})
  child.on?.('error',()=>{})
  const until=Date.now()+wait
  while(Date.now()<until){
    if(signal?.aborted){child.kill?.();throw Error('Dihentikan.')}
    if(child.exitCode!=null)throw Error('Emulator berhenti sendiri (kode '+child.exitCode+'). Coba buka perangkatnya sekali dari Android Studio.')
    const boot=await exec(sdk.adb,['-s',serial,'shell','getprop sys.boot_completed'],{timeout:8000})
    if(boot.out.trim()==='1')return {serial,child}
    await new Promise(r=>setTimeout(r,3000))
  }
  child.kill?.()
  throw Error('HP virtual belum selesai menyala setelah '+Math.round(wait/1000)+' detik.')
}
async function stopAndroid(serial,{sdk=findSdk(),exec=run}={}){
  if(!/^emulator-\d{4}$/.test(serial))throw Error('Hanya HP virtual yang bisa dimatikan dari sini.')
  return (await exec(sdk.adb,['-s',serial,'emu','kill'])).ok
}

// Windows Sandbox: a throwaway Windows that is wiped when it closes. It comes with Windows 11 Pro, Enterprise and
// Education, and has to be turned on once as a Windows feature (administrator and a restart).
function sandboxStatus({env=process.env,has=exists,edition=os.version?.()||''}={}){
  const exe=path.join(env.SystemRoot||'C:\\Windows','System32','WindowsSandbox.exe')
  if(has(exe))return {ready:true,exe,reason:''}
  if(/home/i.test(edition))return {ready:false,reason:'Windows Sandbox tidak ada di Windows Home.'}
  return {ready:false,reason:'Windows Sandbox belum dinyalakan. Nyalakan sekali lewat “Turn Windows features on or off” → Windows Sandbox (butuh izin administrator dan restart).'}
}
// A sandbox with no network and no shared folders, unless the person picks one to share read-only.
function sandboxConfig({share=''}={}){
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  const folder=share?`<MappedFolders><MappedFolder><HostFolder>${esc(share)}</HostFolder><ReadOnly>true</ReadOnly></MappedFolder></MappedFolders>`:''
  return `<Configuration><Networking>Disable</Networking><ClipboardRedirection>Disable</ClipboardRedirection><PrinterRedirection>Disable</PrinterRedirection><AudioInput>Disable</AudioInput><VideoInput>Disable</VideoInput>${folder}</Configuration>`
}
async function startSandbox({share='',folder=os.tmpdir(),spawnFn=spawn,status=sandboxStatus()}={}){
  if(!status.ready)throw Error(status.reason)
  if(share&&!exists(share))throw Error('Folder yang mau dibagikan tidak ada.')
  const file=path.join(folder,'cik-hermes-sandbox.wsb')
  fs.writeFileSync(file,sandboxConfig({share}))
  spawnFn('explorer.exe',[file],{windowsHide:false,detached:true,stdio:'ignore'}).unref?.()
  return {file}
}

const guide='HP virtual (emulator Android) bisa dipakai seperti HP sungguhan lewat hp_* kalau sudah dinyalakan di Pengaturan → Akun & model → HP. '+
  'Windows Sandbox adalah Windows sekali pakai untuk mencoba installer atau file mencurigakan; isinya hilang saat ditutup, dan Cik Hermes belum bisa mengendalikan isi Sandbox.'

module.exports={sdkRoots,findSdk,androidStatus,startAndroid,stopAndroid,sandboxStatus,sandboxConfig,startSandbox,avdName,guide}
