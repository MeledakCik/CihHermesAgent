const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs/promises')
const {execFile}=require('node:child_process')
const {bin}=require('./native-control.cjs')

// Quick Windows actions the person asks for in plain words. They run on this PC only and never reach a model.
const polite=/^(?:(?:hey|hai|halo|oi|ok|oke)\s+)?(?:cik(?:harmes)?[,\s]+)?(?:(?:tolong|coba|bisa|bantu|please|pls|mohon)\s+)*/i
const tail=/(?:\s+(?:dong|donk|ya|yah|yuk|deh|aja|saja|please|pls|sekarang|sih))+$/i
const device='(?:pc|komputer|laptop|windows|layar|screen)'
const percent='(\\d{1,3})\\s*(?:%|persen)?'
function clean(text){
  return String(text||'').trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ').toLowerCase().replace(polite,'').replace(tail,'').trim()
}
const level=value=>Math.max(0,Math.min(100,Number(value)))
const step=value=>value===undefined?10:Math.max(1,Math.min(100,Number(value)))
// A single word such as “next” or “pause” only counts in the mini bar. In a chat it usually means something else.
function quickIntent(text,{loose=false}={}){
  if(typeof text!=='string'||text.length>120||/[\r\n]/.test(text))return null
  const q=clean(text)
  if(!q||!loose&&!q.includes(' '))return null
  const test=(pattern)=>new RegExp('^(?:'+pattern+')$').exec(q)
  const sound='(?:volume|volum|vol|suara)',light='(?:kecerahan(?: layar)?|brightness|cahaya layar)',amount='(?:\\s+'+percent+')?'
  const wifi='(?:wi-?fi|wlan)',media='(?:musik|music|lagu|video|media|spotify)'
  let m
  if((m=test('(?:(?:atur|set|ubah|jadikan|bikin|buat)\\s+)?'+sound+'(?:\\s+(?:ke|jadi|menjadi|di|to))?\\s+'+percent)))return {op:'volume',mode:'set',value:level(m[1])}
  if((m=test('(?:naikkan|naikin|naikan|gedein|gedekan|besarkan|besarin|keraskan|kerasin|tambah|tambahkan|turn up)\\s+'+sound+amount+'|'+sound+'\\s+(?:naik|up|\\+)'+amount)))return {op:'volume',mode:'up',value:step(m[1]??m[2])}
  if((m=test('(?:turunkan|turunin|kecilkan|kecilin|pelankan|pelanin|kurangi|kurangin|turn down)\\s+'+sound+amount+'|'+sound+'\\s+(?:turun|down|-)'+amount)))return {op:'volume',mode:'down',value:step(m[1]??m[2])}
  if(test('(?:mute|bisukan|bisuin|senyapkan|diamkan|matikan suara|matiin suara)(?:\\s+(?:volume|suara|pc|komputer|laptop|windows))?'))return {op:'volume',mode:'mute'}
  if(test('unmute|(?:nyalakan|nyalain|hidupkan|aktifkan) suara|bunyikan(?: lagi)?'))return {op:'volume',mode:'unmute'}
  if(test('(?:(?:cek|check|lihat)\\s+'+sound+'|berapa\\s+'+sound+'|'+sound+'\\s+(?:sekarang\\s+)?berapa)(?:\\s+(?:sekarang|saat ini))?'))return {op:'volume',mode:'get'}
  if((m=test('(?:(?:atur|set|ubah|jadikan)\\s+)?'+light+'(?:\\s+(?:ke|jadi|menjadi|di|to))?\\s+'+percent)))return {op:'brightness',mode:'set',value:level(m[1])}
  if((m=test('(?:(?:naikkan|naikin|tambah|tambahkan)\\s+'+light+'|(?:terangkan|terangin|perterang)\\s+layar|'+light+'\\s+(?:naik|up|\\+))'+amount)))return {op:'brightness',mode:'up',value:step(m[1])}
  if((m=test('(?:(?:turunkan|turunin|kurangi|kurangin)\\s+'+light+'|(?:redupkan|redupin|gelapkan|gelapin)(?:\\s+layar)?|'+light+'\\s+(?:turun|down|-))'+amount)))return {op:'brightness',mode:'down',value:step(m[1])}
  if(test('(?:cek|lihat|berapa)\\s+'+light+'(?:\\s+(?:sekarang|saat ini))?|'+light+'\\s+(?:sekarang\\s+)?berapa'))return {op:'brightness',mode:'get'}
  if(test('(?:matikan|matiin|nonaktifkan|putuskan|turn off)\\s+'+wifi+'|'+wifi+'\\s+(?:off|mati|matikan)'))return {op:'wifi',mode:'off'}
  if(test('(?:nyalakan|nyalain|hidupkan|idupin|aktifkan|turn on)\\s+'+wifi+'|'+wifi+'\\s+(?:on|nyala|nyalakan)'))return {op:'wifi',mode:'on'}
  if(test('(?:cek|check|lihat|status)\\s+'+wifi+'|'+wifi+'\\s+(?:status|apa|nyambung(?: ke (?:mana|apa))?|tersambung(?: ke mana)?|konek(?: ke mana)?)'))return {op:'wifi',mode:'status'}
  if(test('(?:putar|play|lanjutkan|lanjutin|jeda|pause)\\s+'+media+'|play|pause|play\\s*/\\s*pause|play pause|putar\\s*/\\s*jeda'))return {op:'media',key:'play'}
  if(test('(?:stop|hentikan|setop)\\s+'+media))return {op:'media',key:'stop'}
  if(test('(?:next|skip)(?:\\s+'+media+')?|(?:lewati|ganti)\\s+'+media+'|(?:putar\\s+)?'+media+'\\s+(?:berikut(?:nya)?|selanjutnya)'))return {op:'media',key:'next'}
  if(test('(?:previous|prev)(?:\\s+'+media+')?|balik\\s+'+media+'|(?:putar\\s+)?'+media+'\\s+sebelum(?:nya)?'))return {op:'media',key:'previous'}
  if(test('(?:(?:ambil|simpan|tangkap|bikin|buat)\\s+)?(?:screenshot|screen shot|tangkapan layar|cuplikan layar)(?:\\s+(?:layar|desktop|sekarang))*|ss(?:in)?(?:\\s+layar)?'))return {op:'screenshot'}
  if(test('(?:kunci|lock)(?:\\s+'+device+')?'))return {op:'lock'}
  if(test('(?:sleep|tidurkan|tidurin|istirahatkan)(?:\\s+'+device+')?|tidur\\s+'+device))return {op:'sleep'}
  if((m=test('(?:buka|bukain|open|launch)\\s+(?:(?:aplikasi|app|program)\\s+)?(.{2,60})|(?:jalankan|jalanin)\\s+(?:aplikasi|app|program)\\s+(.{2,60})'))){
    const name=(m[1]??m[2]).trim()
    if(/[\\/:*?"<>|]|\.[a-z]{2,}(?:\s|$)|\s(?:di|pada|ke|dan|lalu)\s/.test(name))return null
    if(/^(?:terminal(?: proyek)?|powershell|cmd|browser kerja|tab\b|folder\b|file\b|berkas|proyek|project|chat|sesi|halaman|situs|web\b|link|url|google\b|youtube\b)/.test(name))return null
    return {op:'open',name}
  }
  return null
}
const aliases=new Map([
  ['kalkulator',['kalkulator','calculator']],['calculator',['calculator','kalkulator']],
  ['pengaturan',['pengaturan','settings','setelan']],['settings',['settings','pengaturan','setelan']],['setelan',['setelan','pengaturan','settings']],
  ['chrome',['google chrome']],['vscode',['visual studio code']],['vs code',['visual studio code']],['code',['visual studio code']],
  ['word',['word']],['excel',['excel']],['powerpoint',['powerpoint']],['ppt',['powerpoint']],
  ['explorer',['file explorer','penjelajah file']],['file explorer',['file explorer','penjelajah file']],['penjelajah file',['penjelajah file','file explorer']],
  ['notepad',['notepad']],['catatan',['notepad']],['paint',['paint']],['kamera',['kamera','camera']],['camera',['camera','kamera']],
  ['snipping tool',['snipping tool','alat pemotong']],['alat pemotong',['alat pemotong','snipping tool']],
  ['task manager',['task manager','pengelola tugas']],['pengelola tugas',['pengelola tugas','task manager']],
  ['wa',['whatsapp']],['whatsapp',['whatsapp']],['spotify',['spotify']],['discord',['discord']],['edge',['microsoft edge']],
])
const plain=value=>String(value).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function pickApp(name,apps){
  const wanted=plain(name)
  const names=aliases.get(wanted)||[wanted]
  const usable=apps.filter(app=>app&&typeof app.Name==='string'&&typeof app.AppID==='string'&&!/\b(?:uninstall|hapus instal|copot|readme|help|bantuan|documentation)\b/i.test(app.Name))
  for(const test of [(a,n)=>a===n,(a,n)=>a.startsWith(n+' ')||a.endsWith(' '+n),(a,n)=>a.split(' ').includes(n)||a.startsWith(n)]){
    const found=usable.filter(app=>names.some(n=>test(plain(app.Name),n))).sort((a,b)=>a.Name.length-b.Name.length)
    if(found.length)return found[0]
  }
  return null
}
function run(file,args,timeout=8000){
  return new Promise((resolve,reject)=>execFile(file,args,{windowsHide:true,timeout,maxBuffer:4*1024*1024},(error,stdout)=>{
    if(error&&!stdout)return reject(error)
    resolve(String(stdout||''))
  }))
}
const powershell=script=>run(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],15000)
async function native(args){
  const out=await run(bin('CikQuick'),args)
  let data
  try{data=JSON.parse(out)}catch{throw Error('Aksi Windows tidak memberi jawaban.')}
  return data
}
const radio=state=>`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Wait($op,[type]$t){$task=$asTask.MakeGenericMethod($t).Invoke($null,@($op));$task.Wait(-1)|Out-Null;$task.Result}
[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime]|Out-Null
$access=Wait ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
$radios=Wait ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
$wifi=$radios|?{$_.Kind -eq 'WiFi'}|Select-Object -First 1
$result=''
if($wifi -and '${state}' -ne ''){$result="$(Wait ($wifi.SetStateAsync('${state}')) ([Windows.Devices.Radios.RadioAccessStatus]))"}
@{access="$access";found=[bool]$wifi;state="$($wifi.State)";result=$result}|ConvertTo-Json -Compress`
async function network(){
  const out=await run(path.join(process.env.SystemRoot||'C:\\Windows','System32','netsh.exe'),['wlan','show','interfaces']).catch(()=>'')
  const name=/^\s*SSID\s*:\s*(.+)$/m.exec(out)?.[1]?.trim()
  return name&&name.length<=64?name.replace(/[*_`[\]]/g,''):''
}
let appCache
async function startApps(list){
  if(list)return list()
  if(appCache&&Date.now()-appCache.at<10*60*1000)return appCache.apps
  const out=await powershell('[Console]::OutputEncoding=[Text.Encoding]::UTF8;Get-StartApps|Select-Object Name,AppID|ConvertTo-Json -Compress')
  let apps=JSON.parse(out.trim()||'[]')
  if(!Array.isArray(apps))apps=[apps]
  appCache={at:Date.now(),apps}
  return apps
}
function stamp(date=new Date()){
  const two=n=>String(n).padStart(2,'0')
  return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+' '+two(date.getHours())+'.'+two(date.getMinutes())+'.'+two(date.getSeconds())
}
// Returns the reply text, or null when the request turned out not to be a quick action (an app that is not installed).
async function runQuick(action,options={}){
  const call=options.native||native
  if(process.platform!=='win32'&&!options.native)throw Error('Aksi cepat hanya tersedia di Windows.')
  if(action.op==='volume'){
    const data=await call(['volume',action.mode,...(action.value!==undefined?[String(action.value)]:[])])
    if(!data.ok)throw Error('Volume tidak dapat diatur. Pastikan ada speaker atau headset yang aktif.')
    if(action.mode==='mute')return 'Suara dibisukan. Bilang “nyalakan suara” untuk menyalakannya lagi.'
    if(action.mode==='unmute')return 'Suara menyala lagi, volume '+data.level+'%.'
    if(action.mode==='get')return 'Volume sekarang '+data.level+'%'+(data.muted?' (sedang dibisukan).':'.')
    return 'Volume sekarang '+data.level+'%.'
  }
  if(action.op==='brightness'){
    const data=await call(['brightness',action.mode,...(action.value!==undefined?[String(action.value)]:[])])
    if(!data.ok)throw Error(data.error==='unsupported'?'Kecerahan layar ini tidak bisa diatur dari Windows. Biasanya hanya layar laptop yang bisa. Pakai tombol di monitor.':'Kecerahan tidak dapat diatur.')
    return (action.mode==='get'?'Kecerahan layar sekarang ':'Kecerahan layar sekarang ')+data.level+'%.'
  }
  if(action.op==='media'){
    const data=await call(['media',action.key])
    if(!data.ok)throw Error('Tombol media tidak terkirim.')
    return {play:'Tombol putar/jeda dikirim ke pemutar musik yang aktif.',next:'Lanjut ke lagu berikutnya.',previous:'Kembali ke lagu sebelumnya.',stop:'Pemutar musik dihentikan.'}[action.key]
  }
  if(action.op==='lock'){
    const data=await call(['lock'])
    if(!data.ok)throw Error('PC tidak dapat dikunci.')
    return 'PC dikunci.'
  }
  if(action.op==='sleep'){
    // Give the reply a moment to show before Windows goes to sleep.
    setTimeout(()=>void call(['sleep']).catch(()=>{}),options.sleepDelay??1500).unref?.()
    return 'PC akan tidur sebentar lagi.'
  }
  if(action.op==='screenshot'){
    const folder=options.folder||path.join(os.homedir(),'Pictures','Screenshots')
    await fs.mkdir(folder,{recursive:true})
    const file=path.join(folder,'Cik Hermes '+stamp()+'.png')
    await options.beforeCapture?.()
    const data=await call(['screenshot',file]).finally(()=>options.afterCapture?.())
    if(!data.ok)throw Error('Screenshot gagal disimpan.')
    options.saved?.(file)
    return 'Screenshot disimpan di Pictures\\Screenshots sebagai “'+path.basename(file)+'”. Hanya tersimpan di PC ini.'
  }
  if(action.op==='wifi'){
    const script=options.powershell||powershell
    const out=await script(radio(action.mode==='on'?'On':action.mode==='off'?'Off':''))
    let data
    try{data=JSON.parse(String(out).trim())}catch{throw Error('Status Wi-Fi tidak terbaca.')}
    if(!data.found)throw Error('PC ini tidak punya Wi-Fi yang bisa diatur.')
    if(data.access!=='Allowed'||data.result&&data.result!=='Allowed')throw Error('Windows menolak mengubah Wi-Fi. Buka Pengaturan → Privasi → Radio lalu izinkan aplikasi desktop.')
    if(action.mode==='off')return 'Wi-Fi dimatikan. Bilang “nyalakan wifi” untuk menyalakannya lagi.'
    if(action.mode==='on')return 'Wi-Fi dinyalakan. Windows akan tersambung ke jaringan yang biasa dipakai.'
    if(data.state!=='On')return 'Wi-Fi sedang mati.'
    const ssid=await (options.network||network)()
    return ssid?'Wi-Fi menyala dan tersambung ke **'+ssid+'**.':'Wi-Fi menyala tapi belum tersambung ke jaringan.'
  }
  if(action.op==='open'){
    const app=pickApp(action.name,await startApps(options.apps))
    if(!app)return null
    if(!/^[^"<>|\r\n]{1,300}$/.test(app.AppID)||/^[-/]/.test(app.AppID))throw Error('Aplikasi ini tidak dapat dibuka dari sini.')
    await (options.launch||(id=>run(path.join(process.env.SystemRoot||'C:\\Windows','explorer.exe'),['shell:AppsFolder\\'+id]).catch(()=>'')))(app.AppID)
    return 'Membuka **'+app.Name.replace(/[*_`[\]]/g,'')+'**.'
  }
  return null
}
module.exports={quickIntent,runQuick,pickApp,clean}
