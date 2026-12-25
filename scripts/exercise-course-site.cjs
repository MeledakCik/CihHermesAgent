// Checks all tasks of a made-up course site in a real browser. Nothing of the person's own is opened.
//   npx electron scripts/exercise-course-site.cjs            Cik Hermes' own browser, hidden
//   node scripts/exercise-course-site.cjs chrome             a separate Chrome with an empty profile. Its window comes
//                                                           forward for moments, so it waits until nobody is typing
//                                                           (one minute, or the number of minutes given).
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const survey=require('../electron/site-survey.cjs'),site=require('./fixtures/course-site.cjs')
const {setTimeout:delay}=require('node:timers/promises')
let signal

async function check(s,pages,name){
  const at=Date.now(),cards=[]
  const result=await survey.run({pages,ctx:{signal,ask:async card=>{cards.push(card.title);return true}}})
  const want=s.courses.flatMap(c=>[...c.assign,...c.quiz].map(a=>c.name+' | '+a.title+' | '+a.due+' | '+a.done)).sort()
  const got=result.found.tasks.map(t=>t.course+' | '+t.name+' | '+(t.due?site.date(t.due,0,t.due.getHours(),t.due.getMinutes()):'-')+' | '+(t.done===true)).sort()
  assert.deepEqual(got,want);assert.deepEqual(result.found.unread,[]);assert.deepEqual(s.forbidden,[]);assert.equal(cards.length,1)
  console.log(result.text+'\n\nPASS '+name+': '+got.length+' tugas dan kuis dari '+s.courses.length+' mata kuliah, '+s.hits.length+' halaman, '+((Date.now()-at)/1000).toFixed(0)+' s')
}
const idle=()=>Number(execFileSync('powershell',['-NoProfile','-Command',"Add-Type 'using System;using System.Runtime.InteropServices;public class I{[StructLayout(LayoutKind.Sequential)]struct L{public uint s,t;}[DllImport(\"user32.dll\")]static extern bool GetLastInputInfo(ref L l);public static uint Ms(){var l=new L();l.s=8;GetLastInputInfo(ref l);return (uint)Environment.TickCount-l.t;}}';[I]::Ms()"],{encoding:'utf8'}))
async function chrome(){
  let quiet=0
  const patience=Number(process.argv.find(a=>/^\d+$/.test(a))||1)*60000
  for(const from=Date.now();(quiet=idle())<45000&&Date.now()-from<patience;)await delay(5000)
  if(quiet<45000){console.log('SKIP: laptop sedang dipakai');process.exitCode=2;return}
  start();const s=await site.start(),c=await require('./fixtures/spare-chrome.cjs').open(s.origin+'/my/')
  try{await check(s,survey.chromePages({link:c.link,signal}),'Chrome')}finally{await c.close();s.close()}
}
async function own(){
  const {app,BrowserWindow}=require('electron')
  await app.whenReady()
  start();const s=await site.start(),win=new BrowserWindow({show:false,width:900,height:700,webPreferences:{sandbox:true,contextIsolation:true,offscreen:true}})
  try{await win.loadURL(s.origin+'/my/');await check(s,survey.browserPages({page:()=>win.webContents,signal}),'Browser kerja')}
  catch(error){console.error('FAIL',error);process.exitCode=1}finally{s.close();app.exit(process.exitCode||0)}
}
const start=()=>{signal=AbortSignal.timeout(110000)}
if(process.argv.includes('chrome'))chrome().catch(error=>{console.error('FAIL',error);process.exitCode=1})
else own()
