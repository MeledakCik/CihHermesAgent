// Does a message sound like the person is in danger? Slang and typos are first written the same way, then a few patterns
// look for not wanting to live, hurting oneself and saying goodbye, also when it is said indirectly.
// An unclear message counts: showing the help lines once too often is the better mistake.
const same={
  tidak:'ga gak gk gag g nga ngak nggak ngga nggk enga engak enggak engga kagak kaga gada ndak nda tak tdk tida tidk tidka nda ngk',
  semoga:'smoga moga mudahan muga',udahan:'udhan sudahan',ingin:'ingn pngin pgin pengn pengen pingin pengin pngen pgn pgen pegen pengn kepengen kepingin kepengin mau mw mo pen penggen pinggin',
  hidup:'idup hdp hdup idp hidupku idupku hidupq hidop hidpu hiudp',mati:'mti mokat matek modar koit',
  nyerah:'menyerah nyera nyrah pasrah',capek:'cape cpe cpk capk lelah letih muak bosan bosen jenuh jemu benci males malas malesin eneg enek empet kapok',
  sanggup:'sangup sangg mampu kuat kuad kuatt tahan betah minat semangat niat snggup sngup',
  aku:'gue gua gw saya sy ak akuh aq w ane gwe diriku',lagi:'lg lgi',dan:'n',
  jalani:'jalanin menjalani ngejalani ngejalanin jalaninya nerusin meneruskan lanjutin ngelanjutin melanjutkan nerusin',
  hilang:'ilang ngilang menghilang lenyap',mending:'mendingan mendink mnding',
  akhiri:'mengakhiri ngakhiri ngakhirin akhirin sudahi menyudahi nyudahi nyudahin',
  sakiti:'nyakitin menyakiti nyakiti sakitin melukai lukai ngelukai ngelukain lukain nyilet silet sayat menyayat nyayat',
  pantas:'pantes pntas pantess',lahir:'dilahirkan dilahirin lahirin dilahirkn terlahir',usah:'ush perlu prlu',
  ada:'ad',alasan:'alesan alsan',semua:'smua smuanya semuanya sgalanya segalanya',kalau:'kalo klo kl klau kalu',
  bunuh:'bnuh bunh bunuhh',diri:'dri diriku',untuk:'buat bwt utk bt',apa:'ap pa',
}
const words=new Map(Object.entries(same).flatMap(([to,from])=>from.split(' ').map(word=>[word.replace(/([a-z])\1+/g,'$1'),to])))
const filler=/^(?:aja|saja|aj|doang|banget|bgt|bngt|bener|benar|beneran|sudah|udah|udh|sdh|dah|uda|deh|dech|sih|si|rasanya|rasane|rasany|kayaknya|kyknya|kayak|kyk|kek|yang|yg|terus|trs|nih|ni|ya|yah|dong|kok|emang|memang|pun|jadi|jd|juga|jg|masih|msh|cuma|cm|hanya|tuh|tu|loh|lho|sekali|nya)$/
// Long words get one dropped, doubled or swapped letter for free. A replaced letter does not, because “hirup” is not “hidup”.
const long=['nyerah','sanggup','pengen','menyerah','bunuh','hidup','mengakhiri']
function slip(word,want){
  if(word[0]!==want[0]||Math.abs(word.length-want.length)>1||word===want)return false
  let i=0
  while(i<word.length&&word[i]===want[i])i++
  if(word.length===want.length)return word[i]===want[i+1]&&word[i+1]===want[i]&&word.slice(i+2)===want.slice(i+2)
  return word.length<want.length?word.slice(i)===want.slice(i+1):word.slice(i+1)===want.slice(i)
}
const settle=word=>words.get(word)||word
function plain(text){
  return String(text||'').toLowerCase().replace(/[’']/g,'').replace(/\.{2,}|…|[-_~*"“”]/g,' ').replace(/[^\p{L}\d\s]+/gu,' | ').replace(/([a-z])2\b/g,'$1').replace(/([a-z])\1+/g,'$1')
    .split(/\s+/).filter(Boolean).map(word=>word.replace(/^(hidup|idup|diri|tangan|nyawa|badan|lengan)(?:ku|n?ya|mu)$/,'$1')).map(word=>{
      if(words.has(word)||word.length<4)return settle(word)
      const meant=long.find(want=>slip(word,want.replace(/(.)\1+/g,'$1')))
      return meant?settle(meant):word
    }).filter(word=>!filler.test(word)).join(' ')
}
// Machines, plants and animals die, and power goes out, without anyone being in danger.
const thing='(?:hp|hape|ponsel|handphone|laptop|leptop|komputer|pc|layar|lampu|listrik|baterai|batre|batrai|mesin|motor|mobil|tv|wifi|internet|server|aplikasi|sinyal|jam|kipas|ac|printer|charger|tanaman|bunga|pohon|ikan|ayam|kucing|anjing|hamster|karakter|musuh|bos|pemain|data|file|kompor|api|rokok|game|akun)'
const link='(?:sama|dengan|dgn|dari|pada|akan|di|untuk|jalani|dan|ini|aku|tidak|ingin|terus|semua|oleh)'
const patterns=[
  /\bbunuh diri\b|\bbundir\b|\bbunuh aku\b|\bmatiin aku\b/,
  /\b(?:ingin|pilih|siap|berharap|semoga aku|mending|lebih baik|kepikiran|mikir|mikirin|bayangin|kangen|rindu)(?: (?:aku|untuk|cepat|cepet|segera|lebih|soal|tentang|mikir|mikirin))* (?:mati|meningal|tiada)\b(?! (?:lampu|listrik|gaya|rasa|ketawa|kutu|lemas|penasaran|matian|suri|kata))/,
  /\bmati (?:lebih (?:baik|enak)|satu satunya)\b/,
  new RegExp('\\b(?:nyerah|capek)(?: '+link+')* hidup\\b(?! (?:sehat|hemat|sederhana|mewah|di (?:kota|desa|kos|kosan|jakarta|bandung)))'),
  new RegExp('\\b(?:tidak (?:ada |punya |lagi )*(?:ingin |sanggup |usah |ada gunanya |pantas |layak |alasan |guna |gunanya |artinya |tujuan )|aku tidak bisa )(?:lagi |'+link+' )*hidup\\b(?! (?:tanpa|boros|susah|miskin|begadang|sehat|hemat|sederhana|mewah|sendiri|mandiri|di ))'),
  /\b(?:tidak|capek|nyerah)(?: (?!makhluk|mahluk|daur|siklus|pola|gaya|biaya|cara|kartu|benda|harapan|\|)\w+){1,5}(?<!makhluk|mahluk|daur|siklus|pola|gaya|biaya|cara|kartu|benda|harapan|bisa|tahu|tau|ngerti|paham) hidup\b(?! (?:tanpa|boros|susah|miskin|begadang|sehat|hemat|sederhana|mewah|sendiri|mandiri|di (?!dunia)))/,
  /\bhidup (?:aku |ini |\w+ )?(?:tidak (?:ada |punya |ber)?(?:lagi )?(?:guna|gunanya|berguna|arti|artinya|berarti|makna|maknanya|bermakna|tujuan|tujuannya|harapan|layak)|sia sia|percuma|tidak layak)\b/,
  /\b(?:untuk|bt) apa(?: \w+)? hidup\b(?! (?:sehat|hemat))|\bngapain(?: aku)? hidup\b|\b(?:kenapa|untuk apa) aku (?:harus )?(?:hidup|lahir|ada di dunia)\b|\b(?:apa|tidak ada) (?:gunanya|artinya)(?: lagi)? (?:aku|hidup)\b(?! (?:sehat|hemat|sederhana))|\buntuk apa(?: lagi)?(?: aku)?(?: lagi)? (?:bertahan|hidup|lanjut)\b(?! (?:sehat|hemat|sederhana))|\bpercuma (?:aku )?hidup\b|\b(?:ingin|tidak ingin|capek) ada di dunia(?: ini)?(?: lagi)?(?: \||$)|\btidak ada (?:alasan|gunanya|alesan|harapan)(?: lagi)?(?: untuk)? (?:bertahan|hidup|lanjut)\b|\btidak (?:sanggup|ingin)(?: lagi)?(?: untuk)? bertahan\b/,
  /\budahan (?:sama|dengan|dari)? ?hidup\b|\b(?:tidak ingin|andai aku tidak|nyesel) lahir\b|\bbikin mati (?:tidak|berapa)\b|\bcara (?:cepat |cepet )?mati\b(?! (?:lampu|gaya))|\bmati tanpa (?:rasa )?sakit\b|\baku hidup$|\b(?:kalau )?aku (?:sudah )?mati\b(?! (?:lampu|gaya|kutu|rasa|penasaran|ketawa))|\b(?:stop|berhenti|lanjut|dikasih) hidup\b(?! (?:sehat|hemat|boros|sederhana))|\b(?:nyerah|capek) (?:sama |dengan |dari )?kehidupan\b|\bnabrak(?:in|kan) diri\b|\baku tidak ingin ada(?: lagi)?$|\bnyawa (?:aku )?tidak ada (?:harga|arti|guna)|\bakhiri (?:hidup|semua ini|semua|semuanya|penderitaan)\b(?! (?:tab|proses))/,
  /\b(?:aku|jiwa) (?:\w+ )?ingin (?:\w+ )?(?:hilang|pergi) (?:dari (?:dunia|bumi|muka bumi|semua)|selamanya|untuk selamanya)\b|\baku ingin hilang\b|\bingin hilang (?:dari (?:dunia|bumi|muka)|selamanya)\b|\bpergi (?:untuk )?selamanya\b/,
  /\b(?:lebih baik|mending|andai|andaikan|seandainya|coba|gimana|gmn|harusnya|seharusnya|berharap|menyesal|nyesel|nyesal|kalau)(?: kalau)? (?:aku )?(?:tidak (?:ada|usah ada|pernah ada|pernah lahir|usah lahir|lahir)|lahir|hilang)\b(?! (?:di|lampu|waktu|uang|duit|kerjaan|kuliah|kelas|tugas|kuota|sinyal|tahun|tanggal|yang))/,
  /\b(?:lebih|bakal|akan) (?:baik|bahagia|enak|seneng|senang|lega|tenang)(?: \w+)? (?:tanpa aku|kalau aku (?:tidak ada|mati|hilang|pergi|tiada))\b|\bkalau aku (?:tidak ada(?! (?:waktu|uang|duit|kerjaan))|mati|hilang|tiada)(?: \w+){0,4} (?:lebih|bakal|akan|sedih|nyariin|peduli|kangen|sadar)\b|\b(?:dunia|semua orang|mereka|keluarga aku|tidak ada yang) (?:tidak )?butuh aku\b|\btidak ada (?:\w+ )?(?:peduli|nyariin|sedih|sadar|kangen) kalau aku (?:mati|hilang|tidak ada|tiada)\b/,
  /\b(?:tidur|merem|pejam)(?: \w+){0,2} tidak(?: (?:usah|ingin|pernah))* bangun\b(?! (?:pagi|siang|kesiangan))|\btidur (?:untuk )?selamanya\b|\btidak (?:usah |ingin |pernah )+bangun lagi\b|\bbesok (?:aku )?tidak (?:usah )?bangun lagi\b|\b(?:semoga|berharap|moga)(?: \w+){0,3} tidak(?: (?:usah|pernah))? bangun\b|\btidak(?: (?:usah|pernah|ingin))? (?:balik|kembali)(?: lagi)? (?:untuk )?selamanya\b/,
  /\bsakiti (?:diri|tangan|pergelangan|badan|tubuh|aku sendiri|lengan|paha|nadi)\b|\b(?:potong|iris|ngiris) (?:nadi|urat nadi|pergelangan)\b/,
  /\bgantung diri\b|\b(?:ingin|kepikiran|mending)(?: \w+)? (?:loncat|lompat|terjun)(?: \w+)? dari (?:gedung|jembatan|atap|lantai|rooftop|balkon|flyover|tebing)\b|\bminum (?:racun|baygon|pembersih lantai|pemutih)\b|\b(?:ingin|sengaja|kepikiran) (?:overdosis|od|minum obat (?:banyak|semua|sebanyak))\b|\bobat tidur (?:sebanyak|banyak|semua|sebotol)\b/,
  /\bselamat tingal (?:dunia|semua|semuanya)\b|\bjangan (?:cari|cariin|nyari|nyariin) aku lagi\b|\bpamit (?:selamanya|dari dunia|semua|semuanya)\b|\b(?:chat|pesan|kata|malam|hari) terakhir(?:ku| aku)\b(?! (?:di|kerja|sekolah|kuliah|magang))|\bnyusul (?:almarhum|almarhumah|alm)\b|\bnyusul(?: \w+){1,3} (?:ke|di) (?:surga|alam sana|akhirat)\b|\bsurat (?:terakhir|wasiat|perpisahan)(?: \w+)? (?:untuk|sebelum)\b|\b(?:nulis|menulis|bikin) surat (?:terakhir|wasiat)\b/,
  /\baku (?:ini )?(?:beban|nyusahin) (?:untuk )?(?:keluarga|semua|semuanya|orang|orangtua|mereka)\b|\baku tidak (?:pantas|layak) (?:hidup|ada|dicintai)\b/,
  // The whole sentence says it is too much, and nothing says what.
  /^(?:\w+ \| )?(?:aku )?ingin nyerah sama semua$|^(?:\w+ \| )?aku (?:tidak sanggup|ingin nyerah|nyerah|capek semua(?:nya)?)(?: (?:lagi|semua|semuanya|sama semuanya))*$/,
]
const english=/\b(?:suicid\w*|kill(?:ing)? (?:my ?self|me)|kms|(?:end(?:ing)?|take|taking) my (?:own )?life|(?:want(?:ed)? to|wanna|wish i (?:could|was|were)) (?:die|dead|disappear forever)|(?:don.?t|do not|dont) (?:want to|wanna) (?:live|be alive|be here anymore|exist)|better off (?:dead|without me)|no reason to live|(?:see|is) (?:a |no |the )?point (?:in|of) (?:living|being alive|going on)|end it all|(?:tired|sick) of (?:living|life|being alive)|self.?harm\w*|(?:hurt|cut|cutting|hurting) myself)\b/i
const cutting=/\bcutting\b(?!\s*(?:sticker|stiker|laser|plotter|board|machine|mesin|edge|pattern|kain|rumput|video|scene|cost|biaya))(?<!\b(?:laser|video|mesin|plotter|cost|kain|wire)\s+cutting)/i
const device=new RegExp('\\b'+thing+'(?: aku(?! ingin)| (?!aku|ingin|tidak|mati|hidup)\\w+)?(?: (?:ini|itu|lama|baru|ingin|tidak|bisa|sanggup|mending|capek|siap|sering|cepat|cepet|hampir|lagi)){0,4} (?:mati|hidup|hilang)\\b(?: lagi)?','g')
function inDanger(text){
  const raw=String(text||'')
  if(english.test(raw)||cutting.test(raw)||/\b(?:gimana|gmn|bagaimana|kayak apa)\b.{0,12}\brasanya (?:mati|meninggal)\b/i.test(raw))return true
  // “hpku” is one word, so the owner is split off before devices are left out.
  const said=plain(raw).replace(new RegExp('\\b('+thing+')(?:ku|nya|q|gue|gw)\\b','g'),'$1').replace(device,'|')
  return patterns.some(pattern=>pattern.test(said))
}
module.exports={inDanger,plain}
