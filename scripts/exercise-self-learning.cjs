// Cik Hermes learns by itself in the real app: a corrected sentence is learned while the laptop is idle, used in a new
// chat, shown on the page “Otak”, and gone after it is cancelled. The model is a stand-in and the profile is made up.
// Run: node scripts/smoke-workbench.cjs --learning-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
let idle=0
function prepare(){
  // The five minute timer runs every second here, and the laptop is idle when the test says so.
  const real=global.setInterval
  global.setInterval=(fn,ms,...rest)=>real(fn,ms===300000?1000:ms,...rest)
  const {app,powerMonitor}=require('electron')
  app.whenReady().then(()=>{powerMonitor.getSystemIdleTime=()=>idle})
}
async function run({win,js,until,send,delay}){
  const dir=process.env.CIKHARMES_LOOK_DIR||os.tmpdir()
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(600)
    fs.writeFileSync(path.join(dir,'belajar-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  win.webContents.setBackgroundThrottling(false);win.setPosition(-5000,-5000);win.showInactive();win.setSize(1360,860)
  const view=()=>js('window.hermes.selfLearning()')
  const fresh=async()=>{await js('document.querySelector(".new-chat, .sb-new, [aria-label=\'Chat baru\']").click()');await until(()=>js('!document.querySelector(".message")'),'empty chat')}
  const said='laptopku kok panas banget'
  assert.doesNotMatch(await send(said),/Kondisi laptop/)
  await send('bukan, maksudku cek kondisi laptop')
  await delay(2500);assert.equal((await view()).rows.length,0,'nothing is learned while the person is busy')
  idle=200
  const learned=await until(async()=>{const data=await view();return data.rows.length&&data},'a lesson after idle time')
  idle=0
  assert.deepEqual([learned.rows[0].said,learned.rows[0].means],[said,'cek kondisi laptop'])
  console.log('PASS: learned while idle:',learned.rows[0].said,'→',learned.rows[0].means)
  await fresh()
  assert.match(await send(said+' nih'),/Kondisi laptop/)
  await shot('chat');console.log('PASS: the lesson is used in a new chat')
  assert.match(await send('kalau aku bilang sumpek banget disknya maksudnya cek kondisi laptop'),/mulai sekarang/i)
  assert.match(await send('kalau aku bilang beresin semuanya maksudnya hapus file laporan.docx'),/belum bisa kupelajari/)
  assert.match(await send('apa yang kamu pelajari?'),/sumpek banget[\s\S]*panas banget/)
  await js('document.querySelector(".sb-account").click()');await until(()=>js('!!document.querySelector(".sb-menu")'),'account menu')
  await js('Array.from(document.querySelectorAll(".sb-menu button")).find(b=>b.innerText.includes("Otak Cik Hermes")).click()')
  await until(()=>js('document.querySelectorAll(".brain-study li").length===2'),'two lessons on the page');await delay(3000);await shot('otak')
  await js('Array.from(document.querySelectorAll(".brain-lesson")).find(b=>b.innerText.includes("panas")).click()')
  await until(()=>js('/Dipelajari sendiri/.test(document.querySelector(".brain-detail")?.innerText||"")'),'the lesson is a part of the brain');await delay(2200);await shot('pelajaran')
  await js('document.querySelector(".brain-undo").click()')
  await until(()=>js('document.querySelector(".brain-study details small")?.innerText==="1"'),'cancelled lesson is listed');await shot('dibatalkan')
  const width=await js('(()=>{const s=document.querySelector(".brain-side");return s.scrollWidth<=s.clientWidth})()');assert.equal(width,true,'the side list fits')
  await js('Array.from(document.querySelectorAll(".sb-nav button")).find(b=>b.innerText.trim()==="Chat").click()')
  await until(()=>js('!!document.querySelector(".composer-wrap textarea")'),'back to chat')
  await fresh();assert.doesNotMatch(await send(said),/Kondisi laptop/)
  console.log('PASS: a cancelled lesson is no longer used')
}
module.exports={prepare,run}
