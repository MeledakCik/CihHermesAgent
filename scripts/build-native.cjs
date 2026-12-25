const path=require('node:path')
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
if(process.platform!=='win32')process.exit(0)
const root=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319')
const out=path.resolve(__dirname,'../electron/native')
fs.mkdirSync(out,{recursive:true})
const refs=['System.Web.Extensions','System.Windows.Forms','System.Drawing','System.Management','WPF/System.Speech','WPF/WindowsBase','WPF/UIAutomationClient','WPF/UIAutomationTypes']
for(const file of ['CikControls','CikPractice','CikQuick','CikListen']){
  execFileSync(path.join(root,'csc.exe'),['/nologo','/optimize+','/platform:x64','/codepage:65001',file==='CikPractice'?'/target:winexe':'/target:exe',
    ...refs.map(r=>'/reference:'+path.join(root,r+'.dll')),'/out:'+path.join(out,file+'.exe'),
    path.resolve(__dirname,'../native',file+'.cs'),
    ...(file==='CikControls'?['ChromeDashboard','ChromePage','ComputerAgent','SitePage'].map(name=>path.resolve(__dirname,'../native/'+name+'.cs')):[])],{stdio:'inherit',windowsHide:true})
}
