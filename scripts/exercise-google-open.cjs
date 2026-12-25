// Opens the real Google and YouTube in Cik Hermes' own browser, each time with a fresh profile, hidden and without sound.
// A scripted stand-in chooses the steps, so no model and no quota is used. Occasional failures only show when repeated.
//   npx electron scripts/exercise-google-open.cjs [rounds]
// CIK_GOOGLE=1 adds Google itself. Keep that to a few rounds: many searches in a row get a robot check on this connection.
const {app,BrowserWindow}=require('electron'),path=require('node:path'),os=require('node:os'),fs=require('node:fs')
const root=process.env.CIK_ROOT||path.join(__dirname,'..'),need=name=>require(path.join(root,'electron',name))
app.commandLine.appendSwitch('mute-audio')
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cik-google-'));app.setPath('userData',temp)
const requests=[
  {say:'buka yt lalu cari lagu montagem vandela lalu jalankan',link:/vandela/i,good:url=>/youtube\.com\/(?:watch|shorts)/.test(url)},
  {say:'buka google lalu cari cuaca bandung',good:(url,text)=>/google\.com\/search/.test(url)&&/cuaca/i.test(text)},
]
// What a model does: search when it only sees a search box, press the first matching result, then answer.
const standin=request=>async({prompt,use,signal})=>{
  let page=prompt
  for(let i=0;i<6;i++){
    signal.throwIfAborted()
    const lines=page.split('\n').filter(l=>/^\[\d+\]/.test(l)),number=l=>Number(/^\[(\d+)\]/.exec(l)[1])
    if(!request.link){if(/Penelusuran|Search/.test(page.slice(0,200)))return {text:'ok'}}
    else{
      if(/\d+:\d+ \/ \d+:\d+|Pause|Jeda/i.test(page)&&/watch/.test(request.now()))return {text:'ok'}
      const hit=lines.find(l=>/tautan/.test(l)&&request.link.test(l));if(hit){page=await use('web.klik',{nomor:number(hit)});if(/watch|shorts/.test(request.now()))return {text:'ok'};continue}
    }
    const box=lines.find(l=>/kolom/.test(l)&&!/=/.test(l))
    page=box?await use('web.ketik',{nomor:number(box),teks:/cari (?:lagu )?(.+?)(?: lalu|$)/.exec(request.say.replace(/^.*?(?=cari)/,''))[1],enter:true}):await use('web.lihat',{})
  }
  throw Error('stand-in: tidak ada jalan')
}
app.whenReady().then(async()=>{
  const {createWorkBrowser}=need('work-browser.cjs'),web=need('web-agent.cjs'),rounds=Number(process.argv.at(-1))||4
  let failed=0
  for(const request of requests.slice(0,process.env.CIK_GOOGLE?2:1))for(let n=1;n<=rounds;n++){
    const browser=createWorkBrowserOnce(createWorkBrowser),win=new BrowserWindow({show:false,width:1200,height:900,frame:false,skipTaskbar:true,focusable:false,opacity:0}),folder=path.join(temp,'p'+n+request.say.length),at=Date.now()
    await browser.panels.control(win,folder,'attach')
    // CIK_SHOWN=1: a see-through window that takes no focus and no mouse, so real input events are tested too.
    if(process.env.CIK_SHOWN){win.setIgnoreMouseEvents(true);win.showInactive();await browser.panels.control(win,folder,'bounds',{x:0,y:0,width:1000,height:800})}
    request.now=()=>browser.current(folder)?.getURL()||''
    const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),45000);let note='',ok=false
    try{
      const goal=web.goal(request.say)
      await web.run({task:goal.task,url:goal.url,watchAds:false,models:[{provider:'groq',label:'Pengganti'}],lane:standin(request),
        ctx:{signal:stop.signal,page:()=>browser.current(folder),open:url=>browser.open(folder,url,stop.signal,()=>{note+=' [ulang]'}),activity(){},emit(){},ask:async()=>false}})
      const text=await browser.current(folder).executeJavaScript('document.body.innerText')
      ok=request.good(request.now(),text)
    }catch(error){note+=' '+error.message}
    clearTimeout(timer)
    if(!ok)failed++
    console.log((ok?'OK    ':'GAGAL ')+n+' '+request.say.slice(0,24)+' '+Math.round((Date.now()-at)/100)/10+' s'+note+' '+request.now().slice(0,90))
    browser.panels.dispose();win.destroy()
  }
  console.log(failed?failed+' gagal':'Semua lolos')
  app.exit(failed?1:0)
})
let made
function createWorkBrowserOnce(make){return made??=make()}
app.on('window-all-closed',()=>{})
