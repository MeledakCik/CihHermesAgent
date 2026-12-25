// Where does an everyday sentence end up, in the same order as startChat in main.cjs? Nothing is run or sent.
// node scripts/exercise-understanding.cjs [file.txt] [--show]   rows are "goal | sentence", see understanding-practice.txt
// understanding-exam.txt was written before any rule was changed. Look at its total, do not tune on its sentences.
const fs=require('node:fs')
const path=require('node:path')
const check=require('../electron/route-check.cjs')
// Programs in the Start menu of the laptop this was written on.
const apps=['Android Studio','AnyDesk','Apache NetBeans IDE 25','AutoHotkey Dash','CapCut','Cisco Packet Tracer','Discord','Excel','File Explorer','Google Chrome','Kalkulator','Kinco DTools','KincoBuilder V8.5En','Microsoft Edge','Microsoft To Do','Notepad','Notepad++','OBS Studio','Obsidian','Oracle VirtualBox','Paint','Postman','PowerPoint','Roblox Studio','Spotify','SQLyog','Steam','Sublime Text','Telegram','TikTok','Visual Studio Code','WhatsApp','Winamp','Word','XAMPP Control Panel','Zoom Workplace','Netflix']
  .map(Name=>({Name,AppID:Name}))
const now=new Date('2026-12-17T09:00:00')
const route=said=>check.route(said,{apps,now})
// The old local checks answer some requests as well as the tools do.
const same={pengingat:['pengingat.buat'],depup:['situs.terbitkan'],jadwal:['jadwal.buat','jadwal.daftar'],google:[],'git.status':['git.status'],'git.log':['git.log'],'project.scripts':['project.scripts'],'file.list':['files.list'],'shell.run':['cli.check']}
function judge(want,r){
  const wants=want.split('/')
  if(wants.includes(r.got))return 'benar'
  // A conversation may have tools on offer. It only costs tokens.
  if(r.got==='tool')return wants.some(id=>r.offered.includes(id)||r.offered.includes(same[id]?.[0])||id==='web'&&r.looked)?'benar':want==='obrolan'?'boros':'tidak ditawari'
  if(r.steps&&wants.some(id=>(same[id]||[]).some(key=>r.steps.includes(key))))return 'benar'
  if(r.got==='terminal'&&wants.includes('script.run'))return 'benar'
  if(want==='rutinitas'&&r.got==='web')return 'benar'
  return r.got==='obrolan'?'tanpa tool':'salah tempat'
}
const read=file=>fs.readFileSync(file,'utf8').split(/\r?\n/).filter(line=>line&&!line.startsWith('#')).map(line=>{const at=line.indexOf(' | ');return [line.slice(0,at),line.slice(at+3)]})
module.exports={route,judge,read}
if(require.main===module){
  const file=process.argv.slice(2).find(arg=>!arg.startsWith('--'))||path.join(__dirname,'understanding-practice.txt')
  const count={},groups={},rows=read(file)
  for(const [want,text] of rows){
    const r=route(text),verdict=judge(want,r),g=groups[want]??=[0,0]
    count[verdict]=(count[verdict]||0)+1;g[1]++
    if(verdict==='benar'||verdict==='boros')g[0]++
    else if(process.argv.includes('--show'))console.log(verdict.padEnd(14),want,'->',r.steps?r.got+' '+r.steps:r.got+(r.offered?' '+r.offered.slice(0,9).join(','):''),'|',text)
  }
  console.log(Object.entries(groups).filter(([,[a,b]])=>a<b).map(([k,[a,b]])=>k+' '+a+'/'+b).join(' · '))
  console.log((count.benar||0)+(count.boros||0)+' dari '+rows.length+' sampai ke tempat yang benar',JSON.stringify(count))
}
