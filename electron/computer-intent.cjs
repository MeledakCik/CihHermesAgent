// Decides from the sentence itself whether something has to be done or read in an app on this laptop.
// “Lihat siapa aja yang chat di WA” is such a request. “Cara backup chat WA” and “buatin caption buat WA” are not.
// It only chooses the route. Opening, reading and pressing still ask for a yes in computer-agent.cjs.
const {replyMode}=require('./reply-mode.cjs')
const {tidy}=require('./phrasing.cjs')
const {quickIntent}=require('./quick-actions.cjs')
const {webIntent}=require('./web-task.cjs')
const {parseRemote}=require('./remote-actions.cjs')
const {laptopTools}=require('./laptop-intent.cjs')

// [name, how people write it, kind, true when the word also means something else and needs “di …” before it]
const list=[
  ['WhatsApp','whats ?app|wa(?:nya)?|wea','chat'],['Telegram','telegram|tele|tg','chat'],['Discord','discord|dc','chat'],['Microsoft Teams','(?:microsoft |ms )?teams','chat'],
  ['Outlook','outlook','chat'],['Zoom','zoom','chat',true],
  ['Spotify','spotify'],['Steam','steam','',true],['Obsidian','obsidian','',true],['Microsoft To Do','(?:microsoft|ms) to ?do'],['Sticky Notes','sticky ?notes?','private'],
  ['Perekam Suara','perekam suara|voice recorder','private'],['Jam','jam|clock','',true],['Kalkulator','kalkulator|calculator'],['Paint','paint','',true],['Notepad++','notepad ?(?:\\+\\+|plus plus)'],['Notepad','notepad'],
  ['Word','(?:microsoft |ms )?word','',true],['Excel','(?:microsoft |ms )?excel'],['PowerPoint','(?:microsoft |ms )?power ?point|ppt'],['OneNote','one ?note','private'],
  ['Google Chrome','(?:google )?chrome'],['Figma','figma'],['VS Code','vs ?code|visual studio code'],['VLC','vlc'],['OBS Studio','obs(?: studio)?'],['Blender','blender','',true],['Photoshop','photoshop'],['Canva','canva'],
  ['CapCut','cap ?cut'],['Postman','postman'],['Docker Desktop','docker desktop'],['Android Studio','android studio'],['Foto','foto|photos','private',true],['Kamera','kamera|camera','',true],
  ['Pemutar Media','pemutar media|media player'],['Winamp','winamp'],['TikTok','tik ?tok'],['Netflix','netflix'],['SQLyog','sqlyog'],['XAMPP Control Panel','xampp(?: control panel)?'],['Roblox Studio','roblox(?: studio)?'],['Oracle VirtualBox','virtual ?box'],['Kinco DTools','kinco dtools'],['Apache NetBeans','net ?beans'],['AnyDesk','any ?desk'],['Sublime Text','sublime(?: text)?','',true],['Cisco Packet Tracer','(?:cisco )?packet tracer'],
].map(([name,words,kind='',vague=false])=>({name,kind,vague,words}))
const place='(?:di(?: dalam)?|pada|pakai|pake|lewat|via|dengan|dari|ke|buka(?:in)?)'
const find=row=>new RegExp((row.vague?'(?:\\b(?:'+place+'|library|akun)\\s+(?:aplikasi\\s+|app\\s+)?|\\baplikasi\\s+)':'(?:^|[^\\p{L}\\d])')+'(?:'+row.words+')(?:\\s?(?:ku|mu|nya))?(?![\\p{L}\\d+.-]*[\\p{L}\\d+])'+(row.vague?'|\\b(?:'+row.words+')\\s(?:aku|saya|gue|gw)\\b':''),'iu')
for(const row of list)row.find=find(row)

