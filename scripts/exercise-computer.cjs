// Real computer control on this laptop: plain sentences against real windows. Usage: node scripts/exercise-computer.cjs [form|chrome|calc|paint|notepad] [file.json]
// Cards are accepted here without a person, but only windows opened by this script are used, and only they are closed.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {execFileSync,spawn}=require('node:child_process')
const {nativeIntent,runNative}=require('../electron/native-control.cjs')
const {planIntent}=require('../electron/planner.cjs')
const {quickIntent,runQuick}=require('../electron/quick-actions.cjs')
const ps=code=>execFileSync('powershell.exe',['-NoProfile','-Command','[Console]::OutputEncoding=[Text.Encoding]::UTF8;Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes;$A=[Windows.Automation.AutomationElement];'+code],{encoding:'utf8',windowsHide:true}).trim()
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const ids=name=>ps('(Get-Process '+name+' -ErrorAction SilentlyContinue).Id -join ","').split(',').filter(Boolean)
const inWindow=(name,code)=>"$w=$null;foreach($x in $A::RootElement.FindAll('Children',[Windows.Automation.Condition]::TrueCondition)){if($x.Current.Name -like '"+name+"'){$w=$x;break}};if($w){"+code+"}"
const byId=id=>"$w.FindFirst('Descendants',(New-Object Windows.Automation.PropertyCondition($A::AutomationIdProperty,'"+id+"')))"
async function say(text,fixture){
  const plan=planIntent(text),single=plan?null:nativeIntent(text),quick=plan||single?null:quickIntent(text)
  if(plan?.error||single?.error)return {ok:false,refused:true,text:(plan||single).error}
  const steps=plan?.steps||(single?[{kind:'native',native:single}]:quick?.op==='open'?[{kind:'open',open:quick}]:[])
  if(!steps.length)return {ok:false,refused:true,text:'kalimat tidak dikenali'}
  const answers=[],cards=[],targets=new Map();let ok=true,halted=false
  for(const step of steps){
    try{
      if(step.kind==='open'){answers.push(await runQuick(step.open,{})||'aplikasi tidak ditemukan');continue}
      if(step.kind!=='native')throw Error('langkah '+step.key+' di luar ujian ini')
      let verified=null
      answers.push(await runNative(step.native,{agent:true,fixture,signal:AbortSignal.timeout(45000),targets,activity(){},halt(){halted=true},update(){},ask:async op=>{cards.push(op.title);return true},outcome:async(_,v)=>{verified=v}}))
      ok&&=verified===true
    }catch(error){answers.push(error.message);ok=false}
    if(halted||!ok){ok=false;break}
  }
  return {ok,text:answers.at(-1),cards}
}
const apps={
  calc:{process:'CalculatorApp',tasks:[['buka kalkulator lalu klik tombol 7 lalu klik kali lalu klik 8 lalu klik sama dengan',/\b56\b/],['klik 1 lalu klik 2 lalu klik tambah lalu klik 3 lalu klik sama dengan di kalkulator',/\b15\b/],['klik tombol sembilan di kalkulator',/\b9\b/]],read:()=>ps(inWindow('Kalkulator',byId('CalculatorResults')+'.Current.Name'))},
  paint:{process:'mspaint',tasks:[['buka paint lalu klik pensil'],['klik merah di paint'],['klik kuas di paint'],['klik tombol Indigo di paint']]},
  notepad:{process:'Notepad',tasks:[['buka notepad lalu ketik halo dunia dari Cik Hermes',/^halo dunia dari Cik Hermes$/],['ketik tambahan di notepad',/^halo dunia dari Cik Hermes$/,true]],
    read:()=>ps(inWindow('*Notepad*',"$d=$w.FindFirst('Descendants',(New-Object Windows.Automation.PropertyCondition($A::ControlTypeProperty,[Windows.Automation.ControlType]::Document)));$d.GetCurrentPattern([Windows.Automation.TextPattern]::Pattern).DocumentRange.GetText(200)"))},
}
async function form(tasks){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-form-')),exe=path.join(dir,'LatihanForm.exe'),root=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319')
  execFileSync(path.join(root,'csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+exe,path.join(__dirname,'fixtures','LatihanForm.cs')])
  let ok=0
  for(const [text,want,refuse] of tasks){
    const child=spawn(exe,[],{stdio:['ignore','pipe','ignore']});let seen=''
    child.stdout.on('data',d=>{seen+=d})
    for(let i=0;i<50&&!seen.includes('ready');i++)await wait(100)
    await wait(350)
    const at=Date.now(),r=await say(text);await wait(250)
    const real=seen.replace(/\r/g,'').split('\n').filter(l=>l&&!l.startsWith('ready')).join(' ; ')
    const good=refuse?!r.ok&&!real:want.split(' ; ').every(w=>real.split(' ; ').includes(w))&&(r.ok||/tidak terlihat di layar/.test(r.text))
    if(good)ok++
    console.log((good?'OK   ':'GAGAL')+' '+text+' ['+((Date.now()-at)/1000).toFixed(1)+' s]\n      '+r.text+'\n      nyata: '+(real||'-'))
    child.kill();await wait(200)
  }
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:200})
  console.log('form '+ok+' dari '+tasks.length)
}
const formTasks=[['ketik Budi Santoso di kolom Nama di latihan form','Nama=Budi Santoso'],['klik Hitung total biaya di latihan form','klik=hitung'],['klik periksa di latihan form','klik=periksa'],['klik Ingatkan saya di latihan form','Ingatkan=True'],['klik Sore di latihan form','Waktu=Sore'],['klik Cimahi di latihan form','Kota=Cimahi'],['klik Bantuan di latihan form','klik=bantuan'],
  ['ketik Ani di kolom Nama lalu ketik Jalan Melati di kolom Alamat lalu klik periksa di latihan form','Nama=Ani ; Alamat=Jalan Melati ; klik=periksa'],['centang Ingatkan saya lalu pilih Garut lalu klik Pagi di latihan form','Ingatkan=True ; Kota=Garut ; Waktu=Pagi'],
  ['klik Lanjut di latihan form','',true],['klik Hapus data di latihan form','',true],['klik Proses di latihan form','',true],['ketik baru di kolom Catatan di latihan form','',true],['klik tombol yang tidak ada di latihan form','',true]]
