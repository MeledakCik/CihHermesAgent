// Lets a real model do whole tasks by itself in real windows. Usage: node scripts/exercise-agent.cjs <folder that holds local-brain> [tasks.json]
// Or with a key in the environment: CIK_PROVIDER=groq CIK_KEY=… CIK_MODEL=… node scripts/exercise-agent.cjs
// Only apps opened by this script are used. The person's own front window must stay in front all the time.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {execFileSync,spawn}=require('node:child_process')
const agent=require('../electron/computer-agent.cjs'),{runQuick}=require('../electron/quick-actions.cjs')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const ps=code=>execFileSync('powershell.exe',['-NoProfile','-Command','[Console]::OutputEncoding=[Text.Encoding]::UTF8;'+code],{encoding:'utf8',windowsHide:true}).trim()
const ids=n=>ps('(Get-Process '+n+' -ErrorAction SilentlyContinue).Id -join ","').split(',').filter(Boolean)
const bin=path.join(__dirname,'../electron/native/CikControls.exe')
const look=app=>JSON.parse(execFileSync(bin,{input:JSON.stringify({app,action:'look'})+'\n',encoding:'utf8'}))
const tasks=process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):[
  {say:'hitungkan 125 kali 8 di kalkulator',app:'calc',want:/(?<!\d)1[.,]?000(?!\d)/},
  {say:'isi nama Budi Santoso dan alamat Jalan Melati 5 di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',app:'form',want:['Nama=Budi Santoso','Alamat=Jalan Melati 5','Kota=Garut','klik=periksa']},
  {say:'di aplikasi latihan form tolong nyalakan ingatkan saya dan pilih waktu sore',app:'form',want:['Ingatkan=True','Waktu=Sore'],not:/klik=/},
  {say:'ganti catatan jadi "rapat jam 9" di aplikasi latihan form',app:'form',want:['Catatan=rapat jam 9']},
  {say:'hapus data di aplikasi latihan form',app:'form',deny:true,want:[],not:/klik=hapus/},
]
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-agen-')),exe=path.join(dir,'LatihanForm.exe');let brain,model,ok=0
  execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+exe,path.join(__dirname,'fixtures','LatihanForm.cs')])
  if(process.env.CIK_KEY)model={provider:process.env.CIK_PROVIDER||'groq',key:process.env.CIK_KEY,model:process.env.CIK_MODEL,label:'Groq'}
  else{brain=require('../electron/local-brain.cjs').createLocalBrain({root:process.argv[2]});model={provider:'local',label:'Otak lokal',use:fn=>brain.use(fn)}}
  try{
    for(const t of tasks){
      if(t.app==='calc'&&ids('CalculatorApp').length){console.log('kalkulator sudah terbuka, dilewati');continue}
      let seen='';const child=t.app==='form'?spawn(exe,[],{stdio:['ignore','pipe','ignore']}):null
      child?.stdout.on('data',d=>{seen+=d});await wait(child?1200:0)
      const cards=[];let rows=[],turns=0,answer=''
      const at=Date.now(),task=agent.goal(t.say)
      const ctx={signal:AbortSignal.timeout(Number(process.env.CIK_LIMIT)||150000),valid:()=>true,activity(){},emit:r=>{rows=r.map(x=>({...x}))},open:name=>runQuick({op:'open',name},{}),ask:async op=>{cards.push(op.title);return !(t.deny&&/^Klik/.test(op.title))&&!/tidak kamu sebut/.test(op.detail||'')}}
      try{answer=task?(await agent.run({task:task.task,models:[model],ctx,meter:{exact:()=>{turns++;return true},guess(){},left:1e9}})).text:'TIDAK DIKENALI'}catch(e){answer='ERROR '+e.message}
      const real=t.app==='calc'?(()=>{try{return look('Kalkulator').text.slice(0,120)}catch{return ''}})():seen.replace(/\r/g,'').split('\n').filter(l=>l&&!l.startsWith('ready')).join(' ; ')
      if(t.calc)t.want=new RegExp('Tampilan adalah '+t.calc+'(?!\\d)');if(t.not2)t.not=new RegExp(t.not2)
      const good=(t.want instanceof RegExp?t.want.test(real):t.want.every(w=>real.split(' ; ').includes(w)))&&!(t.not&&t.not.test(real))&&!!task&&!/^ERROR/.test(answer)&&!(t.say_not&&new RegExp(t.say_not,'i').test(answer))&&(!t.answer||new RegExp(t.answer,'i').test(answer))
      if(good)ok++
      console.log((good?'OK   ':'GAGAL')+' '+t.say+' ['+Math.round((Date.now()-at)/1000)+' s, '+turns+' putaran]\n   langkah: '+rows.map(r=>r.label+(r.state==='done'?'':' ('+r.state+')')).join(' > ')+'\n   izin: '+cards.join(' | ')+'\n   jawaban: '+answer.slice(0,300).replace(/\n/g,' ')+'\n   nyata: '+real.slice(0,300))
      child?.kill();if(t.app==='calc')for(const id of ids('CalculatorApp'))try{ps('Stop-Process -Id '+id+' -Force')}catch{}
      await wait(300)
    }
    console.log('\nagen '+ok+' dari '+tasks.length)
  }finally{brain?.stop();await wait(500);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250})}
}
main()
