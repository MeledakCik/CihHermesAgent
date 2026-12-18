// Local app names only. Never include a document title, path, package list or serial in the model prompt.
const {tidy}=require('./phrasing.cjs')
const phone=/\b(?:hp|hape|ponsel|android|smartphone|handphone)(?:ku|nya)?\b/i
const windows=/\b(?:laptop|pc|komputer|windows)(?:ku|nya)?\b/i
function inventoryIntent(text){
  if(typeof text!=='string'||text.length>155||/[\n\r:;/"“]/.test(text))return null
  const q=tidy(lead(text).replace(/[.?!]+$/,'')).toLowerCase()
    .replace(/\bsoftware\b/g,'program')
    .replace(/\b(?:laptop|komputer) windows\b/g,'laptop')
    .replace(/\bhp android\b/g,'hp')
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
  return text.trim().replace(/^(?:(?:hey|hai|halo|helo|hello|hi|eh|oi|guys|kakak|kak|bang|gan|bro|sis|bos|maaf|maap|maafin aku|permisi|cik ?hermes|dong|ya)[,! ]+)+/i,'')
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
module.exports={observation,inventoryIntent,names,lead,catalog,selectNamed,classifyWindow}