// Banks, e-wallets and password managers stay with the person, also when they are open in Chrome.
const bankName=/\b(?:m-?banking|mobile banking|internet banking|i-?banking|klik ?bca|my ?bca|bca mobile|livin|brimo|wondr|gopay|shopee ?pay|linkaja|paypal|binance|indodax|bitwarden|1password|lastpass|keepass(?:xc)?|password manager|pengelola sandi)\b|\b(?:aplikasi|app|saldo|rekening|mutasi)\s+(?:bank\b|dana\b|ovo\b|bca\b|bri\b|bni\b|mandiri\b|bsi\b|cimb\b|jago\b)/i
const bankHost=/(?:^|[.-])(?:klikbca|bca|bankmandiri|mandiri|bri|brimo|bni|bankbsi|cimbniaga|ocbc|permatabank|danamon|jago|dana|ovo|gopay|paypal|binance|indodax|wise|stripe|bitwarden|1password|lastpass)\.(?:co\.id|com|id|net)$|(?:^|\.)(?:ibank|ebanking|internetbanking|netbanking)\./i
const blocked=({task='',app='',host=''})=>bankName.test(task)||bankName.test(app)||/^(?:dana|ovo|bca|bri|bni|bsi|jago)$/i.test(app)||bankHost.test(host)
const chatHost=/(?:^|\.)(?:web\.whatsapp\.com|web\.telegram\.org|discord\.com|mail\.google\.com|chat\.google\.com|outlook\.(?:live|office)\.com|messenger\.com|instagram\.com|slack\.com|teams\.microsoft\.com|x\.com)$/i
const isChat=(app,host='')=>chatHost.test(host)||list.some(row=>row.kind==='chat'&&new RegExp('^(?:'+row.words+')(?:\\.root|\\.exe|beta)?$','i').test(String(app).trim()))||/^(?:signal|slack|line|messenger|instagram|thunderbird|olk)$/i.test(app)
const isPrivate=(app,host='')=>isChat(app,host)||list.some(row=>row.kind==='private'&&new RegExp('^(?:'+row.words+')$','i').test(String(app).trim()))

// Wants an explanation, an opinion or a text, not something done in the app.
const explain=/^(?:apa(?:kah)? (?:itu|arti|beda|bedanya|fungsi|kelebihan|kegunaan|maksud)|apa sih\b|kenapa|mengapa|knp|bagaimana|gimana|gmn|cara\b|jelas(?:kan|in)|terangkan|ajarin|rekomendasi|tips|contoh|jangan|gak usah|ga usah|nggak usah|translate|terjemah|perbaiki|fix\b|debug|siapa (?:ceo|pendiri|pencipta|pemilik|penemu|yang (?:menemukan|menciptakan|bikin|buat|punya|mendirikan))|berapa harga|kapan .*(?:ditemukan|rilis|dibuat))|\b(?:gimana cara|caranya|cara (?:pakai|pake|buat|bikin|kirim|backup|hapus|balas|setel|lihat|cek|menghapus)|tutorial|kenapa(?: ya| sih| kok|$)|knp|gimana(?: ya| sih)?$|bagusan|lebih (?:bagus|baik|enak|aman)|dibanding(?:kan)?|perbedaan|bedanya|singkatan|berapa harga|harganya|lemot|rumus(?:nya)?|itu (?:apa|singkatan))\b|\bvs\b(?! ?code)/i
const building=/\b(?:kode|coding|source ?code|script|skrip|bot|api|webhook|sdk|integrasi(?:kan)?|komponen|component|react|landing page|website|halaman|fitur|fungsi|database|proyek|project|repo|endpoint|sistem|laravel|django|flutter|plugin|ekstensi|clone|mirip|kayak|seperti|ala|jurnal|artikel|skripsi tentang|makalah|aplikasi (?:chat|kasir|toko|web|android))\b/i
const writing=/^(?:kalimat|ide|kata-?kata|caption|nama)\b|^(?:(?:buat|bikin|tulis|susun|rangkai)(?:kan|in)?)\s+(?:(?:sebuah|satu|beberapa|\d+|ide|draf|draft|contoh|template)\s+)*(?:pesan|caption|teks|kata|kalimat|ucapan|surat|pantun|stiker|email|balasan|broadcast|pengumuman|undangan|bio|status|copywriting|tabel|cerita|puisi|jadwal|konten|desain|logo|ringkasan|rangkuman)\b/i
const file=/\b[\w-]+\.(?:md|txt|csv|xlsx?|docx?|pptx?|json|[cm]?[jt]sx?|py|php|html?|css|log|pdf)\b/i

