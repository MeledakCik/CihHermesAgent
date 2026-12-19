// Local app names only. Never include a document title, path, package list or serial in the model prompt.
const {tidy}=require('./phrasing.cjs')
const phone=/\b(?:hp|hape|ponsel|android|smartphone|handphone)(?:ku|nya)?\b/i
const windows=/\b(?:laptop|pc|komputer|windows)(?:ku|nya)?\b/i
function inventoryIntent(text){
  if(typeof text!=='string'||text.length>155||/[\n\r:;/"“]/.test(text))return null
  const q=tidy(deviceQuestion(text))
    .replace(/^(?:please )?(?:show me|list|show) (?:the |all )?installed apps on (?:my |this )?(?:phone|android)(?: please)?$/,'daftar aplikasi di hp')
    .replace(/\b(?:udah|sudah) di-(?=hp|hape|ponsel|android)/g,'terpasang di ')
    .replace(/\bsoftware\b/g,'program')
    .replace(/^(?:bantu |tolong )?(?:buat(?:kan|in)?|beri(?:kan)?|kasih|susun(?:kan)?) (?=(?:daftar|list) (?:app|aplikasi|program)\b)/,'')
    .replace(/^(?:aku|gue|gw|saya) (?:mau|ingin|butuh|pengen) (?:cek|lihat|liat|tahu|tau)(?: dulu)? /,'')
    .replace(/,? (?:tolong|bantu(?: kasih (?:tau|tahu))?)$/,'')
    .replace(/^(?:(?:tolong|coba|boleh) )?(?:siap(?:in|kan)|tampil(?:in|kan)|kasi(?:h)? liat|kasih lihat|sebut(?:in|kan)|list(?:in)?)(?: dulu| dong| deh)? (?=(?:daftar|semua|app|aplikasi|program)\b)/,'daftar ')
    .replace(/ (?:mau |pengen |ingin )?(?:aku|gue|saya|gw) (?:lihat|liat|cek)(?: dulu)?$/,'')
    .replace(/ (?:biar|supaya) (?:aku |gue |saya |gw )?(?:(?:ga|gak|nggak|tidak) (?:bingung|pusing|lupa)|(?:tau|tahu|ingat|inget))$/,'')
    .replace(/\b(?:dibuka|open)\b/g,'terbuka')
    .replace(/\b(aplikasi|app|program)nya\b/g,'$1')
    .replace(/\b(?:laptop|komputer) windows\b/g,'laptop')
    .replace(/\b(?:hp|ponsel|smartphone) android\b/g,'hp')
    .replace(/\b(?:lagi|sedang) (?:jalan|running)\b/g,'berjalan')
    .replace(/\b(?:ke|ter|di)[ -]install?\b/g,'terpasang')
    .replace(/\b(?:nama|namanya|listnya)\b/g,' ')
    .replace(/^(?:tunjukin|keluarin|tampilin|spill|sebutin|lihatkan|liatin|munculin|kasih lihat|kasih daftar) /,'daftar ')
    .replace(/^(?:ai[, ]+)?(?:(?:kasih|mau|ingin) (?:tau|tahu)(?:in)?|kasih)(?: (?:aku|saya|gue|gw))? /,'')
    .replace(/,? (?:kasih (?:tau|tahu)|aku mau lihat daftarnya|jangan (?:cuma saran|kasih saran dulu))$/,'')
    .replace(/^(cek|lihat) dulu,? /,'$1 ')
    .replace(/ (?:ya|gak|ga|nggak)[, ]*$/,'').trim()
  if(!/\b(?:apps?|aplikasi|program|jendela)\b/.test(q)||phone.test(q)===windows.test(q))return null
  const device=phone.test(q)?'phone':'windows'
  const core=q.replace(/\bmasuk ke (?=(?:hp|android|ponsel|hape|windows|laptop|komputer|pc)\b)/g,'ada di ')
    .replace(/\b(?:di |pada |dari )?(?:perangkat )?(?:hp|hape|ponsel|android|smartphone|handphone|laptop|pc|komputer|windows)(?:ku|nya| ini| saya| aku| gue| gw)?\b/g,' ')
    .replace(/\b(?:apa(?:an)?|aja|saja|sih|dong|yang|yg|semua|ada|terpasang|(?:ke|di|ter)install?|bisa|dipakai|tersedia|sudah|udah|sekarang|saat ini|lagi|sedang|masih|berjalan|terbuka|kebuka|aktif)\b/g,' ')
    .replace(/\s+/g,' ').trim()
  if(!/^(?:(?:kasih tau|kasih tahu|cek|lihat|baca|daftar|daftarkan|sebutkan|tampilkan|tunjukkan|list|listin|info|periksa) )*(?:apps?|aplikasi|program|jendela)$/.test(core))return null
  const open=/\b(?:jendela|aktif|terbuka|kebuka|berjalan)\b/.test(q)
  if(open&&device==='phone')return null // foreground status has a narrower, read-only permission
  if(!open&&!/\b(?:terpasang|(?:ke|di|ter)install?|tersedia|ada|daftar|list|listin|semua|dipakai|apa (?:aja|saja))\b/.test(q))return null
  return {device,open}
}
const clean=s=>typeof s==='string'&&/^[\p{L}\d][\p{L}\d ._()+-]{0,64}$/u.test(s)&&!/\b(?:uninstall|readme|setup|support|password|passkey|authenticator|bitwarden|keepass|bank|banking|wallet|1password|lastpass|dana|ovo|bca|gopay|paypal|codex|claude|cikharmes)\b/i.test(s)
const names=values=>[...new Set((values||[]).filter(clean))].sort((a,b)=>a.localeCompare(b,'id'))
function catalog(label,values){
  const safe=names(values)
  if(!safe.length)return 'Belum ada aplikasi yang bisa ditampilkan untuk '+label+'.'
  const shown=safe.slice(0,60)
  return label+' · '+safe.length+' aplikasi'+(shown.length<safe.length?' (60 pertama)':'')+'\n\n'+shown.map(name=>'- '+name).join('\n')
}
// Only match an entire app name. "Code" inside "Code Studio" is not a request to launch Code.
function selectNamed(task,available){
  const tokens=String(task).toLowerCase().replace(/[^\p{L}\d+]+/gu,' ').trim()
  const found=names(available).map(name=>({name,token:name.toLowerCase().replace(/[^\p{L}\d+]+/gu,' ').trim()}))
    .filter(({token})=>token.length>2&&(' '+tokens+' ').includes(' '+token+' '))
    .sort((a,b)=>b.token.length-a.token.length)
  return found.filter((a,i)=>!found.slice(0,i).some(b=>(' '+b.token+' ').includes(' '+a.token+' '))).map(x=>x.name)
}
// Strip conversational framing only at the beginning. Never remove negation,
// quoted instructions, or text the user wants sent or typed.
function lead(text){
  return text.trim().replace(/^(?:(?:eits|yah|hey|hai|halo|helo|hello|hi|eh|oi|duh|waduh|wih|wah|siap|man|yo|ok|oke|nah|hati-hati|guys|kakak|kak|bang|gan|bro|sis|bos|maaf|maap|maafin aku|permisi|cik ?hermes|dong|ya)[,! ]+)+/i,'')
}
// Ask locally before selecting a device, app or UI target. Text to send,
// type or draft is deliberately left to its own parser.
function clarifyControl(text){
  if(typeof text!=='string'||text.length>1500)return ''
  // A refusal to stop an app or change power state must not become an
  // offered action, even when the sentence addresses the device by name.
  const refusal=lead(text).toLowerCase()
  if(/^(?:(?:tolong|coba|please)[, ]+)*(?:jangan|jgn|(?:ga|gak|nggak|tidak|enggak) (?:usah|perlu|jadi)|batal(?:kan|in)?)\b/.test(refusal)&&
     /\b(?:nyetop|stop|henti\w*|berhenti\w*|menghentikan|ngekill|kill|end task|restart|reboot|shutdown|shut down|sleep|log ?off|mulai ulang|nyalain ulang|matiin|matikan)\b/.test(refusal)&&
     !/\b(?:tulis\w*|salin|kirim|pesan|draf\w*|contoh|kode|tutorial)\b/.test(refusal))return 'cancelControl'
  // Quoting a relative reference doesn't make it a named button. Only
  // recognize the reference after a direct control verb, never in a draft.
  if(!/\b(?:tulis\w*|ketik\w*|salin|kirim|pesan|draf\w*|contoh|cara|panduan|tutorial)\b/i.test(text)&&
     /\b(?:pencet|pilih|klik|ketuk|tap|tekan|buka)(?: (?:tombol|tab|menu|ikon|aplikasi|yang))*\s+["'“‘](?:yang )?(?:tadi|itu|ini|barusan|sebelumnya|di situ|di sana)["'”’]/i.test(text))return phone.test(text)?'choosePhone':'chooseTarget'
  // A location without a label can never identify a phone control. Keep
  // "tap ... di HP" out of the Windows click parser even with punctuation.
  if(text.length<=185&&!/[\n\r"“]|\b(?:tulis\w*|ketik\w*|kirim\w*|salin|pesan|draf\w*|contoh|cara|tutorial|panduan|ajari\w*)\b/i.test(text)){
    if(/^(?:(?:tolong|mohon|coba) )*(?:batal(?:in|kan)? (?:dulu )?(?:aplikasi|app|program)|(?:ga|gak|nggak|tidak) jadi\b.*\b(?:jalan(?:kan|in)|buka|nyalain|start))\b/.test(refusal))return 'cancelControl'
    if(/\b(?:atau|ataupun)\b/.test(refusal)&&/\b(?:ditutup|di[ -]?close|dikecilkan|dikecilin|diminimalkan|di[ -]?minimi[sz]e)\b/.test(refusal))return phone.test(text)?'choosePhone':'chooseTarget'
    if(phone.test(text)&&/\b(?:klik|ketuk|tap|pencet|tekan|pilih)(?: (?:aja|dulu|saja))? (?:tombol|menu|tab|ikon|simbol)(?: (?:yg|yang|di|ada|sebelah|paling|sedang|lagi|bagian|menyala|nyala|layar|pojok|sudut))* (?:atas|bawah|kiri|kanan|tengah|samping)\b/.test(refusal))
      return windows.test(text)?'chooseSurface':'choosePhone'
  }
  if(text.length>185||/[\r\n:"“]/.test(text))return ''
  if(phone.test(text)&&/^(?:(?:tolong|bantu|coba|mohon|please|bisa|kamu)[, ]+)*(?:klik|pilih|pencet|tekan|tap|ketuk)\b/i.test(lead(text))&&
     /\b(?:yg|yang) (?:tadi|barusan|itu|ini|di sana|di situ)\b/i.test(text))return 'choosePhone'
  if(phone.test(text)&&/\b(?:ajari|ajarin|tutorial|caranya|panduan|cara)\b/i.test(text)&&
     !/^(?:(?:tolong|bantu|coba) )*(?:buka|ketuk|klik|pencet|jalankan)\b/i.test(lead(text))&&
     !/\b(?:tulis\w*|draf\w*|salin|kirim|pesan|ketik\w*|lalu|sekalian|kemudian)\b/i.test(text))return 'explain'
  const q=tidy(lead(text).toLowerCase().replace(/[.?!]+$/,''))
    .replace(/^(?:aku |gue |gw |saya )?(?:mau|ingin|pengen) /,'')
    .replace(/ (?:dulu|aja|dong|ya|nih|deh)$/,'')
  if(/\b(?:tulisin|tulis|bilang|ketikkan|ketik|salin|kirim|draft|draf|contoh|pesan|caption|kode|skrip|tutorial|cara|caranya|panduan|ajari|ajarin|jelaskan|jelasin)\b/.test(q))return ''
  // A complaint about being unable to do something is not a direct request.
  if(/^(?:(?:aku|saya|gue|gw|kok|kenapa|ko|ini) )*(?:(?:belum|ga|gak|nggak|enggak|tidak) bisa|gabisa|gakbisa) (?:di[ -]?)?(?:tutup|close|klik|tekan|minimi[sz]e|kecilkan|kecilin|sembunyikan|pencet)\b/.test(q))return 'explain'
  const command=/\b(?:close|(?:menutup|ditutup|tutup)\w*|(?:mem|di)?buka\w*|(?:me|di)?minimi[sz]e|minimalin|(?:me|di)?minimalkan|(?:mengecil|dikecil|kecil)(?:in|kan)|sembunyikan|(?:meng|di)?klik|memilih|(?:di)?pilih|tap|ketuk|pencet|tekan|pindah)\b/
  if(/\b(?:jangan|jgn|(?:ga|gak|nggak|tidak) (?:perlu|usah)) (?:lagi |jadi |langsung )?(?:di[ -]?)?(?:stop|hentikan|mati(?:kan|in)|kunci|menutup|tutup|close|minimi[sz]e|minimalkan|sembunyi|menyembunyi|mengecil|ngecil|kecilin|kecilkan|buka(?! (?:full ?screen|layar penuh)$)|klik|tekan|sentuh|pilih|ketuk|pencet|tap)\w*\b/.test(q)&&!/^(?:(?:bisa|coba|tolong|mohon|bantu) )*(?:minimi[sz]e|minimalkan|kecilin|kecilkan)\b.+\bjangan (?:di)?tutup(?:in)?$/.test(q))return 'cancelControl'
  if(command.test(q)&&/\b(?:gak|ga|nggak|enggak|tidak) jadi\b|\b(?:gajadi|gakjadi|batal(?:kan|in)?)\b/.test(q))return 'cancelControl'
  if(phone.test(q)&&windows.test(q)&&/\b(?:atau|sama|ataupun)\b/.test(q)&&(command.test(q)||/\b(?:cek|aktif|lihat|aplikasi)\b/.test(q)))return 'chooseSurface'
  if(/\b(?:pilih|tutup|tutupin|close|minimi[sz]e|minimalkan|kecilkan|kecilin|kurangi|sembunyikan|pencet|klik|tap|ketuk|tekan)\b/.test(q)&&/\b(?:atau|ataupun)\b/.test(q))return phone.test(q)?'choosePhone':'chooseTarget'
  if(/^(?:tolong |coba |bantu )*(?:minimi[sz]e|kecilkan|kecilin|tutup|close)\b.+\b(?:dan|atau|sama|serta|kecuali|sekalian)\b/.test(q))return 'chooseTarget'
  // A relative reference alone cannot identify a control, even if the device is omitted.
  if(/\b(?:klik|pilih|tap|ketuk|pencet|tekan)(?: (?:aja|saja|dulu|tombol|tab|menu|aplikasi|ikon|yang|ada))* (?:itu|ini|tadi|barusan|sebelumnya|di situ|di sana)\b/.test(q))return phone.test(q)?'choosePhone':'chooseTarget'
  if(phone.test(q)){
    if(/\b(?:buka|tutup|pindah ke)(?: (?:aja|saja|dulu|tombol|tab|menu|aplikasi|ikon|yang|ada))* (?:itu|ini|tadi|barusan|sebelumnya|di situ|di sana)\b/.test(q))return 'choosePhone'
    const rest=q.replace(/\b(?:(?:di|dari|lewat|pakai|pake|gunakan|pada) )?(?:hp|hape|ponsel|smartphone|handphone|android)(?:ku|nya| saya| aku| gue| gw| ini)?\b/g,' ').replace(/[, ]+/g,' ').trim()
    if(command.test(rest)&&/\b(?:atau|ataupun)\b/.test(rest))return 'choosePhone'
    if(/^(?:tolong |coba )?(?:klik|pilih|tap|ketuk|pencet|tekan|pindah ke|buka|tutup|close|minimize|kecilkan|kecilin|pindahin|jalanin|jalankan)(?: (?:ke|aplikasi|app|tab|tombol|menu|chat|ikon|icon|jendela|yang|itu|ini|tadi|sebelumnya|barusan|atas|bawah|paling|di|kanan|kiri|aktif|depan|belakang|terakhir|aja|dulu))*$/.test(rest))return 'choosePhone'
  }
  if(/^(?:close|tutup(?:in)?|minimi[sz]e|kecil(?:in|kan)|minimalkan|sembunyikan)(?= )(?: (?:aja|dulu|itu|ini|yang|tadi|barusan|terakhir|depan|belakang|paling|di|atas|bawah|sebelumnya|sebelah|kanan|kiri|sana|situ|aplikasi|jendela|app|window|kebuka|terbuka|salah satu|laptop|pc|komputer|windows))*$/.test(q))return 'chooseTarget'
  if(/^(?:yang )?(?:tadi|barusan|itu|ini) (?:tolong )?(?:ditutup|tutupin|tutup|kecilin|minimize|close)$/.test(q))return 'chooseTarget'
  return ''
}
// Only normalize questions for local matching. Never rewrite text for typing or sending.
function deviceQuestion(text){
  return lead(text).toLowerCase().replace(/[.?!]+$/,'').replace(/\s+/g,' ')
    .replace(/^(?:(?:selamat (?:pagi|siang|sore|malam)|terima kasih|(?:mohon )?maaf(?: mengganggu)?|pak|bu|bapak|ibu)[, ]+)+/,'')
    .replace(/^(?:apakah )?(?:(?:bisa|boleh|tolong|mohon) )*(?:sebutkan|tunjukkan|minta info|beri tahu) /,'')
    .replace(/\b(hp|laptop|pc|komputer|ponsel|hape)-(ku|nya)\b/g,'$1$2')
    .replace(/^(?:gimana(?: sih)? |(?:aku |gue |gw |saya )?mau (?:liat|lihat|tau|tahu) )(?=(?:list|daftar|semua|aplikasi|app|program)\b)/,'')
    .replace(/^(?:hah|eh|wah)[, ]+/,'')
    .replace(/^(?:spill|tunjukin|tampilin)(?: aja| dong)? (?=(?:list|daftar) )/,'')
    .replace(/\b(?:hp|hape|ponsel|android) (?:kamu|aku ini|gue ini|saya ini)\b/g,'hp')
    .replace(/^(?:siapin|siapkan|kasih|beri)(?: dong)? info (?:soal |tentang )?(?=(?:nama )?(?:app|aplikasi) (?:apa|mana|yang)\b)/,'')
    .replace(/^(?:benerin|bantu|cek)(?: dong)?, (?=kasih (?:tau|tahu|lihat) )/,'')
    .replace(/^(?:benerin|siapin|susun|buatin) (?:aja |dulu )?(?=daftar (?:aplikasi|app|program)\b)/,'')
    .replace(/,? (?:tolong )?(?:tunjukkan|tunjukin|tampilin|tampilkan|lihatkan|liatin)(?: ya| dong)?$/,'')
    .replace(/^(?:tuh|itu) aja (?=(?:semua|aplikasi|app|program)\b)/,'')
    .replace(/ (?:ya |dong )?(?:bro|kak|bang)$/,'')
    .replace(/^(?:deh|sip|temen|teman|kawan|sobat|ai)[, ]+/,'')
    .replace(/ (?:dulu|aja) (?:ya|dong)$/,'')
    .replace(/^(?:siapa (?:tau|tahu)(?: sih)?|mau nanya|mau tanya|numpang tanya|oke|ok)[, ]+/,'')
    .replace(/^(?:bro|kak|gan|bang)[, ]+/,'')
    .replace(/^(?:(?:tolong|coba|boleh|bisa|cek|lihat|liat|tunjukin|sebutin|kasih (?:tahu|tau|lihat)|minta|bantu)(?: dulu| sebentar| bentar| dong| aja)?[, ]+)+/,'')
    .replace(/^(?:saya|aku|gw|gue) (?:pengen|mau|ingin) (?:tahu|tau|lihat) /,'')
    .replace(/^kasih info(?: lengkap)? (?:soal|tentang) /,'')
    .replace(/^(?:aku|saya|gue|gw) (?=(?:semua|daftar|list) )/,'')
    .replace(/,? (?:tolong )?(?:kasih (?:tau|tahu)|sebutin|jawab|makasih|terima kasih)(?: ya| dong)?$/,'')
    .replace(/\b(app|apps|aplikasi|program) android\b(?=.*\b(?:hp|android|ponsel|hape|smartphone|handphone)(?:ku|nya)?\b)/g,'$1')
    .trim()
}
// "Semua" can refer to saved documents rather than all windows.
function windowClause(text){
  return text.replace(/ (?:ya |dong )?(?:udah|sudah) (?:selesai )?(?:ngetik|ketik|diketik|ditulis) semua$/i,', selesai mengetik')
    .replace(/, (?:file|dokumen|data|tugas)(?:nya| nya)? (?:sudah|udah) (?:di)?(?:simpan|save|beres|selesai) semua$/i,'')
}
// A reason can mention another application. Strip only recognizable context,
// never a second command, a denial or an exception.
function actionPhrase(text){
  if(typeof text!=='string'||text.length>175||/[\r\n:;/"“]/.test(text))return text
  let q=windowClause(lead(text).replace(/[.?!]+$/,'').replace(/\s+/g,' '))
    .replace(/^(?:(?:min|admin|ayo|yuk|pls|plis|sob|gan)[, ]+)+/i,'')
    .replace(/^(?:ai|woi|woy)[, ]+/i,'')
    .replace(/^(?:gue|aku|saya|gw) (?:lagi|sedang) (?:meeting|presentasi|rapat|belajar|kerja), /i,'')
    .replace(/ (?:ini|ya|dong|dulu) (?=(?:lagu|musik|permainan|game|chat|pekerjaan|file|dokumen|tugas)(?:nya| nya)? (?:udah|sudah|makin|terlalu) )/i,', ')
    .replace(/^(?:sudah|udah) (?:dicoba|coba)(?: tapi)? (?:belum|gak|ga|nggak) (?:bisa|berhasil|jalan),? (?=(?:tolong|coba|bantu) )/i,'')
    .replace(/^tapi (?=tolong )/i,'')
    .replace(/^bisa(?:kah)? (?:ga|gak|nggak|tidak)[, ]+/i,'')
    .replace(/^(?:(?:boleh|bisa|tolong|coba|mohon|please|bantu(?:in)?(?: aku| saya| gue| gw)?)(?: dong| deh)?[, ]+)+/i,'')
    .replace(/,? (?:tolong(?: bantu(?:in)?)?|makasih|terima kasih)$/i,'')
    .replace(/, (?:sudah|udah) (?:capek|selesai|beres) (?:ngetik|kerja|belajar|nonton|dengerin|baca|main)$/i,'')
    .replace(/, nanti (?:aku|saya|gue|gw) buka lagi(?: kalau (?:udah|sudah) selesai)?$/i,'')
    .replace(/^(close|tutup|kecilin|kecilkan|minimi[sz]e|minimalkan|sembunyikan) (?:dulu|aja) /i,'$1 ')
    .replace(/^(?:minimin|hide)(?: dulu| aja)? /i,'minimize ')
    .replace(/ (?:dong|ya|dulu) (?=(?:aku|gue|gw|saya) (?:lagi|sedang) )/i,', ')
  const m=/^([^,]+?)(?:, | (?:biar|supaya|soalnya|karena) )([^,]{2,80})$/i.exec(q)
  if(m){
    const tail=m[2]
    const context=/^(?:(?:saya|aku|gw|gue) )?(?:(?:lagi|sedang|mau|pengen|ingin|bisa|akan) )?(?:fokus|focus|lanjut|kerja|luang|lega|tidur|ngobrol|ngetik|ketik|mengetik|edit|ngedit|belajar|baca|rapat|meeting|presentasi|nonton|denger(?:in)?|dengar|ngerjain|main|bising|bosan|bosen|berisik)\b/i
    const complaint=/^(?:laptop|pc|komputer|browser|suara)(?:ku|nya)? (?:(?:udah|sudah|lagi|mulai|kayak gini|terlalu|bikin) )*(?:panas|lemot|lambat|berat|berisik|kebisingan|kebisingin|pusing|sakit kepala|lag)\b|^(?:ga|gak|nggak) (?:berisik|nyebelin|ganggu|mengganggu|kepake)\b/i
    const state=/^(?:(?:saya|aku|gw|gue) (?:(?:lagi|sedang) )?(?:capek|pusing|ribet|sibuk|butuh fokus|perlu fokus)|(?:tab|file|dokumen|pekerjaan|tugas|data|game|permainan|musik|lagu|chat)(?:nya| nya)? (?:udah|sudah|terlalu|makin|banyak)|(?:banyak|kebanyakan) (?:tab|jendela|file))\b/i
    const next=/^(?:(?:baru bisa)|(?:aku|saya|gue|gw) (?:mau|akan|bisa)) (?:buka|pakai|pake) [\p{L}\d ._-]{2,30}$/iu
    const extra=/\b(?:jangan|jgn|tanpa|bukan|batal|tidak|janganlah|kecuali|selain|lalu|terus|setelah|habis itu|sekalian|kemudian|sebelum|sambil|dan|atau|tapi|kalau|kalo|kirim|hapus|ketikkan|tutup|close|klik|pilih|tekan|matikan|minimi[sz]e|naik\w*|turun\w*)\b/i
    const instruction=/\b(?:buka|jalanin|jalankan|tolong|jangan|usah|batalin|gajadi|klik|logout|keluar|pindah|kecilkan|kecilin|restart|tutup\w*|hentikan)\b/i
    if(!extra.test(tail)&&!/\b(?:ga|gak|nggak) jadi\b/i.test(tail)&&
       (next.test(tail)||!instruction.test(tail)&&(context.test(tail)||complaint.test(tail)||state.test(tail))))q=m[1]
  }
  return q.replace(/(?: (?:deh|dong|bro|kak|bang|sih|plis|tolong|ya|nih|dulu|aja|saja|bentar|sebentar))+$/i,'').trim()
}
function classifyWindow(text){
  if(typeof text!=='string'||text.length>175||/[\r\n:;/"“]/.test(text))return null
  let q=tidy(lead(text).replace(/[.!?]+$/,'')).replace(/\s+/g,' ')
    .replace(/^(?:(?:saya|aku|gue|gw) )?(?:mau|ingin|pengen) /i,'')
    .replace(/^(?:(?:kamu|bisa|tolong|coba|mohon|please|boleh|bantu|pakai|gunakan)[, ]+)+/i,'')
    .replace(/,? (?:tolong )?(?:bantuin|makasih|terima kasih)$/i,'')
  // If the user describes a window before an ambiguous verb, ask first.
  const indirect=/^([\p{L}\d ._-]{2,32}) (?:ini|itu) [\p{L} ]{2,32}, (?:tolong )?minimi[sz]e$/iu.exec(q)
  if(indirect&&clean(indirect[1]))return {op:'confirmMinimize',app:indirect[1]}
  if(/\b(?:jangan|batal|bukan|tidak usah|gak usah|ga usah|nggak usah|jgn|tanpa izin)\b/i.test(q))return null
  // Only strip a trailing explanation of the user's own work, not further actions.
  const reason=/^([^,]+), (?:(?:aku |saya |gue |gw )?mau (?:nonton|menonton|ketik|ngetik|belajar)|lagi (?:bosen|bosan|fokus)) [\p{L}\d ]{1,48}$/iu.exec(q)
  if(reason&&!/\b(?:lalu|dan|tapi|atau|terus|sekalian|tutup|close|buka|kecuali|jangan|hapus)\b/i.test(q))q=reason[1]
  if(/\b(?:dan|atau|lalu|sekalian|sebelum|setelah|kecuali|terus|tapi|kemudian|batal)\b/i.test(q))return null
  // The app after "biar aku ..." is the user's next activity, not the target.
  q=q.replace(/(?:, | )(?:biar |supaya |karena |nanti )?(?:saya|aku|gw|gue) (?:lagi |mau |bisa |akan )?(?:kerja|buka|pakai|pake|ngetik|fokus|belajar|lanjut)(?: (?:di |ke )?[\p{L}\d ]{1,25})?$/iu,'')
    .replace(/(?: (?:aja|dulu|saja|dong|ya|please|sebentar|bentar|bro|doang|sekarang|nih))+$/i,'')
    .replace(/^(?:tolong )?(?:bantu )?(?:nge-?|di-?)minimi[sz]e /i,'minimize ')
  if(/\b(?:jangan|tanpa|kecuali|selain|bukan|tidak|nggak|gak|ga|hapus|cara|tutorial|lalu|dan|atau|terus|sekalian|setelah|kemudian|semua|batal|zoom|tampilan|ukuran|layar|volume|suara)\b/i.test(q)||phone.test(q))return null
  const conflict=/^(?:close|tutup) (?:to|ke) task ?bar /i.test(q)
  const unclear=/^buka task ?bar /i.test(q)
  q=q.replace(/^(?:buka task ?bar|(?:close|tutup) (?:to|ke) task ?bar) /i,'minimize ')
  const verb='(?:minimi[sz]e|minimalkan|minimalin|sembunyikan|kecilkan|kecilin|turunkan ke task ?bar)'
  const m=new RegExp('^'+verb+' (.+)$','i').exec(q)||new RegExp('^(.+?) (?:di ?)?'+verb+'$','i').exec(q)
  if(!m)return null
  const raw=m[1].replace(/ (?:di|to|ke) (?:bagian )?task ?bar$/i,'').replace(/^(?:(?:untuk|dulu|aja|window|windows|jendela|app|aplikasi) )+/i,'')
    .replace(/(?:-?nya| nya| ini| tadi| dulu| window)$/i,'').trim()
  if(/^(?:browser|peramban|tab)(?: yang)?(?: lagi| sedang)?(?: buka| aktif| terbuka| kebuka)?$/i.test(raw))return {op:'chooseWindow',browser:true}
  if(/^(?:app|aplikasi|jendela|window|itu|ini|tadi|aktif|yang aktif|yang tadi|yang lagi buka|yang kebuka)$/i.test(raw))return {op:'chooseWindow'}
  const aliases={calc:'Kalkulator',calculator:'Kalkulator','ms word':'Word','ms excel':'Excel','microsoft word':'Word','microsoft excel':'Excel','google chrome':'Chrome','microsoft edge':'Edge','visual studio code':'VS Code'}
  const alias=Object.hasOwn(aliases,raw.toLowerCase())?aliases[raw.toLowerCase()]:null
  const app=alias||raw
  if(!clean(app))return null
  if(conflict||unclear)return {op:'confirmMinimize',app}
  return {op:'candidate',app}
}
// Activity is visible in chat. Only count allowed UI types, never their labels or values.
function observation(app,items){
  const safe=clean(app)?app:'Layar'
  const visible=items.filter(i=>!i.secret&&i.state!=='dilarang'&&i.kind!=='sandi')
  const counts=['tombol','kolom','pilihan','tab'].map(kind=>{
    const n=visible.filter(i=>i.kind===kind).length
    return n?n+' '+kind:''
  }).filter(Boolean)
  return safe+' · '+(counts.length?counts.join(', ')+' terbaca':visible.length?visible.length+' elemen terbaca':'Belum ada kontrol terbaca')
}
module.exports={windowClause,clarifyControl,deviceQuestion,actionPhrase,observation,inventoryIntent,names,lead,catalog,selectNamed,classifyWindow}
