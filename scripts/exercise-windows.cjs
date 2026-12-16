// Real window list, switching between real apps, and finding words on the real screen. Run: npx electron scripts/exercise-windows.cjs
// Only the form, Calculator and Paint opened here are used. The screen picture stays in memory.
const {app}=require('electron'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {execFileSync,spawn}=require('node:child_process')
const {parseRemote:parse,runRemote}=require('../electron/remote-actions.cjs'),{visionIntent}=require('../electron/visual-control.cjs'),{displayText}=require('../electron/vision.cjs')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const ps=code=>execFileSync('powershell.exe',['-NoProfile','-Command',code],{encoding:'utf8',windowsHide:true}).trim()
const front=()=>ps("Add-Type -Name U -Namespace W -MemberDefinition '[DllImport(\"user32.dll\")] public static extern IntPtr GetForegroundWindow();[DllImport(\"user32.dll\",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,System.Text.StringBuilder s,int n);';$b=New-Object Text.StringBuilder 300;[void][W.U]::GetWindowText([W.U]::GetForegroundWindow(),$b,300);$b.ToString()")
app.whenReady().then(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-jendela-')),exe=path.join(dir,'LatihanForm.exe'),ids=n=>ps('(Get-Process '+n+' -ErrorAction SilentlyContinue).Id -join ","').split(',').filter(Boolean)
  execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+exe,path.join(__dirname,'fixtures','LatihanForm.cs')])
  const busy=['CalculatorApp','mspaint'].filter(n=>ids(n).length),form=spawn(exe,[],{stdio:'ignore'});let ok=0,total=0
  const step=async(text,check)=>{
    total++;let out,good=false
    const ctx={signal:AbortSignal.timeout(60000),agent:true,activity(){},update(){},indicatorReady:async()=>{},point:p=>{ctx.box=p},browser:null,workspace:dir,valid:()=>true}
    try{const r=parse(text),v=r?null:visionIntent(text);out=r?await runRemote(r,ctx):v?.op==='locate'?await displayText(v.label,ctx,v.monitor):'tidak dikenali '+JSON.stringify(v);await wait(500);good=check(out,ctx.box)===true}catch(e){out='ERROR '+e.message}
    if(good)ok++;console.log((good?'OK   ':'GAGAL')+' '+text+'\n      '+String(out).slice(0,300).replace(/\n+/g,' / '))
  }
  try{
    if(!busy.length){spawn('calc.exe',[],{stdio:'ignore'});spawn('mspaint.exe',[],{stdio:'ignore'})}
    await wait(5000)
    await step('aplikasi apa saja yang terbuka',o=>/latihanform/i.test(o)&&(busy.length>0||/kalkulator|calculator/i.test(o)&&/paint/i.test(o)))
    if(!busy.length){
      await step('pindah ke kalkulator',()=>/Kalkulator/.test(front()))
      await step('pindah ke paint',()=>/Paint/.test(front()))
    }
    await step('pindah ke aplikasi latihan form',()=>/Latihan Form/.test(front()))
    await step('cari tulisan Hitung total biaya di layar',o=>!/tidak ditemukan|belum/i.test(o))
    await step('cari tulisan Zebra Ungu Kosmis di layar',o=>/tidak|belum/i.test(o))
  }finally{form.kill();if(!busy.length)for(const n of ['CalculatorApp','mspaint'])for(const id of ids(n))try{ps('Stop-Process -Id '+id+' -Force')}catch{};await wait(400);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:200});console.log('jendela '+ok+' dari '+total);app.exit(0)}
})
