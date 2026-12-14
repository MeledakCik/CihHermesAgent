const path=require('node:path')
const {BrowserWindow}=require('electron')
const {setTimeout:delay}=require('node:timers/promises')
const {exercises}=require('./practice-plan.cjs')
const {dashboardIndex,readBlock}=require('./dashboard.cjs')

// The renderer is a local fixture. Never send OS-wide input or load an address from the exercise.
async function practiceComputer(ids,signal,activity,mark){
  signal.throwIfAborted()
  const win=new BrowserWindow({width:568,height:450,resizable:false,autoHideMenuBar:true,
    webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true},backgroundColor:'#141922'})
  const wc=win.webContents
  wc.setWindowOpenHandler(()=>({action:'deny'}))
  wc.on('will-navigate',e=>e.preventDefault())
  const close=()=>{if(!win.isDestroyed())win.destroy()}
  signal.addEventListener('abort',close,{once:true})
  const check=()=>{
    signal.throwIfAborted()
    if(win.isDestroyed())throw Error('Latihan dihentikan.')
  }
  const js=code=>{check();return wc.executeJavaScript(code)}
  const wait=async(read,reason='timeout')=>{
    const until=Date.now()+3200
    do{
      const found=await read()
      if(found)return found
      await delay(40,undefined,{signal})
    }while(Date.now()<until)
    throw Error(reason)
  }
  const point=label=>js('('+locate.toString()+')('+JSON.stringify(label)+')')
  const button=async label=>{
    const pos=await wait(()=>point(label),'control')
    const area=win.getContentBounds()
    mark?.({x:area.x+pos.x,y:area.y+pos.y})
    wc.sendInputEvent({type:'mouseMove',...pos})
    await delay(210,undefined,{signal})
    const end=await point(label)
    if(!end||pos.x!==end.x||pos.y!==end.y)throw Error('control')
    for(const type of ['mouseDown','mouseUp'])wc.sendInputEvent({type,button:'left',clickCount:1,...pos})
  }
  const output=value=>wait(()=>js('document.querySelector("output")?.textContent==='+JSON.stringify(value)),'state')
  const read=()=>wc.executeJavaScriptInIsolatedWorld(1001,[{code:'('+readBlock.toString()+')()'}])
  async function run(id){
    if(id==='note'){
      await button('Pilih dokumen')
      await wait(()=>js('document.activeElement.matches("input:not(:disabled)")'),'control')
      await wc.insertText('Latihan selesai')
      await button('Simpan catatan')
      await output('Catatan tersimpan')
    }else if(id==='tabs'){
      const urls=await js('Array.from(document.querySelectorAll("main button"),b=>b.innerText)')
      const target=dashboardIndex(urls)
      if(target<0)throw Error('state')
      await button(urls[target])
      await output('Dashboard dipilih')
    }else if(id==='timeline'){
      await button('Semua aktivitas')
      const state=await wait(async()=>{const s=await read();return s!=='pending'&&s})
      if(state.state!=='events'||state.entries.length!==1||state.entries[0]!=='Laporan praktikum')throw Error('state')
    }else if(id==='retry'){
      await button('Coba lagi')
      await wait(async()=>await read()==='empty','state')
    }else throw Error('state')
  }
  try{
    await win.loadFile(path.join(__dirname,'computer-practice.html'))
    win.focus();wc.focus()
    const results=[]
    for(const [index,id] of ids.entries()){
      check()
      const item=exercises.find(e=>e.id===id)
      const start=Date.now()
      activity('Latihan '+(index+1)+'/'+ids.length+' · '+item.title)
      try{
        await js('window.startExercise('+JSON.stringify(item)+','+index+','+ids.length+')')
        await run(id)
        results.push({id,ok:true,ms:Date.now()-start})
      }catch(error){
        check()
        const reason=['state','control','timeout'].includes(error.message)?error.message:'window'
        results.push({id,ok:false,ms:Date.now()-start,reason})
      }
      await delay(200,undefined,{signal})
    }
    check()
    return results
  }catch(error){check();throw error}
  finally{signal.removeEventListener('abort',close);close()}
}
function locate(label){
  const matches=Array.from(document.querySelectorAll('button:not(:disabled)')).filter(el=>
    (el.getAttribute('aria-label')||el.innerText).trim()===label && el.getClientRects().length)
  if(matches.length!==1)return null
  const b=matches[0],r=b.getBoundingClientRect()
  const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2)
  return b.contains(document.elementFromPoint(x,y))?{x,y}:null
}
module.exports={practiceComputer}
