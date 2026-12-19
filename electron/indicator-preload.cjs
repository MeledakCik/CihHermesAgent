const {ipcRenderer}=require('electron')
const names={desktop:'Kontrol desktop',terminal:'Terminal agent',browser:'Browser kerja',practice:'Latihan komputer',tool:'Tool proyek',prepare:'Sesi remote',observe:'Pemeriksaan lokal'}
const glyphs={
  browser:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M2 12H22M12 2Q4 12 12 22Q20 12 12 2',
  terminal:'M4 6l6 6-6 6M12 18h8',
  desktop:'M4 3l16 7-7 3-3 7zM13 13l7 7',
  observe:'M3 5h18v12H3zM8 21h8M12 17v4'
}
const applications=new Map([['chrome','Chrome'],['code','Visual Studio Code'],['notepad','Notepad'],['winword','Word'],['powerpnt','PowerPoint'],['excel','Excel'],['calculatorapp','Kalkulator'],['msedge','Edge']])
let current,start
function tick(){
  if(!start)return
  const elapsed=Math.floor((Date.now()-start)/1000)
  document.getElementById('timer').textContent=[Math.floor(elapsed/60),elapsed%60].map(t=>String(t).padStart(2,'0')).join(':')
}
ipcRenderer.on('indicator:state',(_,state)=>{
  current=state.id
  start=state.start
  tick()
  document.getElementById('glyph').setAttribute('d',glyphs[state.kind]||glyphs.desktop)
  const app=typeof state.targetApp==='string'?state.targetApp.trim().slice(0,60):''
  const mode=applications.get(app.toLowerCase())||app||names[state.kind]||'Kontrol lokal'
  document.getElementById('heading').textContent=state.visual?'Cik Hermes sedang remote':'Cik Hermes · '+mode
  document.getElementById('mode').textContent=state.visual&&(app||['browser','practice'].includes(state.kind))?mode:''
  const label=document.getElementById('activity')
  const activity=app&&state.label.startsWith(app+' · ')?state.label.slice(app.length+3):state.label
  const suffix=app&&[' di ',' jendela ',' '].map(prefix=>prefix+app).find(text=>activity.endsWith(text))
  label.textContent=suffix?activity.slice(0,-suffix.length):activity
  label.title=state.label
  const pause=document.getElementById('pause')
  pause.hidden=!state.pausable
  pause.textContent=state.paused?'Lanjut':'Jeda'
  pause.title=state.paused?'Lanjutkan rencana':'Jeda sebelum langkah berikutnya'
  document.querySelector('main').dataset.paused=String(!!state.paused)
  if(state.paused)document.getElementById('heading').textContent='Jeda di batas langkah'
  pause.onclick=()=>ipcRenderer.send('indicator:pause',state.id,!state.paused)
  const stop=document.getElementById('stop')
  stop.disabled=false
  stop.title=state.hotkey?'Ambil alih dan hentikan remote · Ctrl+Shift+F12':'Hentikan tugas'
  stop.textContent=state.visual?'Ambil alih':'Hentikan'
})
window.addEventListener('DOMContentLoaded',()=>{
  setInterval(tick,1000)
  const button=document.getElementById('stop')
  button.addEventListener('click',()=>ipcRenderer.send('indicator:stop',current))
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.repeat)button.click()
  })
})
