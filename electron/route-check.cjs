// Where does a sentence end up, in the same order as startChat in main.cjs? Nothing is run or sent. The self-learning
// loop uses it to test a lesson, and scripts/exercise-understanding.cjs to measure understanding.
const need=name=>require('./'+name+'.cjs')
const webAgent=need('web-agent')
const {replyMode,localReplies={}}=need('reply-mode'),{casual}=need('casual')
const toolkit=need('toolkit'),toolLane=need('tool-lane'),fastLane=need('fast-lane'),router=need('smart-router')
const {reminderIntent}=need('reminders'),{routineIntent}=need('routines'),{scheduleIntent}=need('schedule-parse'),{googleIntent}=need('google-work')
const {personalIntent}=need('personal-memory'),{quickIntent,pickApp}=need('quick-actions'),{publishIntent,splitPublish}=need('site-publish')
const {sessionIntent}=need('session-intent'),{requiresApproval,auditText,unscopedAttack}=need('security'),{baseIntent,knowledgeFor}=need('base-brain')
const {planIntent}=need('planner'),{terminalIntent}=need('agent-terminal'),{nativeIntent}=need('native-control'),{visionIntent}=need('visual-control')
const {webIntent}=need('web-task'),{parseRemote}=need('remote-actions'),{workIntent}=need('local-work'),{mcpIntent}=need('phrasing')
const {parseSteps}=need('workspace-tools'),{semantics}=need('brain'),{smallTalk,researchTopic}=need('recipes'),fresh=need('fresh')
const computer=need('computer-agent'),phone=need('phone-agent')
const interaction=need('local-interaction').promptNeedsLocalInteraction
function route(said,{apps=[],now=new Date()}={}){
  const installed=apps.map(app=>app.Name)
  const text=casual(said)
  if(sessionIntent(text,[]))return {got:'sesi privat'}
  if(auditText(text).fatal)return {got:'ditolak'}
  const reply=replyMode(text)
  if(localReplies[reply])return {got:'obrolan',clarify:reply!=='phoneRam'}
  if(reply)return {got:baseIntent(text)||knowledgeFor(text)?'dasar':'obrolan'}
  const exact=toolkit.parse(text)
  const publish=!exact&&publishIntent(text)
  if(!exact&&!publish){
    if(need('guard').escape(text)||unscopedAttack(text))return {got:'ditolak'}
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
  const every=!exact&&!publish&&!phoneGoal&&need('site-survey').goal(text)
  if(every)return {got:every.chrome?'komputer':'browser kerja'}
  const webGoal=!exact&&!publish&&!phoneGoal&&webAgent.goal(text)
  const deck=!exact&&!publish&&!phoneGoal&&!webGoal&&need('presentation-task').match(text)
  const goal=!deck&&!exact&&!publish&&!phoneGoal&&!webGoal&&computer.goal(text,{installed})
  if(!exact&&!publish&&!goal&&!phoneGoal&&!webGoal&&requiresApproval(text))return {got:'kartu approve'}
  if(exact)return {got:exact.id}
  if(publish)return {got:'depup'}
  const device=need('device-context').inventoryIntent(text)
  if(device)return {got:device.device==='phone'?'hp':'jendela',inventory:true}
  const quick=quickIntent(text)
  if(quick&&(quick.op!=='open'||pickApp(quick.name,apps))&&!(quick.op==='screenshot'&&visionIntent(text)))return {got:'aksi cepat',op:quick.op,clarify:quick.op==='clarifyVolume'}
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
module.exports={route}
