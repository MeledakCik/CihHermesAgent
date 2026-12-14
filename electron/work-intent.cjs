const {tasks,validSteps}=require('./workspace-tools.cjs')

// Only immutable reads with no user-controlled parameters may be learned automatically.
const facets=[
  ['project.tests',/\b(?:skrip|scripts?) (?:npm )?(?:pengujian|tes|tests?|uji)\b/g],
  ['project.packages',/\b(?:dependensi|dependencies|dependency|paket npm)\b/g],
  ['project.structure',/\bstruktur (?:folder|proyek|project)\b/g],
  ['project.files',/\b(?:files?|berkas|isi (?:folder|direktori) (?:utama|proyek|root))\b/g],
  ['project.scripts',/\b(?:skrip|scripts?)\b/g],
  ['cli.versions',/\bversi cli\b/g]
]
const readIds=facets.map(([id])=>id)
function safeRead(steps){
  return validSteps(steps)&&steps.every(id=>readIds.includes(id))
}
const compact=text=>text.toLowerCase().replace(/\s+/g,' ').trim()
const noAccess=/\b(?:(?:cukup|hanya|cuma|sekadar) (?:tolong )?(?:jelaskan|jelasin|ceritakan|terangkan|penjelasan|contoh|panduan|simulasi)|(?:jelaskan|jelasin|penjelasan|simulasi)(?: \w+)? (?:saja|aja)|(?:bagaimana|gimana) (?:cara\w*|alur\w*|urutan\w*|langkah\w*)|(?:jangan|tanpa|belum perlu|tidak (?:perlu|usah|boleh)|gak usah|ga usah|nggak usah|tak perlu)(?: dulu| perlu)? (?:mem)?(?:baca|buka|akses|periksa|cek|lihat|mengakses|melihat|mengecek|jalankan tool|menjalankan tool)\w*|(?:gunakan|pakai) (?:data|teks|contoh) (?:ini|berikut) (?:saja|aja))\b/
const recurring=/\b(?:(?:se)?tiap|selalu|rutin|harian|berulang|biasanya)\b/
// Reject any unmatched payload. In particular do not strip arbitrary text following a negation.
const noWrite=/\b(?:jangan|tanpa|tidak perlu|tak perlu) (?:(?:men)?jalankan (?:skrip|scripts?|tes|npm|apa pun)(?: (?:atau|dan) )?)?(?:(?:mengubah|ubah|mengedit|edit) (?:file|berkas|apa pun|apapun))\b|\b(?:jangan|tanpa|tidak perlu|tak perlu) (?:men)?jalankan (?:skrip|scripts?|tes|npm|apa pun)\b/g
const vocabulary=new Set(('tolong coba mohon bisa bisakah boleh bantu saya aku kami kita ingin mau perlu butuh tahu minta lihat tampilkan tunjukkan tampilkanlah sebutkan rangkum ringkas periksa cek memeriksa ada apa saja aja yang dan lalu kemudian setelah itu dengan serta beserta untuk di dari dalam tersedia cuma cukup hanya kedua dua tiga daftar nama semua singkat keduanya terbaru terkini sekarang ini proyek project npm node folder direktori utama root akar pada tiap setiap selalu rutin harian berulang biasanya pengecekan pemeriksaan pagi sore hari sebelum mulai kerja shift ya dong dulu sama juga kembali lagi').split(' '))
function analyze(text){
  const value=compact(text)
  if(/^(?:(?:tolong|coba) )?(?:cek|periksa|tampilkan|ringkas) (?:ringkasan |profil |gambaran )?(?:awal )?(?:proyek|project) node(?:\.js)?(?: ini)?[.!?]*$/.test(value))
    return {steps:['project.files','project.packages','project.scripts'],recurring:false}
  if(/^(?:persiapan tes|cek persiapan tes|tinjau kebutuhan pengujian)(?: proyek)?(?: ini)?[.!?]*$/.test(value))
    return {steps:['project.packages','project.tests','cli.versions'],recurring:false}
  const restricted=noAccess.test(value)||/\b(?:jelas(?:kan|in)|terangkan|contohkan|cara (?:cek|memeriksa)|tanpa akses|belum usah|jangan gunakan alat|jangan gunakan tool|jangan jalankan (?:perintah|apa pun))\b/.test(value)
  const supplied=/\b(?:gunakan|pakai) (?:data|teks|contoh) (?:ini|berikut) (?:saja|aja)\b/.test(value)
  let rest=value.replace(noWrite,' ').replace(/\bnode\.js\b/g,'node').replace(/\btahu isi proyek ini\b/g,' ')
  if(restricted)rest=rest.replace(new RegExp(noAccess.source+'(?: (?:file|berkas|folder|terminal))?','g'),' ')
  const hits=[]
  for(const [id,re] of facets){
    rest=rest.replace(re,(s,index)=>{hits.push({id,index});return ' '.repeat(s.length)})
  }
  const steps=[...new Set(hits.sort((a,b)=>a.index-b.index).map(h=>h.id))]
  if(restricted)return {protected:true,topics:steps,supplied}
  if(value.length>600||!safeRead(steps)||/[^\sa-z,.?!+]/.test(rest)||/\bterbaru di\b/.test(rest))return {}
  const words=rest.split(/[\s,.?!+]+/).filter(Boolean)
  if(!words.every(word=>vocabulary.has(word)))return {}
  if(!/\b(?:daftar|nama|lihat|tampilkan|sebutkan|tunjukkan|periksa|cek|rangkum|ringkas|butuh|ada|apa|isi|memeriksa)\b/.test(value))return {}
  return {steps,recurring:steps.length>1&&recurring.test(value)}
}
function advice(steps){
  const names=steps.map(id=>tasks[id][0].toLowerCase())
  const prompt=steps.map(id=>tasks[id].slice(1).find(v=>/^(daftar|cek|struktur|versi)/.test(v))||tasks[id][1]).join(' + ')
  return 'Untuk memeriksa '+names.join(' dan ')+', kirim **'+prompt+'** saat sudah siap. '+
    (steps.length>1?'Aktifkan **Pengaturan → Training → Simpan alur baca otomatis** agar kombinasi yang berhasil bisa dipakai lagi di chat baru pada proyek yang sama. ':'')+
    'Saya belum membuka berkas atau menjalankan perintah.'
}
function composePrompt(text){
  return 'Pilih urutan pemeriksaan yang diminta. Jangan gunakan shell, baca file, atau panggil alat. Jawab hanya CIK_RUN diikuti array JSON ID berurutan tanpa duplikat, atau SKIP bila tidak cocok. Pilihan: '+
    readIds.map(id=>id+'='+tasks[id][0]).join(', ')+'.\nPermintaan: '+text
}
function verifyPlan(text,expected){
  const match=/^CIK_RUN\s*(\[[^\r\n]{1,220}\])$/.exec(text.trim())
  if(!match||!safeRead(expected))return false
  try{
    const steps=JSON.parse(match[1])
    return safeRead(steps)&&steps.join()===expected.join()
  }catch{return false}
}
// Search results are not execution permissions. A model may never widen a task by matching one word.
function canCall(text,row){
  const intent=analyze(text)
  if(intent.protected||row?.decision!=='active'||row.tool.action!=='workflow')return false
  if(intent.steps)return intent.steps.join()===row.tool.steps.join()
  if(!/\bCIK_CALL\b/.test(text)||!safeRead(row.tool.steps))return false
  const label='tool '+row.tool.trigger
  const prompt=compact(text)
  const index=prompt.indexOf(label)
  if(index<0||!/^($|[.,!?])/.test(prompt.slice(index+label.length)))return false
  return !/\b(?:hapus|tulis|lalu|kemudian|ubah|edit|kirim|install|deploy|build|login|jangan)\b/.test(prompt)
}
module.exports={analyze,safeRead,advice,composePrompt,verifyPlan,canCall}