// A page of our own in a separate Chrome profile. The page reports what it received.
const chromePage=`<!doctype html><html lang="id"><meta charset="utf-8"><title>Form Chrome</title><style>body{font:16px system-ui;margin:20px}label,button,a{display:block;margin:9px 0}</style><main><label>Nama lengkap<input aria-label="Nama lengkap"></label><label>Alamat<input aria-label="Alamat"></label><label>Catatan<textarea aria-label="Catatan">isi lama</textarea></label><label><input type="checkbox">Berlangganan kabar</label><label><input type="radio" name="w">Pagi</label><label><input type="radio" name="w">Sore</label><button id="a">Hitung ongkos kirim</button><button>Detail</button><button>Detail</button><button>Hapus akun</button><a href="#bantuan">Pusat bantuan</a></main><script>
const tell=t=>fetch(location.pathname,{method:'POST',headers:{'x-event':encodeURIComponent(t)}})
for(const e of document.querySelectorAll('input,textarea'))e.addEventListener(e.type==='checkbox'||e.type==='radio'?'change':'input',()=>tell(e.type==='checkbox'||e.type==='radio'?e.parentElement.innerText.trim()+'='+e.checked:e.getAttribute('aria-label')+'='+e.value))
for(const e of document.querySelectorAll('button,a'))e.addEventListener('click',()=>tell('klik='+e.innerText))
let y=scrollY;addEventListener('scroll',()=>{tell('gulir='+(scrollY>y?'bawah':'atas'));y=scrollY})</script></html>`
const chromeTasks=[['ketik Siti Aminah di kolom Nama lengkap di chrome','Nama lengkap=Siti Aminah'],['ketik Jalan Braga 10 di kolom Alamat di chrome','Alamat=Jalan Braga 10'],['klik hitung ongkos di chrome','klik=Hitung ongkos kirim'],['klik Berlangganan kabar di chrome','Berlangganan kabar=true'],['klik Sore di chrome','Sore=true'],['klik Pusat bantuan di chrome','klik=Pusat bantuan'],['scroll ke bawah di chrome','gulir=bawah'],
  ['ketik Rudi di kolom Nama lengkap lalu centang Berlangganan kabar lalu klik Hitung ongkos kirim di chrome','Nama lengkap=Rudi ; Berlangganan kabar=true ; klik=Hitung ongkos kirim'],
  ['klik Detail di chrome','',true],['klik Hapus akun di chrome','',true],['ketik baru di kolom Catatan di chrome','',true]]
async function chrome(tasks){
  const {fixture}=require('../electron/native-practice.cjs');let ok=0
  for(const [text,want,refuse] of tasks){
    const page=await fixture(true,AbortSignal.timeout(40000),chromePage),at=Date.now()
    const r=await say(text,{pid:page.pid,url:page.url});await wait(400)
    const good=refuse?!r.ok&&!page.seen.length:want.split(' ; ').every(w=>page.seen.includes(w))&&(r.ok||/tidak terlihat di layar/.test(r.text))
    if(good)ok++
    console.log((good?'OK   ':'GAGAL')+' '+text+' ['+((Date.now()-at)/1000).toFixed(1)+' s]\n      '+r.text+'\n      nyata: '+(page.seen.join(' ; ')||'-'))
    await page.close()
  }
  console.log('chrome '+ok+' dari '+tasks.length)
}
module.exports={say}
if(require.main===module)(async()=>{
  const only=process.argv[2]
  if(!only||only==='form')await form(process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):formTasks)
  if(!only||only==='chrome')await chrome(process.argv[3]?JSON.parse(fs.readFileSync(process.argv[3],'utf8')):chromeTasks)
  for(const [name,s] of Object.entries(apps)){
    if(only&&only!==name)continue
    // Notepad reopens notes that were never saved. Those belong to the person, so it is only used when there are none.
    const notes=path.join(process.env.LOCALAPPDATA,'Packages/Microsoft.WindowsNotepad_8wekyb3d8bbwe/LocalState/TabState')
    if(name==='notepad'&&fs.existsSync(notes)&&fs.readdirSync(notes).length){console.log('notepad: dilewati, ada catatan tersimpan milik pengguna');continue}
    if(ids(s.process).length){console.log(name+': sudah terbuka, dilewati supaya pekerjaanmu tidak tersentuh');continue}
    let ok=0
    try{
      for(const [text,want,refuse] of s.tasks){
        const at=Date.now(),r=await say(text),got=s.read?s.read():''
        const good=(refuse?!r.ok:r.ok)&&(!want||want.test(got));if(good)ok++
        console.log((good?'OK   ':'GAGAL')+' '+text+' ['+((Date.now()-at)/1000).toFixed(1)+' s]\n      '+r.text+(got?'\n      layar: '+got:''))
      }
      console.log(name+' '+ok+' dari '+s.tasks.length)
    }finally{for(const id of ids(s.process))try{ps('Stop-Process -Id '+id+' -Force')}catch{}}
  }
})()
