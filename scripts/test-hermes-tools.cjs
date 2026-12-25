// Real-laptop check for the tools modeled on hermes-agent. Run with Node, and with Electron as Node:
//   node scripts/test-hermes-tools.cjs
//   set ELECTRON_RUN_AS_NODE=1 && node_modules\electron\dist\electron.exe scripts\test-hermes-tools.cjs
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {execFileSync}=require('node:child_process')
const tk=require('../electron/toolkit.cjs')
let passed=0,failed=0
const check=(name,ok,detail='')=>{ok?passed++:failed++;console.log((ok?'LULUS ':'GAGAL ')+name+(detail?'\n   '+String(detail).replace(/\n/g,'\n   ').slice(0,700):''))}
async function run(id,args,ctx){try{return {text:await tk.call(id,args,ctx)}}catch(e){return {error:e.message}}}
;(async()=>{
  console.log('runtime',process.versions.electron?'electron '+process.versions.electron:'node',process.versions.node)
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-hermes-tools-'))
  const asked=[]
  const ctx={folder,signal:new AbortController().signal,agent:true,ask:async q=>{asked.push(q.title);return true},
    chats:async()=>[{title:'Rencana rilis',updatedAt:Date.now(),messages:[{role:'user',text:'Tolong cek database Turso untuk tool catalog.'},{role:'assistant',text:'Sudah, Turso berisi 65 tool.'}]}]}
  // processes
  let r=await run('proses.daftar',{jumlah:5},ctx);check('proses.daftar RAM',/proses berjalan/.test(r.text)&&(r.text.match(/^- /gm)||[]).length===5,r.text||r.error)
  r=await run('proses.daftar',{urut:'cpu',jumlah:3},ctx);check('proses.daftar CPU',/CPU \(diukur 1 detik\)/.test(r.text||''),r.text||r.error)
  for(const name of ['csrss','explorer','svchost']){r=await run('proses.hentikan',{nama:name},ctx);check('proses.hentikan menolak '+name,/bagian dari Windows|tidak ada proses/i.test(r.error||''),r.error||r.text)}
  r=await run('proses.hentikan',{pid:process.pid},ctx);check('proses.hentikan menolak dirinya sendiri',/Cik Hermes sendiri|bagian dari Windows/.test(r.error||''),r.error||r.text)
  // Started through PowerShell, so it is not a child of this script (children of the app are refused on purpose).
  const pid=Number(execFileSync('powershell.exe',['-NoProfile','-Command','(Start-Process ping -ArgumentList "-n 120 127.0.0.1" -WindowStyle Hidden -PassThru).Id']).toString().trim())
  r=await run('proses.hentikan',{pid},ctx);check('proses.hentikan PID ping',/^Dihentikan: PING/i.test(r.text||''),r.text||r.error)
  r=await run('proses.hentikan',{nama:'tidakadaprogramini'},ctx);check('proses.hentikan nama tidak ada',/Tidak ada proses/.test(r.error||''),r.error)
  // code
  r=await run('kode.jalankan',{kode:"require('fs').writeFileSync('hasil.txt','ok');console.log(6*7)"},ctx);check('kode.jalankan hasil + tulis file proyek',r.text==='42'&&fs.readFileSync(path.join(folder,'hasil.txt'),'utf8')==='ok',r.text||r.error)
  r=await run('kode.jalankan',{kode:"console.log(require('fs').readFileSync('C:/Windows/win.ini','utf8'))"},ctx);check('kode.jalankan tidak bisa baca di luar proyek',/Ditolak sandbox/.test(r.error||''),r.error||r.text)
  r=await run('kode.jalankan',{kode:"require('child_process').execSync('whoami')"},ctx);check('kode.jalankan tidak bisa jalankan program',/Ditolak sandbox/.test(r.error||''),r.error||r.text)
  r=await run('kode.jalankan',{kode:'while(true){}'},ctx);check('kode.jalankan dihentikan setelah 15 detik',/lebih dari 15 detik/.test(r.error||''),r.error||r.text)
  r=await run('kode.jalankan',{kode:"console.log('token: sk-abcdefghijklmnopqrstuv')"},ctx);check('kode.jalankan menyamarkan rahasia',r.text==='[baris sensitif disamarkan]',r.text||r.error)
  // chats
  r=await run('chat.cari',{kata:'turso'},ctx);check('chat.cari',/^2 pesan cocok/.test(r.text||''),r.text||r.error)
  r=await run('chat.cari',{kata:'gajah terbang'},ctx);check('chat.cari tidak ketemu',/Tidak ada chat lama/.test(r.text||''),r.text||r.error)
  // Exercise discovery on disk even when the checkout has no personal skills.
  const fixture=path.join(folder,'.agents','skills','checkpoint')
  fs.mkdirSync(fixture,{recursive:true})
  fs.writeFileSync(path.join(fixture,'SKILL.md'),'---\nname: checkpoint\ndescription: Catat hasil uji.\n---\nTulis ringkasan hasil uji.')
  const real=ctx
  r=await run('skill.daftar',{},real);check('skill.daftar di repo',/skill di proyek/.test(r.text||'')&&/checkpoint/.test(r.text),(r.text||r.error).slice(0,300))
  r=await run('skill.lihat',{nama:'checkpoint'},real);check('skill.lihat checkpoint',/\.agents\/skills\/checkpoint\/SKILL\.md/.test(r.text||''),(r.text||r.error).slice(0,300))
  r=await run('skill.lihat',{nama:'../../package'},real);check('skill.lihat menolak nama aneh',!!r.error,r.error||r.text)
  // speech
  r=await run('suara.buat',{teks:'Halo, saya Cik Hermes. Ini uji suara dari laptop.',path:'suara/uji-id.wav'},ctx);check('suara.buat Indonesia',/^File suara suara\/uji-id\.wav/.test(r.text||'')&&fs.statSync(path.join(folder,'suara','uji-id.wav')).size>10000,r.text||r.error)
  r=await run('suara.buat',{teks:'Hello, this is a voice test.',bahasa:'en',path:'suara/uji-en.wav'},ctx);check('suara.buat Inggris',/^File suara suara\/uji-en\.wav/.test(r.text||''),r.text||r.error)
  // image text: draw a picture with words, then read it back
  const png=path.join(folder,'gambar','struk.png');fs.mkdirSync(path.dirname(png),{recursive:true})
  execFileSync('powershell.exe',['-NoProfile','-Command',`Add-Type -AssemblyName System.Drawing; $b=New-Object Drawing.Bitmap 900,260; $g=[Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White); $f=New-Object Drawing.Font 'Segoe UI',36; $g.DrawString('Toko Cik Hermes',$f,[Drawing.Brushes]::Black,20,20); $g.DrawString('Total Rp 125.000',$f,[Drawing.Brushes]::Black,20,120); $b.Save('${png}',[Drawing.Imaging.ImageFormat]::Png)`])
  r=await run('gambar.baca',{path:'gambar/struk.png'},ctx);check('gambar.baca OCR',/Cik Hermes/i.test(r.text||'')&&/125/.test(r.text||''),r.text||r.error)
  r=await run('gambar.baca',{path:'hasil.txt'},ctx);check('gambar.baca menolak bukan gambar',/Pakai gambar/.test(r.error||''),r.error)
  // phrases typed in chat
  const phrases=[['program apa yang paling berat sekarang','proses.daftar'],['hentikan program notepad','proses.hentikan'],['jalankan js: console.log(1)','kode.jalankan'],['cari di chat lama: turso','chat.cari'],['daftar skill','skill.daftar'],['lihat skill checkpoint','skill.lihat'],['jadikan suara: selamat pagi','suara.buat'],['baca teks di gambar struk.png','gambar.baca']]
  for(const [text,id] of phrases)check('kalimat “'+text+'”',tk.parse(text)?.id===id,JSON.stringify(tk.parse(text)))
  console.log('\nIzin yang diminta: '+asked.join(' | '))
  console.log('\nHasil: '+passed+' lulus, '+failed+' gagal · folder uji '+folder)
  fs.rmSync(folder,{recursive:true,force:true})
  process.exit(failed?1:0)
})()
