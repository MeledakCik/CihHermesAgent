// Requests about this laptop that one built-in tool answers: what is using the memory, a program that hangs, an old
// chat, the words in a picture, a file that should be spoken. It only decides which tools a model is offered. The
// tools that stop or write something still ask with their own card.
const picture=/[\w)-]\.(?:png|jpe?g|bmp|gif|tiff?)\b/i
const messenger=/\b(?:wa|whats ?app|telegram|tele|discord|dc|teams|grup|group|dm|ig|instagram|email|gmail)\b/i
const strain='(?:ram|memori|memory|cpu|prosesor|processor)'
const hang=/\b(?:ngehang|nge-?hang|hang|nge-?freeze|freeze|beku|not responding|macet|nyangkut|ga(?:k)? (?:bisa|mau) (?:diklik|ditutup|respon)|(?:nggak|tidak) (?:bisa|mau) (?:diklik|ditutup|respon)|ga(?:k)? respon)\b/i
const end=/\b(?:kill|tutup(?:in)?|close|mati(?:in|kan)|stop(?:in)?|henti(?:kan|in)|akhiri(?:n)?|berhenti(?:in|kan)?)\b/i
const runtime='(?:node(?:js)?|npm|python3?|pip|php|composer|java|jdk|git|go|gcc|docker|mysql|dotnet|rust|ruby|powershell)'
const rules=[
  [text=>/\b(?:ram|cpu|memori)\b.*\b(?:kepake|dipakai|kepakai|dipake|penggunaan|terpakai)\b|\b(?:proses|aplikasi|program)\b.*\b(?:memberatkan|berat|boros|makan|ngabisin|paling banyak)\b/i.test(text),['proses.daftar']],
  [text=>/\b(?:ocr|scan|pindai)\b.{0,35}\b(?:gambar|foto|teks|tulisan|file)\b|\b(?:gambar|foto)\b.{0,20}\bocr\b/i.test(text),['gambar.baca','file.find']],
  [text=>/\b(?:cari|cek|baca|buka|lihat)\w*\b.{0,24}\b(?:chat|percakapan|obrolan) (?:lama|sebelumnya|terdahulu)\b/i.test(text),['chat.cari']],
  [text=>/^\s*(?:(?:tolong|coba)\s+)?cari(?:in|kan)?\s+(?:chat|obrolan|percakapan)(?:ku|nya)?\s+(?:(?:yang|kita|soal|tentang)\s+)+(?:ngomongin|ngobrolin|bahas|membahas|bicarain|\S+)/i.test(text)&&!messenger.test(text),['chat.cari']],
  [text=>/\b(?:teks|text) (?:ke|jadi|menjadi) (?:suara|audio)\b.*:/i.test(text),['suara.buat']],
  [text=>/\b(?:tutup|mati(?:in|kan)|stop|henti(?:kan|in)|berhenti(?:in|kan)?|keluar(?:in|kan)?) paksa\b|\bpaksa (?:tutup|mati(?:in|kan)?|berhenti|stop|keluar|henti(?:kan|in))\b|\bforce (?:close|quit|stop)\b|\bend task\b/i.test(text)||hang.test(text)&&end.test(text)||
    new RegExp('\\b(?:kill|henti(?:kan|in)|akhiri|stop|mati(?:in|kan)) (?:aja )?(?:proses|program|task)(?:nya)?\\b','i').test(text),['proses.hentikan','proses.daftar']],
  [text=>!/\b(?:server|localhost|port|hp|handphone|ponsel|query|kode|fungsi)\b/i.test(text)&&(
    new RegExp('\\b(?:makan|boros|habis(?:in|kan)|ngabisin|kepake|kepakai|dipakai|dipake|rakus|berat|sibuk|penuh|tinggi)\\b.{0,40}\\b'+strain+'\\b|\\b'+strain+'(?:ku|nya)?\\b.{0,40}\\b(?:kepake|kepakai|dipakai|dipake|penuh|sibuk|tinggi|100|siapa|gara|berapa)','i').test(text)||
    /\b(?:program|aplikasi|app|task|proses|software)\b.{0,30}\b(?:jalan|berjalan|running|background|latar belakang|terberat|paling (?:berat|boros|rakus))\b/i.test(text)||
    /\b(?:lemot|lelet|berat|ngelag|nge-?lag|kenceng|kencang|panas)\b.{0,50}\b(?:cek|apa yang|apa sih|siapa|mana|gara)\b/i.test(text)&&/\b(?:laptop|pc|komputer|kipas|windows|aplikasi|program)(?:ku|nya)?\b/i.test(text)),['proses.daftar']],
  [text=>!messenger.test(text)&&(/\b(?:chat|obrolan|percakapan)(?:nya|ku)?\b/i.test(text)&&/\b(?:lama|kita|riwayat|histori|history|dulu|kemarin|waktu itu|minggu lalu|bulan lalu|sebelumnya|tadi)\b/i.test(text)&&/\b(?:cari\w*|dicari|mana|tampil\w*|lihat|liat|ada|buka|yang bahas)\b/i.test(text)||
    /\b(?:dulu|kemarin|kemaren|waktu itu|pernah|sempet|sempat|minggu lalu|bulan lalu|tadi pagi|semalam)\b.{0,60}\b(?:kamu|kita|aku|saya)\b.{0,30}\b(?:ngobrol\w*|nanya\w*|tanya|bahas|jelasin|jelaskan|kasih|cerita\w*|bilang)\b.{0,80}\b(?:cari\w*|mana|lagi|tampil\w*)\b/i.test(text)||
    /\b(?:kamu|kita) (?:pernah|sempet|sempat|udah) (?:ngobrol\w*|bahas|jelasin|jelaskan|kasih)\b.{0,80}\b(?:cari\w*|mana|lagi|tampil\w*)\b/i.test(text)),['chat.cari']],
  [text=>/\b(?:program|aplikasi|app|proses)\b.{0,20}\b(?:bikin|buat|nyebabin|penyebab)\b.{0,20}\b(?:berat|lag|lemot|lambat|lelet|panas|ngadat|kenceng|kencang|berisik|penuh)\b|\b(?:laptop|pc|komputer)(?:ku|nya)?\b.{0,20}\b(?:lag|lemot|lelet|lambat|berat)\b.{0,40}\b(?:apa|program|aplikasi|cek|kenapa)\b/i.test(text)&&!/\b(?:bikinin|buatin|buatkan|bikinkan)\b/i.test(text),['proses.daftar']],
  // Looking up an earlier talk. “Kita” alone is not enough: it must be about talking.
  [text=>!messenger.test(text)&&/\b(?:kita|kamu|aku|gue|gw)\b[^\n]*\b(?:ngobrol\w*|ngomong\w*|bahas\w*|bicara\w*|diskusi\w*|obrol\w*|obrolin|tanya\w*)\b/i.test(text)&&/\b(?:lupa|cari\w*|pernah|waktu itu|kemarin|dulu|tempo hari|sebelumnya|minggu lalu)\b/i.test(text)&&!/\b(?:yuk|ayo|mau|pengen|besok|nanti)\b/i.test(text),['chat.cari']],
  [text=>/\b(?:teks|text|tulisan)(?:nya)?\b.{0,20}\b(?:dari|di|pada|from)\b.{0,15}\b(?:gambar|foto|screenshot|png|jpe?g|struk|scan)\w*/i.test(text)&&!/\b(?:css|html|react|canvas|figma|canva|tambah\w*|tulis)\b/i.test(text),['gambar.baca','file.find']],
  [text=>picture.test(text)&&/\b(?:baca\w*|teks|text|tulisan(?:nya)?|ocr|salin\w*|ekstrak\w*|isi(?:nya)?)\b/i.test(text),['gambar.baca']],
  [text=>/\b(?:voice ?over|text to speech|tts)\b/i.test(text)&&/:/.test(text)||/\b(?:jadi(?:in|kan)?|ubah(?:in)?|bikin(?:in)?|buat(?:in|kan)?|simpan|rekam\w*|baca(?:in|kan)|konversi\w*|generate)\b.{0,50}\b(?:suara|audio|wav|mp3)\b/i.test(text)&&/:|\b(?:teks|kalimat|tulisan)\b/i.test(text),['suara.buat']],
  [text=>/\b(?:daftar|apa (?:aja|saja))\b.{0,12}\bskill\b|\bskill\b.{0,12}\b(?:apa (?:aja|saja))\b/i.test(text)&&/\b(?:proyek(?:nya)?|project|kepasang|terpasang|daftar|di sini|agen|agent)\b/i.test(text)||/\b(?:buka|lihat|liat|isi(?:nya)?|tampil(?:kan|in)|baca) (?:isi )?skill [\w-]+/i.test(text),['skill.daftar','skill.lihat']],
  [text=>/\b(?:js|javascript)\b/i.test(text)&&/\b(?:jalan(?:kan|in)|run|eksekusi|tes|test|coba|uji)\b/i.test(text)&&/[:`][\s\S]*[(=;]/.test(text),['kode.jalankan']],
  [text=>!/\b(?:terbaru|terkini|rilis|di internet)\b/i.test(text)&&!/\.(?:json|lock|txt|xml|toml|kts|gradle)\b/i.test(text)&&(new RegExp('\\b'+runtime+'\\b.{0,30}\\b(?:(?:ke|ter|di)-?(?:pasang|instal{1,2})|versi|ada)\\b|\\bversi '+runtime+'\\b','i').test(text)&&/\b(?:(?:ke|ter)-?(?:pasang|instal{1,2})|laptop(?:ku)?|di sini|versi berapa|punyaku)\b/i.test(text)||/\b(?:ip(?: address)?|alamat ip)\b.{0,20}\b(?:laptop|pc|komputer)(?:ku| ini)?\b/i.test(text)),['shell.run']],
]
const {explains}=require('./phrasing.cjs')
const {readHint,externalChat}=require('./spoken-intent.cjs')
function laptopTools(text){
  if(typeof text!=='string'||text.length>900)return []
  if(explains(text)){
    const direct=text.replace(/^(?:gimana|bagaimana)(?: sih)?[, ]+/i,'')
    if(direct!==text&&/\b(?:skill|kemampuan|ram|cpu)\b/i.test(direct)&&!/\b(?:cara\w*|tips|kalau|kalo|solusi|sebaiknya|kenapa|tutorial)\b/i.test(direct)){
      const id=readHint(direct)
      if(id==='skill.daftar'||id==='proses.daftar')return [id]
    }
    return []
  }
  const external=externalChat(text)
  const phone=/\b(?:hp|hape|android|handphone|ponsel)(?:nya|ku)?\b/i.test(text)&&!/\b(?:laptop|pc|komputer|windows)\b/i.test(text)
  const explicit=[...new Set(rules.filter(([rule])=>rule(text)).flatMap(([,ids])=>ids))]
    .filter(id=>!(external&&id==='chat.cari')&&!(phone&&id.startsWith('proses.')))
  if(explicit.length){
    if(/\b(?:jangan|jgn|tanpa|(?:ga|gak|nggak|tidak) (?:usah|perlu))\b/i.test(text))return explicit.filter(id=>id==='proses.daftar'||id==='chat.cari'||id==='skill.daftar'||id==='port.list')
    return explicit
  }
  if(external||phone)return []
  const hinted=readHint(text)
  return hinted?[hinted]:[]
}
module.exports={laptopTools}
