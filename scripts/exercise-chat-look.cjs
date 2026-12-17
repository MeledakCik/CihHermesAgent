// Fills a made-up chat with every kind of block the chat can show and saves screenshots at three window widths.
// Run: node scripts/smoke-workbench.cjs --look-only [--preview]. Without --preview it only checks the layout.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const {turns}=require('./exercise-operator.cjs')

const item=(type,id,values,started=false)=>({type:started?'item.started':'item.completed',item:{type,id,...values}})
const answer=[
  'Aplikasi sudah jalan dan semua pengujian lulus. Saya mengubah urutan daftar tugas supaya tugas dengan tenggat terdekat muncul paling atas, lalu menjalankan pengujian unit dan build.',
  '',
  '### Yang berubah',
  '- `timeline.ts` sekarang menyaring tugas yang sudah selesai sebelum mengurutkan.',
  '- Berkas konfigurasi di `C:\\Users\\Latihan\\Documents\\Proyek-Sangat-Panjang\\src\\komponen\\daftar-tugas\\pengaturan-tampilan-tenggat.config.json` tidak disentuh.',
  '',
  '```ts',
  'export function visible(items: Task[]) { return items.filter(item => item.active && !item.archived).sort((a, b) => a.deadline - b.deadline || a.title.localeCompare(b.title)) }',
  '```',
  '',
  '| Pemeriksaan | Hasil | Waktu |',
  '| --- | --- | --- |',
  '| Lint | Lulus | 2 dtk |',
  '| Pengujian unit | 2 dari 2 lulus | 4 dtk |',
  '| Build | Lulus | 18 dtk |',
  '',
  'Kalau mau, berikutnya saya bisa menambahkan penanda warna untuk tugas yang lewat tenggat.',
].join('\n')

module.exports=async function look({win,js,until,send,delay,first}){
  const source=path.join(first,'timeline.ts')
  fs.writeFileSync(path.join(first,'package.json'),JSON.stringify({scripts:{'test:unit':'node check.cjs',lint:'oxlint',build:'vite build'}}))
  fs.writeFileSync(source,'export function visible(items) {\n  return items\n}\n')
  turns.push({edit:()=>fs.writeFileSync(source,'export function visible(items) {\n  return items.filter(item => item.active)\n    .sort((a, b) => a.deadline - b.deadline)\n}\n'),events:[
    item('command_execution','a',{command:'Get-ChildItem -Recurse -Filter *.ts | Select-Object -First 20 FullName, Length, LastWriteTime',exit_code:0,aggregated_output:'timeline.ts\npackage.json'}),
    item('file_change','b',{changes:[{path:source,kind:'update'}]}),
    item('command_execution','c',{command:'npm run lint',exit_code:0,aggregated_output:'Found 0 warnings and 0 errors.'}),
    item('command_execution','d',{command:'npm run test:unit',exit_code:0,aggregated_output:'> node check.cjs\n\n✓ Menampilkan tugas aktif\n✓ Mengurutkan tugas berdasarkan tenggat\n\n2 pengujian lulus'}),
    item('command_execution','e',{command:'npm run build',exit_code:0,aggregated_output:'vite v7 building for production...\n✓ 1532 modules transformed.\n✓ built in 18.2s'}),
    item('agent_message','f',{text:answer}),
  ]})
  // The empty start screen at two widths, before anything is sent.
  for(const [w,h,name] of [[1440,900,'lebar'],[900,820,'sempit']]){
    win.show();win.setSize(w,h);win.webContents.invalidate();await delay(600)
    assert.equal(await js('document.documentElement.scrollWidth<=innerWidth+1&&Array.from(document.querySelectorAll(".launchpad button")).every(b=>b.scrollWidth<=b.clientWidth+1)'),true,name+': start screen fits')
    if(process.argv.includes('--preview'))fs.writeFileSync(path.join(process.env.CIKHARMES_LOOK_DIR||os.tmpdir(),(process.env.CIKHARMES_LOOK_TAG||'look')+'-awal-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  await send('Tolong perbaiki urutan daftar tugas di timeline.ts supaya tugas dengan tenggat terdekat ada di atas, lalu jalankan lint, pengujian unit, dan build, terus kasih tahu saya hasilnya ya. Kalau ada yang gagal tolong jelaskan kenapa dan apa yang harus saya lakukan berikutnya.')
  turns.push({events:[item('agent_message','g',{text:'Sama-sama! Kalau ada yang mau diubah lagi, bilang saja.'})]})
  await send('makasih')
  await until(()=>js('document.querySelectorAll(".trace-entry").length>=5'),'activity rows')
  const sizes=[[1440,900,'lebar'],[1100,820,'sedang'],[760,820,'sempit']]
  for(const [w,h,name] of sizes){
    win.show();win.setSize(w,h);win.webContents.invalidate();await delay(700)
    await js('(()=>{const s=document.querySelector(".conversation-scroll");s.style.scrollBehavior="auto";s.scrollTop=0})()')
    await delay(200)
    const overflow=await js('(()=>{const s=document.querySelector(".conversation-scroll");return s.scrollWidth-s.clientWidth})()')
    console.log(name+': horizontal overflow '+overflow+'px')
    if(process.argv.includes('--preview')){
      const dir=process.env.CIKHARMES_LOOK_DIR||os.tmpdir()
      const tag=process.env.CIKHARMES_LOOK_TAG||'look'
      fs.writeFileSync(path.join(dir,tag+'-'+name+'-atas.png'),(await win.webContents.capturePage()).toPNG())
      await js('(()=>{const s=document.querySelector(".conversation-scroll");s.scrollTop=s.scrollHeight})()')
      await delay(250)
      fs.writeFileSync(path.join(dir,tag+'-'+name+'-bawah.png'),(await win.webContents.capturePage()).toPNG())
    }
    if(!process.env.CIKHARMES_LOOK_TAG?.startsWith('sebelum'))assert.ok(overflow<=1,name+': the chat scrolls sideways by '+overflow+'px')
  }
  console.log('PASS: chat look at three widths')
}
