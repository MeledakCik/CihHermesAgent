const path=require('node:path')
const os=require('node:os')
const fs=require('node:fs/promises')
const {execFile}=require('node:child_process')
const {bin}=require('./native-control.cjs')
const deviceContext=require('./device-context.cjs')

// Quick Windows actions the person asks for in plain words. They run on this PC only and never reach a model.
const polite=/^(?:(?:hey|hai|halo|oi|ok|oke|maaf|sori|sorry|permisi|eh|aduh|wih|bro|kak|gan|min)[,\s]+)*(?:cik(?:harmes)?[,\s]+)?(?:(?:tolong|coba|bisa|bantu|please|pls|mohon)\s+)*/i
// “…, bisa tolong aturin?” and “…, tolong bantu” only repeat that it is a request.
const extra=/(?:\s*,\s*|\s+)(?:bisa(?:kah)?\s+(?:(?:tolong|bantu)\s*)+(?:atur(?:in|kan)|bantu(?:in)?)?|(?:tolong\s+)?bantu(?:in)?|bisa (?:ga|gak|nggak))(?:\s+(?:dong|ya|ayo|aku))*$/i
const tail=/(?:\s+(?:dong|donk|ya|yah|yuk|deh|aja|saja|please|pls|sekarang|sih|dikit|sedikit|bentar|sebentar|dulu|nih|gih|kak|bro|lah))+$/i
// The reason after a request, as in “buka steam dong mau mabar”, changes nothing about it.
const reason=/(?:\s*,\s*|\s+(?:dong|donk|ya|yuk|deh)\s+)(?:(?:aku|saya|gue|gw)\s+)?(?:mau|pengen|pengin|buat|biar|supaya|soalnya|karena|udah|sudah)\s+.{2,60}$/i
const program='(?:obs(?: studio)?|xampp|steam|discord|spotify|telegram|whats ?app|wa|chrome|capcut|postman|zoom|obsidian|sublime text|notepad|excel|word|power ?point|vs ?code|winamp|any ?desk|sqlyog|virtual ?box|packet tracer|android studio|roblox(?: studio)?|netflix|tiktok)'
const device='(?:pc|komputer|laptop|windows|layar|screen)'
const percent='(\\d{1,3})\\s*(?:%|persen)?'
function clean(text){
  return String(text||'').trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ').toLowerCase().replace(polite,'').replace(extra,'').replace(reason,'').replace(tail,'').trim()
}
// “Hei Cik, bisakah kamu beri tahu saya …” and other ways to begin a request that do not change what is asked.
const opening=/^(?:(?:hey|hei|hai|halo|oi|ok|oke|cik(?:\s?h[ae]rmes)?|siri|alexa|google|tolong|coba|bantu|mohon|segera|dong|eh|(?:bisakah|bisa|dapatkah|maukah)(?:\s+(?:kamu|anda|kau))?|(?:kasih|kasi|beri)\s*(?:tahu|tau)(?:kan)?(?:\s+(?:saya|aku|gue))?|(?:saya|aku|gue|gw)\s+(?:ingin|mau|pengen|pengin)\s+(?:tahu|tau))[,\s]+)+/
const request=text=>clean(String(text||'').replace(/\?+/g,' ')).replace(opening,'').trim()
const level=value=>Math.max(0,Math.min(100,Number(value)))
const step=value=>value===undefined?10:Math.max(1,Math.min(100,Number(value)))
// For short relative changes, only accept a complete utterance. Leave percentages,
// targets, quoted examples and follow-up actions to the explicit parsers.
function softer(text){
  if(!/\b(?:volume|suara|sound|audio)(?:nya)?\b/i.test(text)||/[\d%:;/"“\n]/.test(text))return false
  const s=deviceContext.actionPhrase(text).toLowerCase()
    .replace(/^(?:yuh+u+|ye{2,})[, ]+/,'')
    .replace(/^turunkin /,'turunkan ')
    .replace(/^(?:buat|bikin) (?=(?:volume|suara)(?:nya)? (?:laptop|pc|komputer)(?:ku|nya)? (?:turunin|turunkan|pelanin|kecilin)\b)/,'')
    .replace(/-nya\b/g,'nya').replace(/[,.?!]/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:(?:maaf|maafin|sorry|permisi|hey|hai|halo|bro|gan|bang|kak|min|eh|ayo|yuk|kita|minta|mohon|tolong|bisa|bantu|boleh|coba|dong|kamu|cik|cikharmes|asisten|please|pls|excuse me|(?:can|could) you) )+/,'')
    .replace(/ (?:terima kasih|makasih|thanks|ayo)(?: banyak)?$/,'')
    .replace(/^(?:buat|bikin|atur) (?:volume|suara)(?:nya)? (?:jadi )?(?:lebih |agak )?(?:pelan|kecil)(?: ya| dong)?$/,'turunkan volume')
    .replace(/\b(?:sedikit|dikit|bentar|sebentar|dong|ya|deh|nih|bro|kak|bang|please|plis|a little bit|a little|a bit)\b/g,' ')
    .replace(/\s+/g,' ').trim()
    .replace(/^(?:di-down|kekecilkan) (volume|suara)(?:nya)?(?: (?:gak|ga|nggak))?$/,'turunkan $1')
    .replace(/\b(?:volume|suara|audio|sound)(?:nya)?\b/g,'volume')
    .replace(/\b(?:di |dari )?(?:pc|laptop|komputer)(?:nya|ku| saya| aku| gw| gue)?\b/g,' ')
    .replace(/\b(?:turun(?:kan|in)|pelan(?:kan|in)|kecil(?:kan|in)|kurang(?:in|i)|rendah(?:kan|in)|lower|turn down)\b/g,'turunkan')
    .replace(/\bdi(?:turun(?:kan|in)|pelan(?:kan|in)|kecil(?:kan|in)|kurang(?:in|i))\b/g,'turunkan')
    .replace(/\s+/g,' ').trim()
  return /^(?:turunkan (?:the )?volume(?: tolong)?|volume (?:(?:(?:agak |(?:udah |sudah )?terlalu |kebeneran )?(?:keras|tinggi|kencang|kenceng|kegedean|kekencengan|berisik)(?: banget)? )?(?:bisa |tolong )?)turunkan(?: (?:ga|nggak|gak|enggak))?)$/.test(s)
}
// A single word such as “next” or “pause” only counts in the mini bar. In a chat it usually means something else.
function quickIntent(text,{loose=false}={}){
  if(typeof text!=='string'||text.length>120||/[\r\n]/.test(text))return null
  if(!loose&&/^ss[.!?]*$/i.test(text.trim()))return null
  // A complaint has no requested direction or amount. Do not call native volume controls.
  const audio=clean(text).replace(/^(?:maafin(?: aku(?: dulu)?)?|toong|kayak apa sih)[?, ]+/,'')
  if(/^(?:volume|suara)(?:nya)? (?:dari )?(?:laptop|komputer|pc)(?:nya|ku)? (?:agak )?(?:terlalu |kelewat )?(?:keras|tinggi|kenc[ae]ng|kegedean|kekenc[ae]ngan|berisik)$/.test(audio))return {op:'clarifyVolume'}
  if(/^(?:volume|suara)(?:nya)? (?:ini |kayaknya |kayanya |agak |kok )*(?:(?:terlalu |kelewat )?(?:keras|tinggi|kenceng|kencang|kegedean|berisik)|(?:udah |sudah )?bikin pusing|harusnya (?:turun|lebih pelan))$/.test(audio))return {op:'clarifyVolume'}
  if(/^(?:mau|pengen|ingin) (?:turunkan|turunin|kurangi|kecilin|pelanin) (?:volume|suara)(?:nya)?$/.test(audio))return {op:'clarifyVolume'}
  if(/^(?:bikin(?:in)?|buat(?:in|kan)?) (?:volume|suara)(?:nya)? (?:kecil-kecil|kecil|pelan-pelan)$/.test(audio)||/^(?:turunin|turunkan|pelanin|kurangin) (?:volume|suara)(?:nya)?.*\b(?:gak|ga|nggak|tidak) perlu\b/.test(audio))return {op:'clarifyVolume'}
  if(/^(?:(?:aku|gue|saya|gw) )?(?:mau|ingin|pengen) (?:turunkan|turunin|kurangi|kecilin|pelanin) (?:volume|suara)(?:nya)?(?: (?:laptop|komputer|pc)(?:ku|nya)?)?$/i.test(deviceContext.actionPhrase(text)))return {op:'clarifyVolume'}
  if(softer(text))return {op:'volume',mode:'down',value:10}
  const q=clean(text.replace(/^(?:kamu )?bisa (?:tolong |bantu )?(.+?) (?:gak|nggak|enggak|ga)[!?.,]*$/i,'$1').replace(/^\s*(?:bisa(?:kah)? (?:ga|gak|nggak|ngga|enggak|tidak)|boleh (?:minta )?tolong|minta tolong|bantu(?:in)? (?:saya|aku|gue|gua|gw))[, ]+/i,''))
    .replace(/^(?:tolong |coba |bantu )?(?:aku|gue|gw|saya) (?:mau|ingin|pengen) (?=(?:kecil|gede|atur|turun|naik|pelan|redup|cerah|buka|nyala|mati)\w* )/,'')
    .replace(/^((?:turun|naik|kecil|gede|besar|pelan|kenceng|redup|cerah|gelap|terang)\w* (?:volume|suara|layar|kecerahan|brightness|musik)\w*(?: (?:di )?(?:laptop|pc|komputer|layar|monitor)(?:nya|ku)?)?(?: dikit| sedikit)?)(?: dong| ya)?(?:,? (?:biar|supaya|soalnya|karena|aku lagi) [a-z -]{2,52})$/,'$1')
    .replace(/^(?:mau |bisa |tolong )?di(kurangin|kecilin|naikin|turunin|gedein|pelanin|kecilkan|besarkan|turunkan|naikkan) (?=volume|suara|kecerahan)/,'$1 ')
    .replace(/^((?:naikin|turunin|kecilin|gedein|pelanin|besarin|kurangin|naikkan|turunkan|kecilkan|set|atur|cek|lihat) (?:volume|suara|brightness|kecerahan)(?:nya)?(?: (?:di )?(?:laptop|komputer|pc|monitor|layar)(?:nya|ku)?)?(?: (?:dikit|sedikit|\d{1,3} ?%))?) (?:ga|gak|nggak)$/,'$1')
    .replace(/^(?:dong |tolong )+/,'')
    .replace(/^((?:buka(?:in)?|open) (?:aplikasi |app )?[\w -]+?) (?:dulu |bentar |sebentar )?(?:ga|gak|nggak)$/,'$1')
    .replace(/^(ss|screenshot|ambilin tangkapan layar|ambil tangkapan layar)(?: layar)?(?: laptop| komputer| pc)?$/,'screenshot')
    .replace(/^(?:cek |lihat )?(wi-?fi) (?:laptop|komputer|pc)(?: gw| gue| gua| saya| aku|ku|nya)? (?:nyambung|konek|tersambung)(?: (?:apa |atau )?(?:enggak|nggak|gak|ga|tidak))?$/,'cek wifi')
    .replace(/^(?:setel|setelin|aturin|setting) (?=volume|kecerahan|brightness)/,'atur ')
    .replace(/^(naikin|turunin|kecilin|pelanin|gedein|besarin|naikkan|turunkan) (?:sedikit|dikit) (?=volume|suara|kecerahan)/,'$1 ')
    .replace(/^((?:(?:naikin|turunin|kecilin|pelanin|gedein|besarin|naikkan|turunkan|kurangin|besarkan|kecilkan|cek|lihat|atur|set) )?(?:volume|suara|kecerahan|brightness))(?:nya)?(?: (?:di )?(?:laptop|pc|komputer|layar)(?:ku|nya)?(?: (?:gw|gua|gue|saya|aku))?)?(?= |$)/,'$1')
    .replace(/^(?:bikin|buat|atur|jadikan) (?:layar|brightness|kecerahan|cahaya)(?:nya)?(?: monitor| laptop)? (?:biar |jadi )?(?:lebih |agak )?(?:redup|gelap|(?:gak|ga|tidak) terlalu terang)(?: dikit)?$/,'redupkan layar')
    .replace(/^(?:bikin|buat|atur|jadikan) (?:volume|suara)(?:nya)?(?: laptop)? (?:biar |jadi )?(?:lebih |agak )?(?:pelan|kecil|(?:gak|ga|tidak) terlalu (?:keras|kencang|kenceng))(?: dikit)?$/,'kecilkan volume')
    .replace(/^(volume|suara|kecerahan|brightness) (?:tolong |bisa )?(?:di)?(kecilin|pelanin|gedein|turunin|naikin|besarin|kecilkan|turunkan|naikkan|besarkan)\b/,'$2 $1')
    .replace(/^(?:boleh |bantu dong,? |siap,? |dong,? )+(?:tolong |coba )?/,'')
    .replace(/^(?:(?:aku|saya|gue|gw) )?(?:mau|pengen|pengin|ingin) (?=(?:buka(?:in)?|pakai|pake|putar|ganti|cek|lihat) )/,'')
    .replace(new RegExp('^(?:pake|pakai) (?='+program+'$)'),'buka ')
    .replace(/^lanjut(?:kan)? ke (?=(?:lagu|musik|video) (?:selanjutnya|berikutnya)$)/,'')
    // “Puter”, “puterin” and English “song” are everyday words for the same buttons. “Laptop” after a switch names this computer.
    .replace(/^puter(in|kan)?\b/,'putar').replace(/^putar(?:in|kan)? (?=(?:musik|lagu)(?:nya)?$)/,'putar ').replace(/\bsongs?\b/,'lagu').replace(/^ganti ke (?=(?:lagu|musik|video) )/,'')
    .replace(/^((?:mute|unmute|bisuin|bisukan|matikan|matiin|nyalakan|nyalain|hidupkan|aktifkan|turn on|turn off)\b.*?)\s+(?:di\s+)?(?:laptop|pc|komputer)(?:nya|ku| ini| aku| saya)?$/,'$1')
    .replace(/^(mute|unmute|bisuin|bisukan) (?:suara|volume)(?:nya)?$/,'$1').replace(/^(?:bisuin|bisukan)$/,'mute')
  if(/\b(?:jangan|jgn|tanpa|cara(?:nya)?|gimana|bagaimana|batal|bukan|tidak usah|gak usah|nggak usah|ga usah)\b/.test(q))return null
  if(!q||!loose&&!q.includes(' ')&&!(/^(?:mute|unmute|screenshot)$/.test(q)&&(q==='screenshot'||/\s/.test(text.trim()))))return null
  const test=(pattern)=>new RegExp('^(?:'+pattern+')$').exec(q)
  const sound='(?:(?:volume|volum|vol)(?:nya)?(?: (?:suara|pengeras suara(?:nya)?|speaker(?:nya)?|(?:laptop|pc|komputer)(?:nya|ku)?|musik))?|suara(?:nya)?)(?: saya| ku)?',light='(?:kecerahan(?:nya)?(?: layar(?:nya)?)?|brightness|cahaya layar)',amount='(?:\\s+'+percent+')?'
  const wifi='(?:wi-?fi|wlan)',media='(?:musik|music|lagu|video|media|spotify)(?:nya)?'
  const much='(?:banget |bgt )?,?\\s*(?:tolong |coba )?'
  const bit='(?:\\s+(?:dikit|sedikit|dikit aja|lagi))?(?:\\s+(?:dong|ya|aja|deh))?'
  const up='(?:naikkan|naikin|naikan|gedein|gedekan|kencengin|kencangkan|besarkan|besarin|keraskan|kerasin|tambah|tambahkan|turn up)',down='(?:turunkan|turunin|kecilkan|kecilin|pelankan|pelanin|kurangi|kurangin|turn down)'
  const blue='(?:bluetooth|bt)'
  let m
  if(test('(?:matikan|matiin|nonaktifkan|turn off)\\s+'+blue+'|'+blue+'\\s+(?:off|mati|matiin|matikan)'))return {op:'bluetooth',mode:'off'}
  if(test('(?:nyalakan|nyalain|hidupkan|idupin|aktifkan|turn on)\\s+'+blue+'|'+blue+'\\s+(?:on|nyala|nyalain|nyalakan)'))return {op:'bluetooth',mode:'on'}
  if(test('(?:cek|check|lihat|status)\\s+'+blue+'|'+blue+'\\s+(?:status|nyala (?:ga|gak|nggak|tidak)|nyala apa (?:ga|gak|nggak|tidak|mati))'))return {op:'bluetooth',mode:'status'}
  if((m=test('(?:'+up+'|'+down+')\\s+'+sound+'\\s+(?:jadi(?:in|kan)?|menjadi|ke|sampai)\\s+'+percent+bit)))return {op:'volume',mode:'set',value:level(m[1])}
  if((m=test(sound+'(?:\\s+(?:di|nya))?\\s+('+up+'|'+down+')'+amount+bit)))return {op:'volume',mode:new RegExp('^'+up+'$').test(m[1])?'up':'down',value:step(m[2])}
  if(test('(?:suara|volume|musik)(?:nya)?\\s+(?:ke)?(?:kencengan|kencangan|berisik|keras(?:an)?|kegedean|kekencengan|kekencangan|kekerasan)\\s*'+much+'(?:turun(?:in|kan)|kecil(?:in|kan)|pelan(?:in|kan)|kurang(?:in|i))'))return {op:'volume',mode:'down',value:10}
  if(test('(?:suara|volume|musik)(?:nya)?\\s+(?:ke(?:kecilan|pelanan|pelan)|pelan|kecil|ga(?:k)? kedenger\\w*)\\s*'+much+'(?:naik(?:in|kan)|gede(?:in|kan)|besar(?:in|kan)|keras(?:in|kan)|kenceng(?:in|kan))'))return {op:'volume',mode:'up',value:10}
  if(test('(?:layar|kecerahan)(?:nya)?\\s+(?:ke)?(?:gelapan|gelap|redup(?:an)?)\\s*'+much+'(?:terang(?:in|kan)|naik(?:in|kan)|cerah(?:in|kan))'))return {op:'brightness',mode:'up',value:10}
  if(test('(?:layar|kecerahan)(?:nya)?\\s+(?:ke)?(?:terangan|terang|silau(?:an)?)\\s*'+much+'(?:redup(?:in|kan)|turun(?:in|kan)|gelap(?:in|kan))'))return {op:'brightness',mode:'down',value:10}
  if((m=test('(?:(?:aku|saya|gue|gw)\\s+(?:mau|pengen|pengin)\\s+)?(?:(?:atur|bikin|buat|ubah)\\s+)?'+sound+'\\s+(?:jadi\\s+|agak\\s+)*lebih\\s+(?:(kecil|pelan|rendah)|(?:besar|gede|keras|kencang|kenceng|tinggi))')))return {op:'volume',mode:m[1]?'down':'up',value:10}
  if(test('(?:(?:aku|saya|gue|gw)\\s+(?:mau|pengen|pengin)\\s+)?(?:atur|kecil(?:in|kan)|turun(?:in|kan))\\s+'+sound+'\\s+(?:biar|supaya)\\s+(?:ga|gak|nggak|tidak)\\s+(?:terlalu\\s+|ke)?(?:keras(?:an)?|kencang|kenceng(?:an)?|berisik)'))return {op:'volume',mode:'down',value:10}
  if((m=test('(?:(?:atur|set|ubah|jadikan|bikin|buat)\\s+)?'+sound+'(?:\\s+(?:ke|jadi(?:in|kan)?|menjadi|di|to))?\\s+'+percent)))return {op:'volume',mode:'set',value:level(m[1])}
  if((m=test('(?:naikkan|naikin|naikan|gedein|gedekan|kencengin|kencangkan|besarkan|besarin|keraskan|kerasin|tambah|tambahkan|turn up)\\s+'+sound+amount+'|'+sound+'\\s+(?:naik|up|\\+)'+amount)))return {op:'volume',mode:'up',value:step(m[1]??m[2])}
  if((m=test('(?:turunkan|turunin|kecilkan|kecilin|pelankan|pelanin|kurangi|kurangin|turn down)\\s+'+sound+amount+'|'+sound+'\\s+(?:turun|down|-)'+amount)))return {op:'volume',mode:'down',value:step(m[1]??m[2])}
  if(test('(?:(?:matikan|matiin|bisukan|senyapkan|mute)\\s+(?:pengeras suara|speaker)(?:nya)?|(?:atur|buat|jadikan)\\s+(?:pengeras suara|speaker|suara|volume)\\s+(?:jadi|menjadi|ke)\\s+(?:bisu|senyap|mute))'))return {op:'volume',mode:'mute'}
  if(test('(?:matikan|matiin|stop|hentikan)\\s+(?:musik|lagu)(?:nya)?'))return {op:'media',key:'stop'}
  if(test('(?:mute|bisukan|bisuin|senyapkan|senyapin|diamkan|diemin|matikan suara|matiin suara)(?:\\s+(?:volume|suara|pc|komputer|laptop|windows)(?:nya)?)?'))return {op:'volume',mode:'mute'}
  if(test('unmute|(?:nyalakan|nyalain|hidupkan|aktifkan) suara|bunyikan(?: lagi)?'))return {op:'volume',mode:'unmute'}
  if(test('(?:(?:cek|check|lihat)\\s+'+sound+'|berapa\\s+'+sound+'|'+sound+'\\s+(?:sekarang\\s+)?berapa)(?:\\s+(?:sekarang|saat ini))?'))return {op:'volume',mode:'get'}
  if((m=test('(?:(?:atur|set|ubah|jadikan)\\s+)?'+light+'(?:\\s+(?:ke|jadi|menjadi|di|to))?\\s+'+percent)))return {op:'brightness',mode:'set',value:level(m[1])}
  if((m=test('(?:(?:naikkan|naikin|tambah|tambahkan)\\s+'+light+'|(?:terangkan|terangin|perterang|cerahin|cerahkan)\\s+layar(?:nya)?|layar(?:nya)?\\s+(?:terangin|terangkan|cerahin|cerahkan)|'+light+'\\s+(?:naik|up|\\+))'+amount)))return {op:'brightness',mode:'up',value:step(m[1])}
  if((m=test('(?:(?:turunkan|turunin|kurangi|kurangin)\\s+'+light+'|(?:redupkan|redupin|gelapkan|gelapin)(?:\\s+layar(?:nya)?)?|layar(?:nya)?\\s+(?:redupin|redupkan|gelapin|gelapkan)|'+light+'\\s+(?:turun|down|-))'+amount)))return {op:'brightness',mode:'down',value:step(m[1])}
  if(test('(?:cek|lihat|berapa)\\s+'+light+'(?:\\s+(?:sekarang|saat ini))?|'+light+'\\s+(?:sekarang\\s+)?berapa'))return {op:'brightness',mode:'get'}
  if(test('(?:matikan|matiin|nonaktifkan|putuskan|turn off)\\s+'+wifi+'|'+wifi+'\\s+(?:off|mati|matikan)'))return {op:'wifi',mode:'off'}
  if(test('(?:nyalakan|nyalain|hidupkan|idupin|aktifkan|turn on)\\s+'+wifi+'|'+wifi+'\\s+(?:on|nyala|nyalakan)'))return {op:'wifi',mode:'on'}
  if(test('(?:cek|check|lihat|status)\\s+'+wifi+'|'+wifi+'\\s+(?:status|apa|nyambung(?: ke (?:mana|apa))?|tersambung(?: ke mana)?|konek(?: ke mana)?)'))return {op:'wifi',mode:'status'}
  if(test('(?:putar|play|lanjutkan|lanjutin|jeda|pause)\\s+'+media+'(?:\\s+(?:bentar|sebentar|dulu|lagi))?|play|pause|play\\s*/\\s*pause|play pause|putar\\s*/\\s*jeda'))return {op:'media',key:'play'}
  if(test('(?:stop|hentikan|setop)\\s+(?:dulu\\s+)?'+media))return {op:'media',key:'stop'}
  if(test('(?:next|skip)(?:\\s+(?:ke\\s+)?'+media+'(?:\\s+(?:ini|berikut(?:nya)?|selanjutnya))?)?|(?:lewati|lewatin|ganti)\\s+'+media+'(?:\\s+ini)?|(?:putar\\s+)?'+media+'\\s+(?:berikut(?:nya)?|selanjutnya)'))return {op:'media',key:'next'}
  if(test('(?:previous|prev)(?:\\s+'+media+')?|balik\\s+'+media+'|(?:putar\\s+)?'+media+'\\s+sebelum(?:nya)?'))return {op:'media',key:'previous'}
  if(test('(?:(?:ambil|simpan|tangkap|bikin|buat)\\s+)?(?:screenshot|screen shot|tangkapan layar|cuplikan layar)(?:\\s+(?:layar|desktop|sekarang))*|ss(?:in)?(?:\\s+layar)?'))return {op:'screenshot'}
  if(test('(?:kunci|lock)(?:\\s+'+device+')?'))return {op:'lock'}
  if(test('(?:minimi[sz]e|minimalkan|minimalin|kecilkan|kecilin|sembunyikan|sembunyiin|umpetin)\\s+semua(?:nya)?(?:\\s+(?:jendela|aplikasi|window|windows|app|program)(?:nya)?)?(?:\\s+(?:yang\\s+)?(?:lagi\\s+)?(?:kebuka|terbuka|dibuka|aktif))?|(?:tampilkan|tampilin|lihat|show|ke)\\s+desktop'))return {op:'desktop'}
  if(test('(?:sleep|tidurkan|tidurin|istirahatkan)(?:\\s+'+device+')?|tidur\\s+'+device))return {op:'sleep'}
  // A named song or artist opens that search in Spotify. “Putar musik” alone stays the play button above.
  const song=request(text).replace(/^(?:saya|aku|gue|gw)\s+(?:ingin|mau|pengen|pengin)\s+/,'').replace(/\s+(?:untuk|buat)\s*(?:saya|aku|ku)$/,'')
  if((m=/^(?:(?:putar|puter|mainkan|setel|setelin)(?:kan|in)?|play|dengar(?:kan|in)?|mendengar(?:kan)?|nyetel)\s+(?:(?:lagu|musik|album|playlist|daftar putar)(?:\s+(?:lagu|musik))?\s+)?(?:(?:dari|oleh|band|artis|penyanyi)\s+)*(.{2,60})$/.exec(song))&&(/^pu(?:tar|ter)(?:kan|in)?\s+\S+(?:\s+\S+)?$/.test(song)||/\b(?:lagu|musik|album|playlist|daftar putar|band|penyanyi|oleh)\b/.test(song))&&
      !/\b(?:video|film|games?|gim|stasiun|saluran|siaran|f m|fm|program|acara|konser|episode|bab|audio|biografi|novel|cerita|dongeng|lelucon|clash|ulang|balapan|catur|berikut(?:nya)?|selanjutnya|sebelumnya|mulai|yang|balik|mundur|alarm|favorit|ini|itu|apa|radio|podcast|buku|audio ?book|berita|catur|quiz|kuis|rekaman|peran|bola|permainan|file|timer|waktu|jam|menit|youtube|netflix)\b/.test(m[1])&&!/^(?:lagu|musik|acak|semua|playlist|beberapa lagu|nya)\b/.test(m[1]))return {op:'song',name:m[1].replace(/^(?:beberapa|sebuah)\s+/,'').replace(/\s+(?:di|pakai|lewat)\s+spotify$/,'')}
  if((m=test('(?:buka|bukain|open|launch)\\s+(?:(?:aplikasi|app|program)\\s+)?(.{2,60})|(?:jalankan|jalanin)\\s+(?:aplikasi|app|program)\\s+(.{2,60})|(?:jalankan|jalanin|nyalain|nyalakan|hidupin)\\s+('+program+')'))){
    const name=(m[1]??m[2]??m[3]).trim()
    if(/[\\/:*?"<>|]|\.[a-z]{2,}(?:\s|$)|\s(?:di|pada|ke|dan|lalu)\s/.test(name))return null
    if(/^(?:terminal(?: proyek)?|powershell|cmd|browser(?: kerja)?$|tab\b|folder\b|file\b(?! (?:manager|explorer)$)|berkas|proyek|project|chat\b|sesi|halaman|situs|web\b|link|url|google\b|youtube\b)/.test(name))return null
    return {op:'open',name}
  }
  return null
}
const aliases=new Map([
  ['kalkulator',['kalkulator','calculator']],['calculator',['calculator','kalkulator']],
  ['pengaturan',['pengaturan','settings','setelan']],['settings',['settings','pengaturan','setelan']],['setelan',['setelan','pengaturan','settings']],
  ['chrome',['google chrome']],['vscode',['visual studio code']],['vs code',['visual studio code']],['code',['visual studio code']],
  ['word',['word']],['excel',['excel']],['powerpoint',['powerpoint']],['ppt',['powerpoint']],
  ['explorer',['file explorer','penjelajah file']],['file explorer',['file explorer','penjelajah file']],['penjelajah file',['penjelajah file','file explorer']],
  ['notepad',['notepad']],['catatan',['notepad']],['paint',['paint']],['kamera',['kamera','camera']],['camera',['camera','kamera']],
  ['snipping tool',['snipping tool','alat pemotong']],['alat pemotong',['alat pemotong','snipping tool']],
  ['task manager',['task manager','manajer tugas','pengelola tugas']],['manajer tugas',['manajer tugas','task manager']],['pengelola tugas',['pengelola tugas','manajer tugas','task manager']],
  ['file manager',['file explorer','penjelajah file']],['setting',['pengaturan','settings','setelan']],['setingan',['pengaturan','settings','setelan']],
  ['control panel',['panel kontrol','control panel']],['panel kontrol',['panel kontrol','control panel']],['regedit',['registry editor','editor registri']],
  ['toko',['microsoft store']],['store',['microsoft store']],['galeri',['foto','photos']],['foto',['foto','photos']],['photos',['photos','foto']],
  ['clock',['clock','jam']],['jam',['jam','clock']],['power point',['powerpoint']],['one drive',['onedrive']],['one note',['onenote']],['nodejs',['node js']],['dc',['discord']],['tele',['telegram']],
  ['xampp',['xampp control panel','xampp']],['ig',['instagram']],['yt music',['youtube music']],['teams',['microsoft teams']],
  ['wa',['whatsapp']],['whatsapp',['whatsapp']],['spotify',['spotify']],['discord',['discord']],['edge',['microsoft edge']],
])
const plain=value=>String(value).toLowerCase().replace(/\+\+/g,' plus plus ').normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function pickApp(name,apps){
  const wanted=plain(name)
  const names=aliases.get(wanted)||[wanted]
  const usable=apps.filter(app=>app&&typeof app.Name==='string'&&typeof app.AppID==='string'&&!/\b(?:uninstall|hapus instal|copot|readme|help|bantuan|documentation|dokumentasi|manuals?|faq|about|website|web site|release notes?|license|revision history|support center|module docs|reference guide)\b/i.test(app.Name))
  for(const test of [(a,n)=>a===n,(a,n)=>a.startsWith(n+' '),(a,n)=>a.endsWith(' '+n),(a,n)=>a.split(' ').includes(n)||a.startsWith(n)]){
    const found=usable.filter(app=>names.some(n=>test(plain(app.Name),n))).sort((a,b)=>a.Name.length-b.Name.length)
    if(found.length)return found[0]
  }
  return null
}
function run(file,args,timeout=8000){
  return new Promise((resolve,reject)=>execFile(file,args,{windowsHide:true,timeout,maxBuffer:4*1024*1024},(error,stdout)=>{
    if(error&&!stdout)return reject(error)
    resolve(String(stdout||''))
  }))
}
const powershell=script=>run(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],15000)
async function native(args){
  const out=await run(bin('CikQuick'),args)
  let data
  try{data=JSON.parse(out)}catch{throw Error('Aksi Windows tidak memberi jawaban.')}
  return data
}
const radio=(state,kind='WiFi')=>`$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Wait($op,[type]$t){$task=$asTask.MakeGenericMethod($t).Invoke($null,@($op));$task.Wait(-1)|Out-Null;$task.Result}
[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime]|Out-Null
$access=Wait ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
$radios=Wait ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
$wifi=$radios|?{$_.Kind -eq '${kind}'}|Select-Object -First 1
$result=''
if($wifi -and '${state}' -ne ''){$result="$(Wait ($wifi.SetStateAsync('${state}')) ([Windows.Devices.Radios.RadioAccessStatus]))"}
@{access="$access";found=[bool]$wifi;state="$($wifi.State)";result=$result}|ConvertTo-Json -Compress`
async function network(){
  const out=await run(path.join(process.env.SystemRoot||'C:\\Windows','System32','netsh.exe'),['wlan','show','interfaces']).catch(()=>'')
  const name=/^\s*SSID\s*:\s*(.+)$/m.exec(out)?.[1]?.trim()
  return name&&name.length<=64?name.replace(/[*_`[\]]/g,''):''
}
let appCache
async function startApps(list){
  if(list)return list()
  if(appCache&&Date.now()-appCache.at<10*60*1000)return appCache.apps
  const out=await powershell('[Console]::OutputEncoding=[Text.Encoding]::UTF8;Get-StartApps|Select-Object Name,AppID|ConvertTo-Json -Compress')
  let apps=JSON.parse(out.trim()||'[]')
  if(!Array.isArray(apps))apps=[apps]
  appCache={at:Date.now(),apps}
  return apps
}
function stamp(date=new Date()){
  const two=n=>String(n).padStart(2,'0')
  return date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+' '+two(date.getHours())+'.'+two(date.getMinutes())+'.'+two(date.getSeconds())
}
// Returns the reply text, or null when the request turned out not to be a quick action (an app that is not installed).
async function runQuick(action,options={}){
  if(action.op==='clarifyVolume')return 'Mau saya kecilkan volumenya? Bilang “turunkan volume 10 persen” atau “atur volume ke 30 persen”. Belum ada perubahan.'
  const call=options.native||native
  if(process.platform!=='win32'&&!options.native)throw Error('Aksi cepat hanya tersedia di Windows.')
  if(action.op==='volume'){
    const data=await call(['volume',action.mode,...(action.value!==undefined?[String(action.value)]:[])])
    if(!data.ok)throw Error('Volume tidak dapat diatur. Pastikan ada speaker atau headset yang aktif.')
    if(action.mode==='mute')return 'Suara dibisukan. Bilang “nyalakan suara” untuk menyalakannya lagi.'
    if(action.mode==='unmute')return 'Suara menyala lagi, volume '+data.level+'%.'
    if(action.mode==='get')return 'Volume sekarang '+data.level+'%'+(data.muted?' (sedang dibisukan).':'.')
    return 'Volume sekarang '+data.level+'%.'
  }
  if(action.op==='brightness'){
    const data=await call(['brightness',action.mode,...(action.value!==undefined?[String(action.value)]:[])])
    if(!data.ok)throw Error(data.error==='unsupported'?'Kecerahan layar ini tidak bisa diatur dari Windows. Biasanya hanya layar laptop yang bisa. Pakai tombol di monitor.':'Kecerahan tidak dapat diatur.')
    return (action.mode==='get'?'Kecerahan layar sekarang ':'Kecerahan layar sekarang ')+data.level+'%.'
  }
  if(action.op==='media'){
    const data=await call(['media',action.key])
    if(!data.ok)throw Error('Tombol media tidak terkirim.')
    return {play:'Tombol putar/jeda dikirim ke pemutar musik yang aktif.',next:'Lanjut ke lagu berikutnya.',previous:'Kembali ke lagu sebelumnya.',stop:'Pemutar musik dihentikan.'}[action.key]
  }
  if(action.op==='desktop'){
    await (options.powershell||powershell)('(New-Object -ComObject Shell.Application).MinimizeAll()')
    return 'Semua jendela sudah dikecilkan.'
  }
  if(action.op==='lock'){
    const data=await call(['lock'])
    if(!data.ok)throw Error('PC tidak dapat dikunci.')
    return 'PC dikunci.'
  }
  if(action.op==='sleep'){
    // Give the reply a moment to show before Windows goes to sleep.
    setTimeout(()=>void call(['sleep']).catch(()=>{}),options.sleepDelay??1500).unref?.()
    return 'PC akan tidur sebentar lagi.'
  }
  if(action.op==='screenshot'){
    const folder=options.folder||path.join(os.homedir(),'Pictures','Screenshots')
    await fs.mkdir(folder,{recursive:true})
    const file=path.join(folder,'Cik Hermes '+stamp()+'.png')
    await options.beforeCapture?.()
    const data=await call(['screenshot',file]).finally(()=>options.afterCapture?.())
    if(!data.ok)throw Error('Screenshot gagal disimpan.')
    options.saved?.(file)
    return 'Screenshot disimpan di Pictures\\Screenshots sebagai “'+path.basename(file)+'”. Hanya tersimpan di PC ini.'
  }
  if(action.op==='wifi'){
    const script=options.powershell||powershell
    const out=await script(radio(action.mode==='on'?'On':action.mode==='off'?'Off':''))
    let data
    try{data=JSON.parse(String(out).trim())}catch{throw Error('Status Wi-Fi tidak terbaca.')}
    if(!data.found)throw Error('PC ini tidak punya Wi-Fi yang bisa diatur.')
    if(data.access!=='Allowed'||data.result&&data.result!=='Allowed')throw Error('Windows menolak mengubah Wi-Fi. Buka Pengaturan → Privasi → Radio lalu izinkan aplikasi desktop.')
    if(action.mode==='off')return 'Wi-Fi dimatikan. Bilang “nyalakan wifi” untuk menyalakannya lagi.'
    if(action.mode==='on')return 'Wi-Fi dinyalakan. Windows akan tersambung ke jaringan yang biasa dipakai.'
    if(data.state!=='On')return 'Wi-Fi sedang mati.'
    const ssid=await (options.network||network)()
    return ssid?'Wi-Fi menyala dan tersambung ke **'+ssid+'**.':'Wi-Fi menyala tapi belum tersambung ke jaringan.'
  }
  if(action.op==='bluetooth'){
    const script=options.powershell||powershell
    const out=await script(radio(action.mode==='on'?'On':action.mode==='off'?'Off':'','Bluetooth'))
    let data
    try{data=JSON.parse(String(out).trim())}catch{throw Error('Status Bluetooth tidak terbaca.')}
    if(!data.found)throw Error('PC ini tidak punya Bluetooth yang bisa diatur.')
    if(data.access!=='Allowed'||data.result&&data.result!=='Allowed')throw Error('Windows menolak mengubah Bluetooth. Buka Pengaturan → Privasi → Radio lalu izinkan aplikasi desktop.')
    if(action.mode==='off')return 'Bluetooth dimatikan.'
    if(action.mode==='on')return 'Bluetooth dinyalakan.'
    return data.state==='On'?'Bluetooth sedang menyala.':'Bluetooth sedang mati.'
  }
  if(action.op==='song'){
    const apps=await startApps(options.apps)
    if(!pickApp('spotify',apps))return null
    await (options.link||(url=>require('electron').shell.openExternal(url)))('spotify:search:'+encodeURIComponent(action.name))
    return 'Membuka **'+action.name.replace(/[*_`[\]]/g,'')+'** di Spotify. Tinggal tekan putar di hasil teratas.'
  }
  if(action.op==='open'){
    const app=pickApp(action.name,await startApps(options.apps))
    if(!app)return null
    if(!/^[^"<>|\r\n]{1,300}$/.test(app.AppID)||/^[-/]/.test(app.AppID))throw Error('Aplikasi ini tidak dapat dibuka dari sini.')
    await (options.launch||(id=>run(path.join(process.env.SystemRoot||'C:\\Windows','explorer.exe'),['shell:AppsFolder\\'+id]).catch(()=>'')))(app.AppID)
    return 'Membuka **'+app.Name.replace(/[*_`[\]]/g,'')+'**.'
  }
  return null
}
// Names in the Start menu, as far as they are known. The first call only starts reading them.
function installed(){
  if(process.platform==='win32')void startApps().catch(()=>{})
  return (appCache?.apps||[]).map(app=>app?.Name).filter(Boolean)
}
async function installedNames(){
  const apps=await startApps()
  return apps.map(app=>app?.Name).filter(Boolean)
}
module.exports={quickIntent,runQuick,pickApp,clean,request,installed,installedNames}
