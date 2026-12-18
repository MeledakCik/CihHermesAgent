// Only classify intent here. Preserve every character in the user's draft.
const {explains}=require('./phrasing.cjs')
const drafting=/\b(?:draf(?:t)?(?:nya)?|contoh|template|ide|susun(?:kan|in)?|rangkai(?:kan)?|buat(?:in|kan)?|bikin(?:in)?|tulis(?:kan|in)?)\b.{0,45}\b(?:balasan|teks|ucapan|pesan|kalimat|kata[- ]kata|email|surat|status|caption|undangan|pengumuman)\b/i
const draftOnly=/\b(?:draf(?:t)?(?:nya)?|teksnya|kata[- ]katanya|kalimatnya) (?:aja|saja|dulu)|\b(?:cukup|cuma|hanya) (?:draf(?:t)?|teks|kalimat)|\b(?:jangan|ga usah|gak usah|nggak usah|tanpa) (?:langsung |dulu )?(?:di)?(?:kirim|balas|buka|posting|unggah)\w*\b/i
const message=/\b(?:wa|whatsapp|telegram|email|pesan|chat|balas\w*|bales\w*|caption|dm|surat|reply|discord|instagram)\b/i
const explicit=/\b(?:lalu|dan|terus|trus|kemudian|sekalian|langsung|setelah itu)\s+(?:tolong\s+)?(?:kirim|buka|unggah|posting|post|balas|klik|jalankan|hapus|edit|ubah|deploy|publikasi)\w*\b|^(?:kirim\w*|posting|buka|klik|ketik\w* di|pakai (?:hp|komputer)|computer use)\b/i
const context=/\b(?:di|dari|dalam|baca|lihat|berdasarkan)\s+(?:file|folder|berkas|repo|proyek|dokumen|tab|layar|chat terakhir|pesan terakhir|inbox)\b|\b(?:di|dari) (?:notepad|word|excel|vscode)\b/i
const fresh=/\b(?:sekarang|hari ini|terbaru|terkini|cari(?:kan)? (?:referensi|sumber)|sumbernya|berita|riset|browsing|telusuri)\b/i
function replyMode(text){
  if(typeof text!=='string'||text.length>1600||/[\r\n]/.test(text))return ''
  const q=text.trim().replace(/\s+/g,' ')
  if(message.test(q)&&draftOnly.test(q))return 'draft'
  // Device words inside a request for instructions are not permission to use that device.
  if(!explicit.test(q)&&!/\b(?:lalu|kemudian|sekalian|terus|habis itu|langsung)\b/i.test(q)){
    if(/^(?:(?:tolong|coba|boleh|bisa|kasih (?:tau|tahu)|minta|aku mau (?:tanya|tau|tahu))[, ]+)*(?:(?:gimana|bagaimana) (?:sih )?(?:cara(?:nya)?|langkah\w*)|cara(?:nya)?|tutorial|panduan|tips|jelas(?:in|kan) (?:cara|langkah)\w*)\s/i.test(q)&&/\b(?:app|aplikasi|program|tutup|paksa|volume|layar|hp|ponsel|laptop|komputer|bluetooth|wifi|alarm|pengingat|browser|terminal|ram|cpu)\b/i.test(q))return 'explain'
    if(/\b(?:biasanya (?:kenapa|penyebab\w*)|penyebab\w* apa|(?:cuma|hanya) (?:mau )?(?:tanya|minta panduan))\b/i.test(q)&&!/\b(?:cek|periksa|cari|baca)\b/i.test(q))return 'explain'
    if(/^(?:tolong )?(?:jangan|jgn|(?:ga|gak|nggak|tidak) (?:usah|perlu)) (?:pernah |langsung )?(?:buka|jalankan|jalanin|nyala|mati|tutup|kirim|hapus|ketik|klik|ubah|sentuh|akses)\w*\b/i.test(q))return 'explain'
  }
  if(explicit.test(q)||context.test(q)||/\b(?:buat|bikin)(?:in|kan)? (?:fitur|bot|aplikasi|website|kode|script|skrip|program|form)\b/i.test(q))return ''
  if(drafting.test(q)&&message.test(q)&&!/\b(?:file|folder|proyek|jadwal|alarm|pengingat|timer)\b/i.test(q))return 'draft'
  if(fresh.test(q)||/\b(?:deep research|riset mendalam)\b/i.test(q)||/https?:\/\/|\b(?:proyek|repo|folder|file|terminal|berkas|kode ini|layar|tab aktif|di laptop|di komputer)\b/i.test(q))return ''
  const question=q.replace(/^(?:siapa (?:yang )?(?:tau|tahu)(?: sih)?|(?:aku|saya|gue|gw) (?:ingin|mau) tanya)[,\s]+/i,'')
  if((explains(question)&&/\b(?:cara\w*|apa (?:itu|arti\w*|maksud\w*|fungsi\w*|beda\w*)|beda\w*|jelas(?:in|kan)|tips|tutorial|pengertian)\b/i.test(question))||
     /\b(?:gimana|bagaimana|gmn) (?:sih )?(?:cara(?:nya)?|langkahnya)|\bcara(?:nya| aman(?:nya)?) (?:gimana|bagaimana|gmn)/i.test(question))return 'explain'
  return ''
}
module.exports={replyMode}
