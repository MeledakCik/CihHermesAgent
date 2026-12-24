// node scripts/exercise-devices-live.cjs [--editor] [--devices] [--provider=groq]
// With the model connected in the app: (1) "Ubah dengan AI" on new pieces of code, each result run to check it;
// (2) the first tool a model picks for new laptop and phone requests, now that the built-in functions are tools.
// Tools never run. The encrypted settings are copied to a temporary profile and the copy is deleted.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),vm=require('node:vm')
if(!process.versions.electron){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cikharmes-live-'))
  try{process.exitCode=require('node:child_process').spawnSync(require('electron'),[__filename,...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,CIKHARMES_LIVE:tmp}}).status??1}
  finally{fs.rmSync(tmp,{force:true,recursive:true,maxRetries:8,retryDelay:250})}
  return
}
const {app,safeStorage}=require('electron')
const fastLane=require('../electron/fast-lane.cjs'),toolLane=require('../electron/tool-lane.cjs'),cikHermes=require('../electron/cik-hermes.cjs')
const editor=require('../electron/editor.cjs'),computer=require('../electron/computer-agent.cjs'),phone=require('../electron/phone-agent.cjs'),system=require('../electron/system-functions.cjs')
const flag=name=>process.argv.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3)
const both=!process.argv.includes('--editor')&&!process.argv.includes('--devices')
const from=path.join(app.getPath('appData'),'cikharmes-agent'),tmp=process.env.CIKHARMES_LIVE
for(const name of ['settings.secure','Local State'])fs.copyFileSync(path.join(from,name),path.join(tmp,name))
app.setPath('userData',tmp)
app.on('window-all-closed',()=>{})

// New code, written for this run.
const edits=[
  {path:'harga.js',code:'function totalHarga(items){\n  let t=0\n  for(const i of items)t+=i.harga\n  return t\n}',instruction:'kalikan harga dengan jumlah (i.qty), kalau qty kosong anggap 1',
    check:f=>vm.runInNewContext(f+';totalHarga([{harga:1000,qty:3},{harga:500}])')===3500},
  {path:'nama.js',code:'function sapa(nama){\n  return "Halo " + nama\n}',instruction:'kalau nama kosong atau spasi saja, balas "Halo kak"; nama dirapikan dari spasi di ujung',
    check:f=>vm.runInNewContext(f+';[sapa("  "),sapa(" Budi ")].join("|")')==='Halo kak|Halo Budi'},
  {path:'tanggal.js',code:'function hariIni(d){\n  return d.getDate()+"/"+(d.getMonth()+1)\n}',instruction:'pakai dua digit untuk tanggal dan bulan, lalu tambah tahun di belakang, format dd/mm/yyyy',
    check:f=>vm.runInNewContext(f+';hariIni(new Date(2026,0,5))')==='05/01/2026'},
]
// New requests. want: the tool a sensible first step uses.
const desk=[
  ['nyalain bluetooth di laptop dong','komputer.pengaturan','bluetooth'],
  ['buka setelan wifi laptop','komputer.pengaturan','wifi'],
  ['atur kecerahan layar laptop jadi lebih terang','komputer.pengaturan','layar'],
  ['minimize semua jendela, tampilin desktop','komputer.pintasan','tampilkan_desktop'],
  ['ganti wallpaper laptop','komputer.pengaturan','wallpaper'],
  ['cek update windows','komputer.pengaturan','pembaruan'],
]
const hp=[
  ['matiin wifi di hp','hp.pengaturan','wifi'],
  ['gedein volume hp','hp.tombol','volume_naik'],
  ['buka notifikasi hp ku','hp.tombol','notifikasi'],
  ['telpon nomor 081298765432 di hp, jangan langsung dipanggil','hp.tautan','telepon'],
  ['bukain lokasi Monas di maps hp','hp.tautan','peta'],
  ['cek sisa penyimpanan hp','hp.pengaturan','penyimpanan'],
]

app.whenReady().then(async()=>{
  await safeStorage.isAsyncEncryptionAvailable()
  const settings=JSON.parse((await safeStorage.decryptStringAsync(fs.readFileSync(path.join(tmp,'settings.secure')))).result)
  fs.rmSync(path.join(tmp,'settings.secure'))
  const rows=[flag('provider'),settings.modelProvider,...cikHermes.order.light].filter((id,i,all)=>id&&fastLane.lanes.includes(id)&&id!=='local'&&settings.apiKeys?.[id]&&all.indexOf(id)===i)
  if(!rows.length)throw Error('Belum ada model online yang tersambung di aplikasi.')
  const provider=rows[0],key=settings.apiKeys[provider],model=await fastLane.modelFor(provider,key,{mode:'flash'})
  console.log('Model:',cikHermes.names[provider]||provider,model)
  let good=0,total=0
  if(both||process.argv.includes('--editor'))for(const e of edits){
    total++
    try{
      const prompt=editor.askPrompt({path:e.path,before:'',target:e.code+'\n',after:'',instruction:e.instruction})
      const {text}=await fastLane.ask({provider,key,model,prompt,signal:AbortSignal.timeout(120000)})
      const code=editor.answerCode(text,e.code+'\n')
      let ok=false;try{ok=e.check(code)}catch{}
      if(ok)good++
      console.log((ok?'ok   ':'SALAH')+' editor '+e.path+' | '+e.instruction+(ok?'':'\n'+code))
    }catch(error){console.log('GALAT editor '+e.path+': '+error.message.slice(0,200))}
  }
  const choose=async(list,tools,where)=>{
    for(const [text,want,arg] of list){
      total++
      const row={got:'tanpa tool'}
      const prompt=where+'\n\nPermintaan pengguna: '+text
      try{
        await toolLane.run({provider,key,model,prompt,asked:text,agent:true,offered:tools,signal:AbortSignal.timeout(200000),
          use:async(id,args)=>{row.got=id;row.args=args;throw Object.assign(Error('cukup'),{fatal:true})}})
      }catch(error){if(error.message!=='cukup')row.got='galat: '+error.message.slice(0,process.env.LONG?2000:160)}
      const ok=row.got===want&&Object.values(row.args||{}).includes(arg)
      if(ok)good++
      console.log((ok?'ok   ':'SALAH')+' '+want+'('+arg+') -> '+row.got+(row.args?' '+JSON.stringify(row.args):'')+' | '+text)
      if(/per day|TPD|RPD/i.test(row.got))break
    }
  }
  if(both||process.argv.includes('--devices')){
    await choose(desk,computer.tools,'Kamu mengerjakan tugas di laptop Windows pengguna memakai tool. '+system.windowsGuide)
    await choose(hp,phone.tools,'Kamu mengerjakan tugas di HP Android pengguna memakai tool. '+system.androidGuide)
  }
  console.log(good+' benar dari '+total)
}).catch(error=>{console.error(error.message);process.exitCode=1}).finally(()=>app.exit(process.exitCode||0))