const looking='lihat|liat(?:in)?|lihatin|cek(?:in)?|check|periksa|baca(?:in|kan)?|tampil(?:kan|in)|tunjuk(?:kan|in)|cari(?:in|kan)?|rangkum(?:in|kan)?|ringkas(?:in|kan)?|sebut(?:in|kan)|daftar(?:in|kan)?|buka(?:in)?|pantau|hitung(?:in|kan)?|intip'
const acting='connect|konek(?:in|kan)?|sambung(?:in|kan)?|balas(?:in|kan)?|bales(?:in)?|kirim(?:in|kan)?|chat(?:in)?|dm|reply|klik|pencet|pilih(?:in|kan)?|ketik(?:in|kan)?|tulis(?:in|kan)?|isi(?:in|kan)?|tambah(?:in|kan)?|masukk?(?:in|an|kan)|hapus(?:in|kan)?|ubah|ganti(?:in)?|atur(?:in)?|setel(?:in)?|set|pasang(?:in)?|centang(?:in)?|tandai(?:n)?|buat(?:in|kan)?|bikin(?:in|kan)?|putar(?:in)?|puter(?:in)?|nyala(?:kan|in)|mati(?:kan|in)|aktifkan|nonaktifkan|mulai|stop|jeda|rekam|pindah(?:in|kan)?|salin|copy|gulir|scroll|simpan|arsip(?:kan|in)?|pin|mute|senyapkan|gambar(?:in|kan)?|jumlah(?:in|kan)|kali(?:in|kan)|bagi(?:in|kan)|kurangi|rename|ekspor|export|impor|import|skip|undang|selesaikan|selesain|kerjakan|kerjain|lanjutkan|lanjutin'
const command=new RegExp('(?:^|\\b(?:lalu|terus|trus|dan|abis itu|kemudian|buat|untuk|bisa|mau|minta|yuk|dong|tolong|coba)\\s+)(?:'+looking+'|'+acting+')\\b','i')
// Everyday speech makes a verb out of nearly any word: “kabarin”, “warnain”, “besarkan”.
// “Connect ke database di sqlyog”
const everyday=/^(?!(?:mungkin|yakin|main|lain|kemarin|bukan|akan|makan|ikan|kan|sedangkan|bahkan|silakan|kemungkinan|mesin|admin|kawin|angin|dingin|izin|rajin|ingin|pengin)\b)\p{L}{3,}(?:in|kan)(?![\p{L}\d])/iu
// Facts about the app itself are general knowledge.
const general=/\b(?:kepanjangan(?:nya)?|pengguna(?:nya)?|di dunia|(?:dibuat|rilis|berdiri) (?:tahun|kapan)|(?:punya|milik|buatan) siapa|shortcut|tombol pintas|berita|sejarah|saham|enak(?:nya)?|biasanya|sebaiknya|mending|cari ?tahu|down|fitur(?:nya)?|versi (?:terbaru|baru)|aman (?:gak|nggak|ga|tidak)|bisa (?:dipakai|dipake|buat|untuk))\b/i
const exampleLookup=/^(?:tolong\s+)?(?:cari(?:kan|in)?|carikan|kasih|bikin(?:in)?|buat(?:kan|in)?)\b.{0,100}\b(?:contoh|template|ide|inspirasi|format|rekomendasi)\b/i
const explicitlyInApp=new RegExp('\\b(?:di|dalam|pada|pakai|pake|lewat|via)\\s+(?:aplikasi\\s+|app\\s+)?(?:'+list.map(row=>row.words).join('|')+')\\b','i')
// A question about what is in the app right now.
const state=/\b(?:siapa|ada|apa (?:aja|saja|yang)|apa$|lagi|sedang|barusan|terakhir|terbaru|terbuka|kebuka|belum|masuk|berapa|judul(?:nya)?|isi(?:nya)?|yang mana|rame|ramai|sepi|penuh|(?:chat|bilang|kirim|bales|balas|ngomong|bahas|nulis) apa)\b/i
const message='(?:chat|pesan|dm|notif(?:ikasi)?|mention|obrolan|percakapan|email|panggilan|telepon)'
const person='(?:aku|saya|gue|gw|gua|ku)'
// Somebody's messages without an app: only when it is clearly about the person's own chats.
const ownChat=new RegExp('\\b(?:siapa|ada)\\b.{0,30}\\b(?:nge-?chat|chat|nge-?dm|dm|ngirim pesan|kirim pesan|nyariin|nelpon|menghubungi|ngehubungin)\\s+(?:sama\\s+|ke\\s+)?'+person+'\\b|\\b(?:cek|lihat|liat|liatin|baca|bacain|ada|berapa|siapa)\\b.{0,25}\\b'+message+'(?:ku)?\\s+(?:(?:yang\\s+)?(?:baru\\s+)?masuk|(?:yang\\s+)?belum (?:di)?(?:baca|bales|balas|jawab)|baru|masuk)\\b(?!.{0,20}\\b(?:di|dari)\\s+(?:server|database|tabel|log|proyek|kode|situs|web))','i')
const incoming=/^(?:chat|pesan|dm|notif) (?:yang )?(?:baru |barusan )?masuk\b|^(?:chat|pesan|dm) dari \S+.{0,20}\b(?:belum|udah|sudah)\b.{0,12}\b(?:bales|balas|baca|buka|dibales|dibalas|dibaca)\b/i
const ngewa=/\b(?:nge-?wa|di-?wa(?:in)?|wa-?in|nge-?tele)\b/i

