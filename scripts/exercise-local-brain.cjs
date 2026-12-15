// Asks the real laptop model new questions and measures speed. Usage: node scripts/exercise-local-brain.cjs <folder with local-brain>
// Tools only return prepared answers here; nothing on the laptop is read or changed.
const {createLocalBrain}=require('../electron/local-brain.cjs')
const toolLane=require('../electron/tool-lane.cjs')
const fastLane=require('../electron/fast-lane.cjs')
const {execFileSync}=require('node:child_process')
const chat=['Siapa presiden pertama Indonesia?','Jelasin bedanya git sama GitHub, singkat aja ya','Kasih 3 ide makan malam murah buat anak kos','Terjemahkan ke bahasa Inggris: Aku lagi sibuk, nanti aku kabari ya','Buatkan pesan WhatsApp sopan buat izin telat masuk kerja karena ban bocor','Budi punya 12 apel, dimakan 5, lalu beli 8 lagi. Sekarang ada berapa?','Kenapa langit warnanya biru? jawab 2 kalimat','Aku lagi capek banget hari ini','Tulis fungsi JavaScript untuk membalik string','Siapa pemenang Piala Dunia 2030?']
const work=[['baca README.md lalu bilang aplikasinya untuk apa','file.read'],['cari kata fetch di kode','text.search'],['cicilan motor 20 juta bunga 12 persen setahun 24 bulan berapa per bulan','uang.cicilan'],['server lokal yang jalan di port berapa aja','port.list'],['apa yang berubah di project ini','git.status|git.changes|git.log'],['jalankan typecheck','project.scripts|script.run'],['cari file yang namanya ada ocr','file.find'],['tulis 2.750.000 jadi huruf buat kuitansi','uang.terbilang'],['ganti judul di README.md jadi Osint Toolkit','file.edit|file.read'],['todo apa yang belum selesai','todo.list']]
const brain=createLocalBrain({root:process.argv[2],...(process.argv[3]?{model:JSON.parse(require('node:fs').readFileSync(process.argv[3],'utf8'))}:{})})
if(!brain.ready()){console.error('Model belum ada.');process.exit(1)}
const mem=()=>{try{return execFileSync('tasklist',['/fi','imagename eq llama-server.exe','/fo','csv','/nh'],{encoding:'utf8'}).trim().split('","')[4]?.replace('"','')}catch{return '?'}}
;(async()=>{
  const started=Date.now()
  await brain.use(async local=>{
    console.log('siap dalam '+((Date.now()-started)/1000).toFixed(1)+' s')
    const base={provider:'local',key:local.key,base:local.base,model:local.model,idle:240000}
    for(const prompt of chat){
      const at=Date.now();let first=0,n=0
      const r=await fastLane.ask({...base,prompt:'Kamu Cik Hermes, asisten berbahasa Indonesia. Jawab singkat dan jujur. Kalau tidak tahu, bilang tidak tahu.\n\n'+prompt,signal:AbortSignal.timeout(180000),onText:()=>{first||=Date.now();n++}}).catch(e=>({text:'GAGAL '+e.message}))
      console.log('\n# '+prompt+'\n['+((first-at)/1000).toFixed(1)+' s ke kata pertama, '+(n/Math.max(.1,(Date.now()-first)/1000)).toFixed(1)+' potong/s, total '+((Date.now()-at)/1000).toFixed(1)+' s]\n'+r.text.slice(0,700))
    }
    console.log('\nmemori '+mem())
    let ok=0
    for(const [prompt,want] of work){
      const used=[],at=Date.now()
      const r=await toolLane.run({...base,prompt,asked:prompt,agent:true,steps:4,signal:AbortSignal.timeout(180000),use:async(id,args)=>{used.push(id+' '+JSON.stringify(args));return ({'file.read':'# Osint\nAlat belajar untuk mengumpulkan informasi publik dari sebuah domain.','port.list':'3000 node, 5432 postgres','project.scripts':'typecheck: tsc --noEmit','uang.cicilan':'Cicilan Rp 941.469 per bulan','uang.terbilang':'dua juta tujuh ratus lima puluh ribu rupiah','todo.list':'1. Perbaiki menu','text.search':'src/api.ts:12: const r=await fetch(url)','file.find':'app/src/OcrActivity.kt','file.edit':'README.md diubah.','script.run':'typecheck selesai, tidak ada error.','git.status':'M src/App.tsx','git.changes':'src/App.tsx +3 -1','git.log':'a1b2c3d rapikan menu'})[id]||'Tidak ada hasil.'}}).catch(e=>({text:'GAGAL '+e.message}))
      const good=want.split('|').some(id=>used[0]?.startsWith(id+' '));if(good)ok++
      console.log('\n'+(good?'OK   ':'SALAH')+' '+prompt+' ['+((Date.now()-at)/1000).toFixed(1)+' s]\n  tool: '+(used.join(' ; ')||'-')+'\n  '+r.text.slice(0,300).replace(/\n/g,' '))
    }
    console.log('\ntool pertama benar '+ok+' dari '+work.length)
  })
  brain.stop()
})().catch(e=>{console.error(e);brain.stop();process.exitCode=1})
