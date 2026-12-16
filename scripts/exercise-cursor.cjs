// The real edge glow and cursor over a real practice window. Run: npx electron scripts/exercise-cursor.cjs [folder for pictures]
// Only this script's own windows are pictured, never the person's screen.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {execFileSync,spawn}=require('node:child_process'),{app,BrowserWindow,desktopCapturer,screen}=require('electron')
const wait=ms=>new Promise(r=>setTimeout(r,ms)),out=process.argv.slice(2).find(a=>!a.startsWith('-')&&!a.endsWith('.cjs'))
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'cik-kursor-')))
app.whenReady().then(async()=>{
  const {createRemoteIndicator}=require('../electron/remote-indicator.cjs'),agent=require('../electron/computer-agent.cjs')
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-form-')),exe=path.join(dir,'LatihanForm.exe')
  execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+exe,path.join(__dirname,'fixtures','LatihanForm.cs')])
  let seen='';const form=spawn(exe,[],{stdio:['ignore','pipe','ignore']});form.stdout.on('data',d=>{seen+=d});await wait(1800)
  const session=createRemoteIndicator(()=>{}),mouse=screen.getCursorScreenPoint(),goals=[]
  let moved=0
  try{
    session.show('uji','Menyiapkan','desktop','LatihanForm');await session.ready('uji')
    const layer=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kursor remote Cik Hermes'),js=code=>layer.webContents.executeJavaScript(code)
    const where=()=>js('(()=>{const m=new DOMMatrix(getComputedStyle(document.querySelector("#pointer")).transform);return {x:m.e,y:m.f,c:document.querySelector("#pointer").className}})()')
    let recording=true,n=0;const times=[],trail=[]
    const film=(async()=>{while(recording){
      const p=await where();trail.push(p)
      if(out){const at=Date.now(),img=await layer.webContents.capturePage();fs.writeFileSync(path.join(out,'lapis-'+String(n).padStart(4,'0')+'.png'),img.resize({width:960}).toPNG());times.push({at,n:n++})}
      await wait(out?25:16)
    }})()
    const still=async name=>{if(!out)return;const s=(await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:1920,height:1200}})).find(w=>/Data Warga/.test(w.name));if(s)fs.writeFileSync(path.join(out,'form-'+name+'.png'),s.thumbnail.toPNG());times.push({at:Date.now(),form:name})}
    const ctx={signal:AbortSignal.timeout(90000),valid:()=>true,activity(){},emit(){},open:async()=>true,ask:async()=>true,indicatorReady:()=>session.ready('uji'),press:()=>session.press('uji'),
      point:(p,physical)=>{goals.push(p);return session.point('uji',p,physical)}}
    await still('0');let i=0
    await agent.run({task:'isi nama di aplikasi latihan form',ctx,models:[{provider:'groq',label:'uji'}],lane:async o=>{
      const num=x=>Number(new RegExp('\\[(\\d+)\\] \\S+ '+x).exec(o.prompt)?.[1])
      for(const [step,args] of [['ketik',{nomor:num('Nama'),teks:'Budi Santoso'}],['klik',{nomor:num('Garut')}],['klik',{nomor:num('Ingatkan')}],['klik',{nomor:num('Hitung')}]]){
        await o.use('komputer.'+step,args)
        // The tip has to be on the control that was used.
        const p=await where(),g=goals.at(-1),b=layer.getBounds(),phys=screen.dipToScreenPoint({x:Math.round(p.x+b.x),y:Math.round(p.y+b.y)})
        assert.ok(Math.abs(phys.x-g.x)<=g.width/2&&Math.abs(phys.y-g.y)<=g.height/2,'cursor is on the control');moved++
        await still(String(++i));await wait(300)
      }
      return {text:''}
    }})
    await wait(900);recording=false;await film
    app.getAppMetrics();await wait(3000);console.log('beban saat diam (% satu inti): '+app.getAppMetrics().map(m=>m.type+' '+m.cpu.percentCPUUsage.toFixed(1)).join(', '))
    fs.writeSync(1,'titik berbeda '+new Set(trail.map(p=>Math.round(p.x)+','+Math.round(p.y))).size+' dari '+trail.length+'\n')
    const now=screen.getCursorScreenPoint();console.log('mouse',JSON.stringify(mouse),JSON.stringify(now))
    console.log('nyata',seen.replace(/\r?\n/g,' ; '));assert.match(seen,/Nama=Budi Santoso[\s\S]*Kota=Garut[\s\S]*Ingatkan=True[\s\S]*klik=hitung/)
    assert.ok(new Set(trail.map(p=>Math.round(p.x)+','+Math.round(p.y))).size>(out?8:20),'the cursor travels, it does not jump')
    assert.ok(!layer.isFocusable())
    if(out){const s=screen.getPrimaryDisplay();fs.writeFileSync(path.join(out,'waktu.json'),JSON.stringify({times,goals,bounds:layer.getBounds(),scale:s.scaleFactor}))}
    console.log('PASS: cursor travelled to '+moved+' controls, typed and clicked for real')
  }finally{session.hide('uji');form.kill();await wait(500);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250})}
}).then(()=>app.exit(0),e=>{fs.writeSync(1,String(e.stack)+'\n');app.exit(1)})
