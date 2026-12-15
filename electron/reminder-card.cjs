const {execFile}=require('node:child_process')
const path=require('node:path')
const {BrowserWindow,screen,shell}=require('electron')
const escape=text=>String(text).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const HOST='https://pengingat.invalid/'

// "Do not disturb" sends notifications silently to the notification centre, and an alarm would be missed.
// Windows has no public call for this switch, so an answer that cannot be read counts as switched on.
const script=`Add-Type -Name Q -Namespace N -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtQueryWnfStateData(ref ulong a, IntPtr b, IntPtr c, out uint d, byte[] e, ref uint f);'
$n=[uint64]0x0D83063EA3BF1C75;$c=0;$b=New-Object byte[] 4;$l=[uint32]4
if([N.Q]::NtQueryWnfStateData([ref]$n,[IntPtr]::Zero,[IntPtr]::Zero,[ref]$c,$b,[ref]$l) -eq 0){'mode='+$b[0]}`
const shell32=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
const hushed=()=>new Promise(resolve=>execFile(shell32,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:8000},(error,out)=>resolve(error||!/^mode=0\b/m.test(String(out)))))

const page=rows=>`<!doctype html><html lang="id"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Pengingat Cik Hermes</title><style>
*{box-sizing:border-box}body{margin:0;background:#1c1f24;color:#eef1f5;font:14px "Segoe UI Variable Text","Segoe UI",sans-serif;border:1px solid #3a404b;height:100vh;overflow:auto}
section{padding:16px 18px}section+section{border-top:1px solid #30353f}b{display:block;font-size:16px;font-weight:600;overflow-wrap:anywhere}p{margin:3px 0 13px;color:#aab2bf}
nav{display:flex;gap:8px}a{flex:1;padding:8px;border-radius:6px;text-align:center;text-decoration:none;color:#eef1f5;background:#323843}a:hover{background:#3d4451}a.main{background:#2f6fd0}a.main:hover{background:#3b7de0}a:focus-visible{outline:2px solid #9cc4ff;outline-offset:2px}
</style>${rows.map(row=>`<section><b>${escape(row.title)}</b><p>${escape(row.note)}</p><nav><a href="${HOST}snooze/${row.id}">Tunda 10 menit</a><a class="main" href="${HOST}done/${row.id}">Selesai</a></nav></section>`).join('')}</html>`

// A small card in the corner that stays until a button is pressed. Scripts are off: buttons are links that never load.
function createCard({act}){
  const rows=new Map()
  let win,ringing
  const quiet=()=>{clearInterval(ringing);ringing=null}
  function draw(){
    if(!rows.size){quiet();if(win&&!win.isDestroyed())win.destroy();win=null;return}
    const fresh=!win||win.isDestroyed()
    if(fresh){
      win=new BrowserWindow({width:360,height:124,show:false,frame:false,resizable:false,minimizable:false,maximizable:false,fullscreenable:false,skipTaskbar:true,alwaysOnTop:true,
        backgroundColor:'#1c1f24',title:'Pengingat Cik Hermes',webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,javascript:false,partition:'pengingat'}})
      win.setMenu(null)
      win.setAlwaysOnTop(true,'pop-up-menu')
      win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
      win.webContents.on('will-navigate',(event,url)=>{
        event.preventDefault()
        const hit=url.startsWith(HOST)&&/^(snooze|done)\/([0-9a-f-]{36})$/i.exec(url.slice(HOST.length))
        if(hit&&rows.has(hit[2]))act(hit[1],hit[2])
      })
      win.on('closed',()=>{quiet();rows.clear();win=null})
    }
    const area=screen.getPrimaryDisplay().workArea,height=Math.min(124*rows.size,area.height-32)
    win.setBounds({x:area.x+area.width-376,y:area.y+area.height-height-16,width:360,height})
    win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(page([...rows.values()]))).catch(()=>{})
    // The person may be typing somewhere else, so the card does not take the keyboard.
    if(fresh)win.once('ready-to-show',()=>win?.showInactive())
  }
  return {
    show(row){
      rows.set(row.id,row);draw();shell.beep()
      if(row.loud&&!ringing){let left=15;ringing=setInterval(()=>{shell.beep();if(--left<=0)quiet()},2000)}
    },
    remove(id){if(rows.delete(id))draw()},
    dispose(){rows.clear();draw()},
  }
}
module.exports={createCard,hushed}
