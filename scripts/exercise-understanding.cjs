// Where does an everyday sentence end up, in the same order as startChat in main.cjs? Nothing is run or sent.
// node scripts/exercise-understanding.cjs [file.txt] [--show]   rows are "goal | sentence", see understanding-practice.txt
// understanding-exam.txt was written before any rule was changed. Look at its total, do not tune on its sentences.
const fs=require('node:fs')
const webAgent=require('../electron/web-agent.cjs')
const path=require('node:path')
const need=name=>require('../electron/'+name+'.cjs')
const {replyMode,localReplies={}}=need('reply-mode'),{casual}=need('casual')
const toolkit=need('toolkit'),toolLane=need('tool-lane'),fastLane=need('fast-lane'),router=need('smart-router')
const {reminderIntent}=need('reminders'),{routineIntent}=need('routines'),{scheduleIntent}=need('schedule-parse'),{googleIntent}=need('google-work')
const {personalIntent}=need('personal-memory'),{quickIntent,pickApp}=need('quick-actions'),{publishIntent,splitPublish}=need('site-publish')
const {sessionIntent}=need('session-intent'),{requiresApproval,auditText,unscopedAttack}=need('security'),{baseIntent,knowledgeFor}=need('base-brain')
const {planIntent}=need('planner'),{terminalIntent}=need('agent-terminal'),{nativeIntent}=need('native-control'),{visionIntent}=need('visual-control')
const {webIntent}=need('web-task'),{parseRemote}=need('remote-actions'),{workIntent}=need('local-work'),{mcpIntent}=need('phrasing')
const {parseSteps}=need('workspace-tools'),{semantics}=need('brain'),{smallTalk,researchTopic}=need('recipes'),fresh=need('fresh')
const computer=need('computer-agent'),phone=need('phone-agent')
// Programs in the Start menu of the laptop this was written on.
const apps=['Android Studio','AnyDesk','Apache NetBeans IDE 25','AutoHotkey Dash','CapCut','Cisco Packet Tracer','Discord','Excel','File Explorer','Google Chrome','Kalkulator','Kinco DTools','KincoBuilder V8.5En','Microsoft Edge','Microsoft To Do','Notepad','Notepad++','OBS Studio','Obsidian','Oracle VirtualBox','Paint','Postman','PowerPoint','Roblox Studio','Spotify','SQLyog','Steam','Sublime Text','Telegram','TikTok','Visual Studio Code','WhatsApp','Winamp','Word','XAMPP Control Panel','Zoom Workplace','Netflix']
  .map(Name=>({Name,AppID:Name}))
const installed=apps.map(app=>app.Name)
const now=new Date('2026-12-17T09:00:00')
// Taken from main.cjs itself, so the two cannot drift apart.
const interaction=(()=>{
  const lib=path.join(__dirname,'..','electron','local-interaction.cjs')
  if(fs.existsSync(lib))return require(lib).promptNeedsLocalInteraction
  const source=fs.readFileSync(path.join(__dirname,'..','electron','main.cjs'),'utf8')
  return Function(source.slice(source.indexOf('function promptNeedsLocalInteraction'),source.indexOf('function promptNeedsWorkspaceEdits'))+';return promptNeedsLocalInteraction')()
})()
function route(said){
  const text=casual(said)
  if(sessionIntent(text,[]))return {got:'sesi privat'}
  if(auditText(text).fatal)return {got:'ditolak'}
  const reply=replyMode(text)
  if(localReplies[reply])return {got:'obrolan',clarify:reply!=='phoneRam'}
  if(reply)return {got:baseIntent(text)||knowledgeFor(text)?'dasar':'obrolan'}
  const exact=toolkit.parse(text)
  const publish=!exact&&publishIntent(text)
  if(!exact&&!publish){
    if(unscopedAttack(text))return {got:'ditolak'}
    if(splitPublish(text))return {got:'depup'}
    if(reminderIntent(text,{now}))return {got:'pengingat'}
    if(routineIntent(text))return {got:'rutinitas'}
    if(scheduleIntent(text,{now}))return {got:'jadwal'}
    const google=googleIntent(text,now)
    if(google)return {got:'google'}
    const own=personalIntent(text)
    if(own&&own.length!==0)return {got:'ingatan'}
  }
  const phoneGoal=!exact&&!publish&&phone.goal(text)
  const webGoal=!exact&&!publish&&!phoneGoal&&webAgent.goal(text)
  const deck=!exact&&!publish&&!phoneGoal&&!webGoal&&need('presentation-task').match(text)
  const goal=!deck&&!exact&&!publish&&!phoneGoal&&!webGoal&&computer.goal(text,{installed})
  if(!exact&&!publish&&!goal&&!phoneGoal&&!webGoal&&requiresApproval(text))return {got:'kartu approve'}
  if(exact)return {got:exact.id}
  if(publish)return {got:'depup'}
  const device=need('device-context').inventoryIntent(text)
  if(device)return {got:device.device==='phone'?'hp':'jendela',inventory:true}
  const quick=quickIntent(text)
  if(quick&&(quick.op!=='open'||pickApp(quick.name,apps))&&!(quick.op==='screenshot'&&visionIntent(text)))return {got:'aksi cepat',clarify:quick.op==='clarifyVolume'}
  const window=computer.windowIntent(text)
  if(window)return {got:'jendela',clarify:['clarifySize','chooseWindow','confirmMinimize','confirmClose'].includes(window.op)}
  if(deck)return {got:deck.clarify?'obrolan':'presentasi',clarify:!!deck.clarify}
  if(webGoal)return {got:'browser'}
  if(goal)return {got:'komputer'}
  // Like main.cjs: WhatsApp chats without the phone named are read on the laptop when no phone is connected, as here.
  if(phoneGoal?.chats&&!/\b(?:hp|handphone|ponsel|hape|android)\b/i.test(text))return {got:'komputer'}
  if(phoneGoal)return {got:'hp'}
  if(baseIntent(text)||knowledgeFor(text))return {got:'dasar'}
  for(const [name,test] of [['rencana',planIntent],['terminal',terminalIntent],['kontrol Windows',nativeIntent],['lihat layar',visionIntent],['web',t=>webIntent(t,[])],['kontrol lokal',parseRemote]])if(test(text))return {got:name}
  const steps=semantics(text).steps||parseSteps(text)
  if(steps)return {got:'tool lokal',steps}
  if(smallTalk(text,[],'proyek',''))return {got:'obrolan'}
  if(researchTopic(text))return {got:'web'}
  if(workIntent(text,[]))return {got:'browser kerja'}
  if(mcpIntent(text))return {got:'mcp'}
  if(interaction(text))return {got:'runtime Hermes'}
  const looked=!toolLane.sum(text)&&!!fresh.question(text)
  const task={provider:'groq',kind:router.classify(text),text}
  if(fastLane.fits(task)&&!(toolLane.wants(text)&&toolLane.fits(task)))return {got:looked?'web':'obrolan'}
  return {got:'tool',looked,offered:toolLane.choose(text,{agent:true}).map(tool=>tool.id)}
}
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
