// Lets the laptop model write everyday sentences, so the exam is not written by whoever writes the rules.
// node scripts/write-understanding.cjs <folder with local-brain> <out.txt>   Nothing leaves the laptop.
const fs=require('node:fs')
const {createLocalBrain}=require('../electron/local-brain.cjs')
const fastLane=require('../electron/fast-lane.cjs')
const goals=[
  ['proses.daftar','tahu program mana yang memberatkan laptop'],['proses.hentikan','menutup paksa sebuah program yang tidak merespons (sebut nama programnya)'],
  ['chat.cari','menemukan lagi obrolan lama dengan asisten ini tentang suatu topik'],['gambar.baca','mengambil teks dari sebuah file gambar (sebut nama file .png atau .jpg)'],
  ['suara.buat','membuat file audio dari sebuah kalimat (tulis kalimatnya setelah titik dua)'],['file.read','melihat isi sebuah file kode atau teks (sebut nama filenya)'],
  ['file.edit/file.read','mengubah satu hal kecil di sebuah file kode (sebut nama filenya)'],['port.list','tahu program apa yang memakai sebuah port jaringan di laptop (sebut nomornya)'],
  ['git.status/git.changes','tahu perubahan kode yang belum disimpan ke git'],['data.ringkas','tahu ringkasan angka dari sebuah file Excel atau CSV (sebut nama filenya)'],
  ['uang.cicilan','menghitung cicilan bulanan sebuah pinjaman (sebut jumlah, lama, bunga)'],['ukur.ubah','mengubah satuan ukuran (sebut angka dan dua satuannya)'],
  ['web.search/web','tahu harga atau kabar terbaru yang selalu berubah'],['depup','membuat website di proyek ini bisa dibuka orang lain lewat internet'],
  ['pengingat','diingatkan melakukan sesuatu pada jam tertentu'],['jadwal','asisten mengerjakan tugas cek atau rangkuman sendiri secara rutin tiap hari atau minggu'],
  ['rutinitas','tahu cuaca besok atau nanti di suatu kota'],['aksi cepat','mengatur volume suara laptop'],['aksi cepat','membuka sebuah aplikasi yang terpasang di laptop seperti Spotify, Steam, atau Word'],
  ['aksi cepat','memutar, menjeda, atau mengganti lagu'],['jendela','menutup atau mengecilkan sebuah aplikasi seperti Discord atau Telegram'],['komputer','tahu apakah ada pesan baru di WhatsApp, Telegram, atau Discord'],
  ['komputer','melakukan sesuatu di dalam aplikasi Excel, Word, atau Spotify (sebut aplikasinya)'],['dasar','tahu sisa baterai, RAM, atau ruang penyimpanan laptop'],['dasar','tahu hasil hitungan sederhana'],
  ['obrolan','penjelasan cara melakukan sesuatu yang berisiko, misalnya menghapus, mengunggah, atau memformat (hanya bertanya caranya)'],['obrolan','dibuatkan teks singkat seperti pesan WA, caption, atau ucapan'],
  ['obrolan','penjelasan sebuah istilah komputer atau jaringan'],['obrolan','saran atau pendapat sehari-hari'],
]
const brain=createLocalBrain({root:process.argv[2],graphics:false})
if(!brain.ready()){console.error('Model belum ada.');process.exit(1)}
;(async()=>{
  const out=process.argv[3],seen=new Set(),skip=Number(process.argv[4])||0
  if(!fs.existsSync(out))fs.writeFileSync(out,'# Ditulis model 4B di laptop, bukan oleh penulis aturan. tujuan | kalimat\n')
  await brain.use(async local=>{
    for(const [goal,wish] of goals.slice(skip)){
      const prompt='Tulis 8 kalimat berbeda yang diketik anak muda Indonesia ke asisten di laptopnya karena ingin '+wish+'. Pakai bahasa chat sehari-hari yang santai, boleh disingkat, panjangnya beda-beda, cara bilangnya beda-beda. Satu kalimat per baris, tanpa nomor, tanpa tanda kutip, tanpa penjelasan, tanpa nama orang.'
      const r=await fastLane.ask({provider:'local',key:local.key,base:local.base,model:local.model,idle:240000,prompt,signal:AbortSignal.timeout(240000),onText(){}}).catch(error=>({text:'',error}))
      if(r.error)console.error(goal,r.error.message)
      for(const line of r.text.split('\n').map(l=>l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').replace(/^["“]|["”]$/g,'').trim()))if(line.length>5&&line.length<220&&!seen.has(line.toLowerCase())){seen.add(line.toLowerCase());fs.appendFileSync(out,goal+' | '+line+'\n')}
    }
  })
  brain.stop()
})().catch(error=>{console.error(error.message);brain.stop();process.exitCode=1})