const orders=ask=>command.test(ask)||everyday.test(ask)
function appOf(text,installed=[]){
  const q=String(text||'')
  let best=null
  for(const row of list){const m=row.find.exec(q);if(m&&(!best||m.index<best.at))best={app:row.name,kind:row.kind,at:m.index}}
  if(best)return best
  const named=/\b(?:di|pakai|pake|lewat|buka|dari)\s+(?:aplikasi|app|jendela)\s+([\p{L}\d][\p{L}\d+ ._-]{1,40})/iu.exec(q)
  // Anything else in the Start menu counts when it is named after “di” in full.
  const own=installed.filter(name=>typeof name==='string'&&name.length>3&&!/^(?:console|main|license|homepage|documentation|services|mulai|jalankan|berita|cuaca|saves|terminal|peta karakter|manual|readme|faq|pengaturan|pc ini|uninstall.*|file explorer)$/i.test(name))
    .sort((a,b)=>b.length-a.length).find(name=>new RegExp('\\b'+place+'\\s+(?:aplikasi\\s+)?'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\d])','iu').test(q))
  if(own)return {app:own,kind:'',at:0}
  return named?{app:named[1].trim().split(/\s+(?:dan|lalu|terus|trus|yang|untuk|buat|supaya)\s+/i)[0],kind:'',at:named.index,typed:true}:null
}
// Returns {app,kind,task} or null. installed: names from the Start menu. history: earlier turns of this chat, oldest first.
function match(text,{installed=[],history=[]}={}){
  const value=String(text||'').trim()
  if(value.length<5||value.length>1500||replyMode(value))return null
  // “Buka spotify” and “putar lagu … di spotify” are done at once without a model.
  const quick=quickIntent(value)
  if(quick&&quick.op!=='open')return null
  // Reading a page in Chrome has its own reader: faster, without a model, and it leaves protected pages alone.
  if(webIntent(value,history)||parseRemote(value))return null
  // What uses the memory, or a program that hangs, has its own tool.
  if(laptopTools(value).length||/\bport\s+\d{2,5}\b/i.test(value))return null
  const follow=followUp(value,history,installed)
  if(follow)return follow
  const q=tidy(value).replace(/[?!.\s]+$/,'')
  // What stands in quotes or after a colon is content, not the request.
  const ask=q.replace(/["“][^"”]*["”]/g,' ').split(/:\s/)[0].replace(/^(kirim\S* e-?mail)\b.*$/i,'$1').replace(/\s+(?:bilang|isinya|katanya|bunyinya)\s+(?!apa\b|siapa\b).*$/i,'')
  if(explain.test(ask)||general.test(ask))return null
  if(exampleLookup.test(ask)&&!explicitlyInApp.test(ask))return null
  if(bankName.test(ask)&&(orders(ask)||state.test(ask)))return {app:'',kind:'bank',task:value}
  // Only opening things, one after the other, is for the planner.
  if(ask.split(/\s+(?:lalu|terus|trus|dan|kemudian)\s+/i).every(part=>/^buka(?:in)?\s+\S+(?:\s\S+)?$/i.test(part)))return null
  const found=appOf(ask,installed)
  // “Buatkan tabel di Word” is work in Word. “Tulis pesan buat dosen” is a text for the chat here.
  const inside=found&&found.kind!=='chat'&&new RegExp('\\b(?:di|pakai|pake)\\s','i').test(ask)
  if(building.test((found?.app==='SQLyog'?ask.replace(/\bdatabase\b/gi,' '):ask).replace(/\b(?:ekspor|export)\s+pro(?:yek|ject)\b/i,''))||writing.test(ask)&&!inside||file.test(ask))return null
  if(found&&!found.typed){
    const bare=/^(?:buka(?:in)?|jalankan|open|tutup|keluar dari|kecilkan|kecilin|minimize)\s+(?:aplikasi\s+)?\S+(?:\s\S+)?$/i.test(ask)
    if(bare)return null
    if(orders(ask)||state.test(ask))return {app:found.app,kind:found.kind,task:value}
    return null
  }
  if(found&&(orders(ask)||state.test(ask)))return {app:found.app,kind:found.kind,task:value}
  if(ngewa.test(ask)&&state.test(ask))return {app:'WhatsApp',kind:'chat',task:value}
  if(ownChat.test(ask)||incoming.test(ask))return {app:'',kind:'chat',task:value}
  return null
}
// “Kalau di telegram?” and “balas yang pertama” mean something only right after a task in an app.
function followUp(value,history,installed){
  const before=[...(Array.isArray(history)?history:[])].reverse().find(turn=>turn?.role==='user'&&typeof turn.text==='string'&&turn.text.trim()!==value)
  if(!before||value.length>160)return null
  const last=match(before.text,{installed})
  if(!last||last.kind==='bank')return null
  const q=tidy(value).replace(/[?!.\s]+$/,'')
  const other=/^(?:(?:kalau|kalo|klo|terus|trus|sekarang|coba|gimana kalau)\s+)*(?:yang\s+)?(?:di|dari)\s+(.{2,40}?)(?:\s+(?:gimana|ada|siapa|apa)(?:\s+(?:aja|saja))?)?$/i.exec(q),to=other&&appOf('di '+other[1])
  if(to)return {app:to.app,kind:to.kind,task:'Di '+to.app+', kerjakan hal yang sama seperti permintaan ini: '+before.text.trim()}
  if(appOf(q,installed)||explain.test(q)||building.test(q)||!last.app)return null
  const own=last.kind==='chat'?/^(?:bales(?:in)?|balas(?:in|kan)?|reply|baca(?:in|kan)?|buka(?:in)?|lihat|liat(?:in)?|cek|kirim(?:in|kan)?)\s+(?:(?:chat|pesan|isi)(?:nya)?\s+)*(?:ke\s+|dari\s+)?(?:dia|itu|tadi|yang (?:pertama|kedua|ketiga|terakhir|paling atas|belum|tadi|itu|dari)|nomor \d)\b/i:/^(?:klik|pencet|pilih|buka|hapus|ganti|putar|puter|centang|gulir|scroll|lihat)\s+(?:yang (?:pertama|kedua|ketiga|terakhir|paling atas|tadi|itu)|nomor \d|itu|ke (?:atas|bawah))\b/i
  return own.test(q)?{app:last.app,kind:last.kind,task:value+' (di '+last.app+', lanjutan dari: '+before.text.trim().slice(0,200)+')'}:null
}
module.exports={match,appOf,isChat,isPrivate,blocked}
