// Only classify intent here. Preserve every character in the user's draft.
const {explains}=require('./phrasing.cjs')
const {clarifyControl,windowClause}=require('./device-context.cjs')
const {externalChat}=require('./spoken-intent.cjs')
const drafting=/\b(?:draf(?:t)?(?:nya)?|contoh|template|ide|susun(?:kan|in)?|rangkai(?:kan)?|buat(?:in|kan)?|bikin(?:in)?|tulis(?:kan|in)?)\b.{0,45}\b(?:balasan|teks|ucapan|pesan|kalimat|kata[- ]kata|email|surat|status|caption|undangan|pengumuman)\b/i
const draftOnly=/\b(?:draf(?:t)?(?:nya)?|teksnya|kata[- ]katanya|kalimatnya) (?:aja|saja|dulu)|\b(?:cukup|cuma|hanya) (?:draf(?:t)?|teks|kalimat)|\b(?:jangan|ga usah|gak usah|nggak usah|tanpa) (?:langsung |dulu )?(?:di)?(?:kirim|balas|buka|posting|unggah)\w*\b/i
const message=/\b(?:wa|whatsapp|telegram|email|pesan|chat|balas\w*|bales\w*|caption|dm|surat|reply|discord|instagram)\b/i
const explicit=/\b(?:lalu|dan|terus|trus|kemudian|sekalian|langsung|setelah itu)\s+(?:tolong\s+)?(?:kirim|buka|unggah|posting|post|balas|klik|jalankan|hapus|edit|ubah|deploy|publikasi)\w*\b|^(?:kirim\w*|posting|buka|klik|ketik\w* di|pakai (?:hp|komputer)|computer use)\b/i
const context=/\b(?:di|dari|dalam|baca|lihat|berdasarkan)\s+(?:file|folder|berkas|repo|proyek|dokumen|tab|layar|chat terakhir|pesan terakhir|inbox)\b|\b(?:di|dari) (?:notepad|word|excel|vscode)\b/i
const fresh=/\b(?:sekarang|hari ini|terbaru|terkini|cari(?:kan)? (?:referensi|sumber)|sumbernya|berita|riset|browsing|telusuri)\b/i
// These sequences can close the wrong foreground window. Keep the reply in chat.
function closeSequence(q){
  if(typeof q!=='string'||q.length>240||/[\r\n]|\b(?:akun|sesi|log ?in|log ?out|sign (?:in|out)|sandi|password|otp)\b/i.test(q))return false
  if(!/^(?:(?:coba|tolong|bisa|mohon|bantu)[, ]+)*(?:klik|buka|tekan|gunakan|pakai|pencet|lihat|pilih|tutup)\b/i.test(q.trim()))return false
  const context=/\b(?:task ?manager|menu (?:start|tugas)|taskbar|tombol|jendela|aplikasi(?:nya)?|program(?:nya)?|proses|pop-up|keyboard|shortcut)\b/i
  if(/^(?:tolong |coba )?tutup paksa (?:proses|program) (?:pid )?\d+\s*[.!?]*$/i.test(q))return false
  return (context.test(q)||/\balt\s*\+\s*f4\b/i.test(q))&&/\b(?:alt\s*\+\s*f4|end task|close window|exit|keluar dari aplikasi|memaksa berhenti|(?:ditutup|tutup|menutup)(?:nya)? (?:manual|paksa)|menutupnya|tutup paksa|paksa tutup)\b/i.test(q)
}
const localReplies={
  cancelControl:'Baik, saya tidak menjalankan tindakan itu.',
  choosePhone:'Di HP, aplikasi atau tombol mana yang kamu maksud? Sebutkan nama yang terlihat di layar. Saya belum menyentuh HP.',
  chooseSurface:'Pilih satu perangkat dulu, HP atau laptop. Sebutkan juga tindakan yang kamu inginkan.',
  closeGuide:'Belum ada aplikasi yang saya tutup. Simpan pekerjaan dulu. Untuk menutup manual, pilih jendelanya lalu tekan Alt+F4. Kalau aplikasinya macet, buka Task Manager dengan Ctrl+Shift+Esc dan pilih prosesnya sebelum memilih End Task. Perubahan yang belum disimpan bisa hilang. Aplikasi mana yang ingin kamu tutup?',
  chooseHistory:'Mau cari obrolan tentang apa? Misalnya, ketik “cari chat lama tentang jadwal magang”. Belum ada riwayat yang saya buka.',
  chooseDevice:'Mau cek aplikasi yang aktif di HP atau di laptop? Cukup jawab “HP” atau “laptop”.',
  chooseTarget:'Yang kamu maksud yang mana? Sebutkan nama aplikasi, file, atau penerima dan tindakan yang kamu inginkan. Belum ada tindakan yang saya jalankan.',
  chooseChat:'Mau cari pesan di HP atau di aplikasi desktop? Sebutkan perangkat, nama aplikasi, dan kata kuncinya. Riwayat obrolan CikHarmes terpisah dari pesan di aplikasi itu.',
  phoneRam:'Saya belum bisa mengukur RAM tiap aplikasi di HP. Kalau kamu sebutkan merek dan versi Android, saya bisa bantu cari menu penggunaan memorinya.'
}
const polite=/^(?:(?:tolong|coba|mohon|bantu|bisa|boleh|kamu|minta|ayo|yuk)[, ]+)+/i
function needsDevice(q){
  if(/^(?:(?:eh|bro|kak|tolong|cek|lihat|kasih tau|kasih tahu)[, ]+)*(?:(?:apa|siapa) (?:yang )?(?:lagi |sedang )?(?:aktif|tampil|muncul) di layar|(?:app|aplikasi) apa (?:lagi )?(?:yang )?(?:buka|terbuka|tampil|aktif) di depan)(?: sekarang)?$/i.test(q))return true
  if(!/\b(?:apa|mana|info|nama|gimana|which|what|show me|tell me)\b/i.test(q))return false
  if(/\b(?:hp|hape|handphone|ponsel|gawai|android|smartphone|laptop|pc|komputer|windows|monitor|mac|browser|tab|foto|gambar|film|video|lagu|game|web|file|folder|kode|website|menu|situs)(?:ku|nya)?\b/i.test(q))return false
  if(/\b(?:cara|tips|buka|jalankan|kirim|bikin|buat|lalu|kemudian|sekalian)\b/i.test(q))return false
  const app=/\b(?:app|aplikasi)(?:nya)?\b/i.test(q)
  const front=/\b(?:paling (?:atas|depan)|di (?:depan|atas)|top app|on top|terdepan)\b/i.test(q)
  return (app&&/\b(?:di layar|di home screen)\b/i.test(q))||(front&&(app||/\b(?:layar|muncul|top)\b/i.test(q)))
}
function replyMode(text){
  if(typeof text!=='string'||text.length>1600||/[\r\n]/.test(text))return ''
  const q=text.trim().replace(/\s+/g,' ')
  // “Ajari: X => Y” saves a project lesson; it is not a request to be taught.
  if(/^(?:ajari(?:n)?|ajarkan|lupakan)\s*:.+=>/i.test(q))return ''
  if(message.test(q)&&draftOnly.test(q))return 'draft'
  if(/^(?:(?:maaf(?:in)?|ya|tolong|mohon|duh|ayo|bro|eh|kak|coba)[, ]+)*(?:jangan|jgn|(?:ga|gak|nggak|tidak) (?:usah|perlu)) (?:langsung |dulu )?(?:tutup|close|matikan|minimi[sz]e|kecilin|buka|ketik|klik|tap)\w*\b/i.test(q))return 'explain'
  const core=q.replace(polite,'').replace(/[.!?]+$/,'').replace(/ (?:aja|saja|dulu|ya|dong)$/i,'')
  if(/^(?:jangan|jgn|(?:ga|gak|nggak|tidak) (?:usah|perlu)) (?:langsung |dulu )?(?:cek|cari|baca|lihat|periksa|kecil|minim|turun|naik|pelan|pencet|tekan)\w*\b/i.test(core))return 'explain'
  if(/^(?:(?:aku|saya|gue|gw) (?:mau|pengen|ingin) )?(?:belajar (?:cara|gimana)|ajari(?:n)?|ajarkan|kasih (?:tau|tahu) (?:cara|gimana)|pandu(?:an)? (?:cara|untuk))\b/i.test(core)&&/\b(?:aplikasi|app|program|jendela|laptop|komputer|windows|macet|hang|hp|tutup|buka|minimize)\b/i.test(core)&&!explicit.test(q))return 'explain'
  // Embedded questions ("mau tau cara ...") still only ask for instructions.
  if(/\b(?:(?:mau|pengen|ingin|boleh|bisa|kasih|beri) (?:tau|tahu|tanya) (?:gimana |bagaimana )?(?:cara\w*|langkah\w*)|apa (?:aja |saja )?(?:cara\w*|langkah\w*)|gimana (?:sih )?(?:kalau|kalo))\b/i.test(core)&&/\b(?:app|aplikasi|program|proses|ngehang|macet|hang|force close|windows|task ?manager)\b/i.test(core)&&!explicit.test(q))return 'explain'
  const how=/\b(?:ajari(?:n)?|ajarkan|tutorial|panduan|langkah\w*|cara(?:nya)?|secara manual)\b/i.test(core)
  const manual=/\b(?:stop|end task|henti\w*|menghentikan|tutup\w*|menutup|force close|macet|hang|ngehang|stuck|riwayat chat|chat (?:lama|sebelumnya|lampau))\b/i.test(core)
  if(how&&/\b(?:apps?|aplikasi|software|program)\b/i.test(core)&&/\b(?:laptop|komputer|hp|android|ponsel|windows|hape|pc)(?:ku|nya)?\b/i.test(core)&&!explicit.test(q))return 'explain'
  if(!explicit.test(q)&&/\b(?:gimana|bagaimana)\b/i.test(core)&&/\btab\b/i.test(core)&&/\b(?:hp|ponsel|android|hape)\b/i.test(core))return 'explain'
  if(how&&manual&&!explicit.test(q))return 'explain'
  if(how&&/\b(?:minimi[sz]e|kecil(?:kan|in)|task ?bar|close|hide|layar|tab|kontrol|mengecilkan)\b/i.test(core)&&!explicit.test(q))return 'explain'
  if(/\b(?:tutup|close|minimize|kecilin)\b.+\b(?:tapi )?(?:jangan|batal)\b/i.test(core)&&!/\bjangan (?:di)?tutup(?:in)?[.?! ]*$/i.test(core))return 'chooseTarget'
  // Every window at once is one known, reversible action: it shows the desktop.
  if(/^(?:(?:tolong|coba|bantu|mau|bisa) )*(?:minimi[sz]e|minimalkan|kecilkan|kecilin|sembunyikan|sembunyiin) semua(?:nya)?(?: (?:jendela|aplikasi|windows?|app|program)(?:nya)?)?(?: (?:yang )?(?:lagi )?(?:kebuka|terbuka|dibuka|aktif))?$/i.test(core))return ''
  const targetClause=windowClause(core)
  if(!how&&/^(?:(?:mau|tolong|coba|aku|ingin|bantu|bisa) )*(?:minimi[sz]e|tutup(?:in)?|close|kecilkan|kecilin)\b.+\b(?:semua|kecuali|dan|atau|sama|serta)\b/i.test(targetClause)&&!/\b(?:lalu|buka|kemudian|terus|setelah)\b/i.test(core))return 'chooseTarget'
  if(closeSequence(q))return 'closeGuide'
  const clarify=clarifyControl(q)
  if(clarify)return clarify
  if(!how&&needsDevice(core))return 'chooseDevice'
  if(!how&&!externalChat(core)&&/\b(?:akses|lihat|info|baca|cari|tampilkan)\b/i.test(core)&&/\b(?:riwayat )?(?:chat|obrolan|percakapan|diskusi)(?: lama| sebelumnya| lampau)? (?:sama|dengan|bersama) (?:asisten|cikharmes)(?: laptop)?$/i.test(core))return 'chooseHistory'
  if(/^kalau (?:mau |ingin )?(?:tutup|minimize|hapus|kirim)\b/i.test(core))return 'explain'
  if(/^(?:tutup(?:in)?|close|hapus(?:in)?|kirim(?:kan|in)?|minimize|kecil(?:in|kan)|stop|hentikan)(?: (?:aja|saja))?(?: (?:aplikasi|app|file|program|jendela|pesan))? (?:yang )?(?:tadi|itu|ini|barusan|tadi itu|itu tadi|sebelumnya)$/i.test(core))return 'chooseTarget'
  if(/^(?:kecil(?:kan|in)|kurangi|perkecil|minimize|tutup|close)\b.{1,60}\batau\b/i.test(core))return 'chooseTarget'
  if(externalChat(core)&&/^(?:cek|cari|lihat|baca|temukan)\w*\b.*\b(?:chat|percakapan|obrolan) (?:lama|sebelumnya|terdahulu)\b/i.test(core)&&!/\b(?:hp|android|ponsel|laptop|pc|komputer|desktop)\b/i.test(core))return 'chooseChat'
  if(/\b(?:hp|hape|handphone|android|ponsel)(?:ku|nya)?\b/i.test(core)&&/\b(?:memori|ram)\b/i.test(core)&&/\b(?:menguras|makan|memakan|boros|nyedot|ngabisin|pakai|kepake)\b/i.test(core)&&!/\b(?:laptop|pc|komputer|windows)\b/i.test(core))return 'phoneRam'
  // Device words inside a request for instructions are not permission to use that device.
  if(!explicit.test(q)&&!/\b(?:lalu|kemudian|sekalian|terus|habis itu|langsung)\b/i.test(q)){
    if(/^(?:(?:tolong|coba|boleh|bisa|kasih (?:tau|tahu)|minta|aku mau (?:tanya|tau|tahu))[, ]+)*(?:(?:gimana|bagaimana) (?:sih )?(?:cara(?:nya)?|langkah\w*)|cara(?:nya)?|tutorial|panduan|tips|jelas(?:in|kan) (?:cara|langkah)\w*)\s/i.test(q)&&/\b(?:app|aplikasi|program|tutup|paksa|volume|layar|hp|ponsel|laptop|komputer|bluetooth|wifi|alarm|pengingat|browser|terminal|ram|cpu)\b/i.test(q))return 'explain'
    if(/\b(?:biasanya (?:kenapa|penyebab\w*)|penyebab\w* apa|(?:cuma|hanya) (?:mau )?(?:tanya|minta panduan))\b/i.test(q)&&!/\b(?:cek|periksa|cari|baca)\b/i.test(q))return 'explain'
    if(/^(?:tolong )?(?:jangan|jgn|(?:ga|gak|nggak|tidak) (?:usah|perlu)) (?:pernah |langsung )?(?:buka|jalankan|jalanin|nyala|mati|tutup|kirim|hapus|ketik|klik|ubah|sentuh|akses)\w*\b/i.test(q))return 'explain'
  }
  if(explicit.test(q)||context.test(q)||/\b(?:buat|bikin)(?:in|kan)? (?:fitur|bot|aplikasi|website|kode|script|skrip|program|form)\b/i.test(q))return ''
  const draftChat=/\b(?:draf(?:t)?(?:nya)?|contoh|susun(?:in|kan)?|rangkai(?:kan)?)\s+(?:(?:teks|pesan|balasan|buat|untuk|isi)\s+){0,3}(?:chat|wa|whats ?app|telegram|dm)\b/i
  const composeChat=/^(?:bikin(?:in|kan)?|buat(?:in|kan)?|tulis(?:in|kan)?) (?:aku |saya )?(?:chat|pesan) (?:wa|whats ?app|telegram)\b/i.test(core)&&!/\b(?:kirim\w*|buka|klik|balas\w*|grup|bot|aplikasi)\b/i.test(core)
  if((drafting.test(q)||draftChat.test(q)||composeChat)&&message.test(q)&&!/\b(?:file|folder|proyek|jadwal|alarm|pengingat|timer)\b/i.test(q))return 'draft'
  if(fresh.test(q)||/\b(?:deep research|riset mendalam)\b/i.test(q)||/https?:\/\/|\b(?:proyek|repo|folder|file|terminal|berkas|kode ini|layar|tab aktif|di laptop|di komputer)\b/i.test(q))return ''
  const question=q.replace(/^(?:siapa (?:yang )?(?:tau|tahu)(?: sih)?|(?:aku|saya|gue|gw) (?:ingin|mau) tanya)[,\s]+/i,'')
  if((explains(question)&&/\b(?:cara\w*|apa (?:itu|arti\w*|maksud\w*|fungsi\w*|beda\w*)|beda\w*|jelas(?:in|kan)|tips|tutorial|pengertian)\b/i.test(question))||
     /\b(?:gimana|bagaimana|gmn) (?:sih )?(?:cara(?:nya)?|langkahnya)|\bcara(?:nya| aman(?:nya)?) (?:gimana|bagaimana|gmn)/i.test(question))return 'explain'
  return ''
}
// A short answer can only complete our immediately preceding read-only question.
// Never carry forward an action, an app name, or permission from another turn.
function followDevice(text,history){
  if(!Array.isArray(history)||history.length<2||typeof text!=='string')return text
  const reply=history.at(-1),question=history.at(-2)
  if(reply?.role!=='assistant'||reply.text!==localReplies.chooseDevice||question?.role!=='user'||typeof question.text!=='string')return text
  const choice=/^(?:di |yang )?(hp|hape|ponsel|android|laptop|komputer|pc|windows)(?:ku|nya)?(?: (?:aja|saja|dong|ya|dulu))*[.!]*$/i.exec(text.trim())
  if(!choice||replyMode(question.text)!=='chooseDevice')return text
  return /^(hp|hape|ponsel|android)$/i.test(choice[1])?'cek aplikasi yang aktif di HP':'cek aktivitas laptop'
}
module.exports={replyMode,closeSequence,localReplies,followDevice}
