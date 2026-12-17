// Everyday wording is mapped to existing commands. Nothing here adds a new permission or action.
const polite=/^(?:(?:tolong|coba|mohon|silakan|bisa|boleh|bantu|please)\s+)+/i
const particle=/\s+(?:dong|ya|yah|deh|sih|nih|aja|kak|bro)(?=[\s.?!]*$)/i
const verbs=[
  [/^(?:ketikin|tulisin)\s(?!(?:pesan|surat|caption|e-?mail|balasan|ucapan|teks|kalimat|cerita|puisi|pantun|artikel|undangan|pengumuman)\b)/i,'ketik '],
  [/^(?:pencet(?:in|kan)?|tap|klikin|klikkan|tekankan)\s/i,'klik '],
  [/^(?:liat(?:in)?|lihatin|lihatkan|kasih liat|kasih lihat|tampilin|tunjukin|cekin)\s/i,'lihat '],
  [/^(?:geser|gulirkan|scrollin|skrol)\s(?=(?:ke\s+)?(?:atas|bawah|awal|akhir)\b)/i,'gulir '],
  [/^(?:pindah|beralih|balik)\s+ke\s/i,'pindah ke ']
]
function trailing(text){
  let value=text,next
  while((next=value.replace(particle,''))!==value)value=next
  return value
}
// Leading words only, so text the user wants typed is never rewritten.
function lead(text){
  let value=String(text||'').trim().replace(polite,'')
  for(const [from,to] of verbs)value=value.replace(from,to)
  const ask=/^(?:ada\s+)?(tombol|kontrol|kolom)\s+apa\s+(?:aja|saja)\s+(?:(?:yang\s+)?(?:ada|terlihat|kelihatan)\s+)?(?:di\s+)?(.+)$/i.exec(value)
  return ask?'lihat '+ask[1]+' di '+ask[2]:value
}
const tidy=text=>trailing(lead(text))
// “Cara hapus akun”, “kenapa upload gagal”, “apa itu payment gateway”: the person wants to know something.
// A second part that orders something (“jelasin terus hapus …”) makes it a request again.
const opens=/^\s*(?:(?:tolong|coba|bisa|boleh|bantu|cik|hai|halo|please)[\s,]+)*(?:(?:buat|untuk) apa(?: sih)? (?:aku|saya|gue|gw|kita|harus|perlu)|apa (?:itu|sih|arti\w*|maksud\w*|fungsi\w*|guna\w*|beda\w*|perbedaan|kelebihan|kekurangan)|apa(?:kah)? perlu|jelas(?:kan|in)|terangkan|(?:kenapa|mengapa|knp)(?! (?:ga|gak|g|nggak|ngga|enggak|tidak|tak) (?:kamu|km|lu|lo|langsung|sekalian|coba|di\w+) )|beda(?:nya)?|perbedaan|kelebihan|kekurangan|cara\w*|(?:gimana|gmn|bagaimana)(?! (?:kalau|kalo|klo|jika))|tips|pengertian|(?:kasih|kasi|beri)\s*(?:tahu|tau)\s+(?:(?:aku|saya|gue|gw|dulu)\s+)*(?:cara|langkah)\w*(?:-langkah\w*)?|(?:(?:aku|saya|gue|gw)\s+)?(?:lagi\s+|masih\s+)?bingung (?:mau|cara\w*|gimana|kenapa|harus|soal))\b/i
const orders=/(?:[,.;?!:\n]\s*|\b(?:lalu|terus|trus|kemudian|habis itu|abis itu|setelah itu|sekalian|dan|abis|langsung|tolong|please)\s+)(?:tolong\s+|langsung\s+|coba\s+|kamu\s+|aja\s+|bantu\s+|sekalian\s+)*(?:hapus\w*|delete|wipe|format|restart|shutdown|upload|unggah\w*|publish|deploy\w*|bayar\w*|beli\w*|buy|checkout|kirim\w*|send|jalankan|jalanin|lakukan|lakuin|kerjakan|kerjain|eksekusi|buka|klik|isi|ketik|login|masuk|submit)\b/i
const explains=text=>opens.test(String(text||''))&&!orders.test(String(text||''))
function mcpIntent(text){
  const value=tidy(text).replace(/[.!?\s]+$/,'').replace(/\s+/g,' ')
  const state='(?: (?:yang )?(?:sudah |udah |lagi |sedang )?(?:aktif|proyek|saya|aku|terhubung|tersedia|nyambung|jalan|ada))?'
  return new RegExp('^(?:cek|lihat|daftar|tampilkan|periksa|sebutkan|list|show) (?:daftar |semua |status )?(?:(?:server|tools?|koneksi) )?mcp(?: (?:servers?|tools?))?'+state+'$','i').test(value)||
    new RegExp('^(?:ada )?(?:(?:server|tools?|koneksi) )?mcp(?: (?:servers?|tools?))? apa (?:aja|saja)'+state+'$','i').test(value)||
    new RegExp('^(?:ada )?(?:apa (?:aja|saja) )?(?:server|tools?) mcp'+state+' apa(?: aja| saja)?$','i').test(value)
}
module.exports={lead,trailing,tidy,mcpIntent,explains}
