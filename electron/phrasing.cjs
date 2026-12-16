// Everyday wording is mapped to existing commands. Nothing here adds a new permission or action.
const polite=/^(?:(?:tolong|coba|mohon|silakan|bisa|boleh|bantu|please)\s+)+/i
const particle=/\s+(?:dong|ya|yah|deh|sih|nih|aja|kak|bro)(?=[\s.?!]*$)/i
const verbs=[
  [/^(?:ketikin|tulisin)\s/i,'ketik '],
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
function mcpIntent(text){
  const value=tidy(text).replace(/[.!?\s]+$/,'').replace(/\s+/g,' ')
  const state='(?: (?:yang )?(?:sudah |udah |lagi |sedang )?(?:aktif|proyek|saya|aku|terhubung|tersedia|nyambung|jalan|ada))?'
  return new RegExp('^(?:cek|lihat|daftar|tampilkan|periksa|sebutkan|list|show) (?:daftar |semua |status )?(?:(?:server|tools?|koneksi) )?mcp(?: (?:servers?|tools?))?'+state+'$','i').test(value)||
    new RegExp('^(?:ada )?(?:(?:server|tools?|koneksi) )?mcp(?: (?:servers?|tools?))? apa (?:aja|saja)'+state+'$','i').test(value)||
    new RegExp('^(?:ada )?(?:apa (?:aja|saja) )?(?:server|tools?) mcp'+state+' apa(?: aja| saja)?$','i').test(value)
}
module.exports={lead,trailing,tidy,mcpIntent}
