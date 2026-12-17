// Four specialists for the tool lane. Each adds its own working rules and the tools it usually needs.
// The sentence alone decides, so the person never has to name an agent. Unclear sentences get none.
const specialists=[
  {id:'coding',name:'Agent coding',
    test:/\b(?:bug|error|errornya|stack ?trace|exception|refactor|fungsi|function|class|komponen|endpoint|api|kode|code|skrip|script|compile|build|lint|unit test|tes(?:nya)? gagal|test(?:nya)? gagal|typescript|javascript|python|react|node|npm|git|commit|merge|branch|repo|import)\b/i,
    tools:['code.map','code.outline','text.search','file.read','file.edit','git.changes','script.run'],
    rules:'Peranmu sekarang agent coding. Pahami dulu sebelum mengubah: cari dengan text_search, lihat kerangka atau peta kode, lalu baca bagian yang perlu saja. Pakai code_map untuk tahu file mana yang ikut terdampak sebelum mengubah fungsi yang dipakai banyak file. Ubah sekecil mungkin. Sesudah mengubah, jalankan tes atau build yang ada kalau tersedia, dan sebut hasilnya apa adanya. Jangan bilang sudah diperbaiki kalau belum diuji.'},
  {id:'riset',name:'Agent riset',
    test:/\b(?:riset|research|cari(?:kan)? (?:sumber|referensi|jurnal|data)|sumbernya|bandingkan|perbandingan|tren|literatur|jurnal|studi|survei|statistik(?: terbaru)?|fakta|cek fakta|kutipan|sitasi)\b/i,
    tools:['web.search','web.fetch','council.source','council.claim','riset.sampel','note.save'],
    rules:'Peranmu sekarang agent riset. Cari dari beberapa sumber, buka halamannya, dan pisahkan fakta dari pendapat. Sebut sumber untuk tiap klaim penting beserta tanggalnya kalau ada. Kalau sumber saling bertentangan, katakan itu. Jangan mengarang angka, judul, atau tautan.'},
  {id:'desain',name:'Agent desain',
    test:/\b(?:desain|design|ui|ux|tampilan|layout|tata letak|warna|palet|font|tipografi|logo|ikon|mockup|wireframe|landing page|kontras|aksesibilitas|responsif)\b/i,
    tools:['council.contrast','code.outline','file.read','file.edit','gambar.baca'],
    rules:'Peranmu sekarang agent desain. Mulai dari tujuan dan pengguna halaman itu. Usulkan pilihan yang spesifik (warna dengan kode hex, ukuran, jarak), cek kontras warna dengan tool kalau ada, dan jaga konsistensi dengan gaya yang sudah dipakai proyek. Kalau mengubah file tampilan, ubah sedikit dan jelaskan alasannya.'},
  {id:'admin',name:'Agent administrasi',
    test:/\b(?:surat|laporan|notulen|rekap|absensi|jadwal|agenda|undangan|anggaran|invoice|faktur|kwitansi|spreadsheet|excel|csv|nilai siswa|data karyawan|tanggal kerja|hari kerja|cicilan|terbilang|arsip|dokumen)\b/i,
    tools:['data.ringkas','kantor.tanggal','uang.terbilang','uang.cicilan','todo.add','file.write'],
    rules:'Peranmu sekarang agent administrasi. Hitung dengan tool, jangan dari kepala. Pakai format resmi bahasa Indonesia yang rapi (tanggal, mata uang Rp, terbilang). Periksa ulang angka dan nama sebelum menjawab. Kalau data kurang, sebutkan apa yang kurang, jangan mengisi sendiri.'},
]
// The first match wins, except that a sentence matching two specialists equally gets none.
function specialist(text){
  const value=String(text||'')
  if(value.length<6||value.length>4000)return null
  const hits=specialists.filter(s=>s.test.test(value))
  if(!hits.length)return null
  if(hits.length>1){
    const count=s=>(value.match(new RegExp(s.test.source,'gi'))||[]).length
    const [a,b]=hits.map(s=>[s,count(s)]).sort((x,y)=>y[1]-x[1])
    if(a[1]===b[1])return null
    return a[0]
  }
  return hits[0]
}
module.exports={specialist,specialists}
