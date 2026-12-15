// Calendar and mail in plain words. Everything here goes straight from this laptop to Google and back: no model reads
// it. Adding an event or sending a message always shows a card with the full content first.
const {clean,request}=require('./quick-actions.cjs')
const {days:weekdays}=require('./clock.cjs')
const {parseTime,clockText,whenText}=require('./reminder-time.cjs')
const CAL='https://www.googleapis.com/calendar/v3/calendars/primary/events',MAIL='https://gmail.googleapis.com/gmail/v1/users/me/messages'
const plain=(text,max=200)=>String(text??'').replace(/[\r\n\t]+/g,' ').replace(/[*_`[\]<>|]/g,'').replace(/\s+/g,' ').trim().slice(0,max)
const midnight=(date,add=0)=>new Date(date.getFullYear(),date.getMonth(),date.getDate()+add)
const address=/[\w.+-]{1,64}@[a-z\d-]+(?:\.[a-z\d-]+)+/i
const thing='(?:jadwal|agenda|kalender|calendar|acara|meeting|rapat|pertemuan|janji temu|janji)(?:ku|nya)?'
const other=/\b(?:kereta|bola|bioskop|film|sholat|shalat|salat|imsak|kuliah|liga|pesawat|bus|konser|tv|pertandingan|lms|krl|lomba|cpns|ujian)\b/
const mail='(?:e-?mails?|surel|surat elektronik|gmail|inbox|kotak masuk)(?:ku|nya)?'
const verbs='buat(?:kan|in)?|bikin(?:in)?|tambah(?:kan|in)?|masuk(?:kan|in)|catat|jadwal(?:kan|in)|atur(?:kan|in)?|tandai|set|(?:me)?masukkan|menambahkan|menandai|mengatur|membuat'
function googleIntent(text,now=new Date()){
  if(typeof text!=='string'||text.length>3000)return null
  // Send: “kirim email ke a@b.com subjek Halo isi Besok jadi ya”.
  const send=/^(?:(?:tolong|coba|bantu)\s+)*(?:kirim(?:kan|in)?|tulis(?:kan|in)?|balas(?:kan|in)?)\s+(?:e-?mail|gmail)\b([\s\S]*)$/i.exec(text.trim())
  if(send){
    const to=address.exec(send[1])?.[0]||''
    if(!to&&!/^\s*(?:(?:tolong|coba|bantu)\s+)*kirim/i.test(text))return null
    const body=/\b(?:isi(?:nya)?|pesan(?:nya)?|bilang)\s*[:=]?\s+([\s\S]+)$/i.exec(send[1])
    const subject=/\b(?:subjek|subject|judul)(?:nya)?\s*[:=]?\s+([\s\S]+?)(?=[,;.]?\s+(?:isi(?:nya)?|pesan(?:nya)?|bilang)\b|$)/i.exec(body?send[1].slice(0,body.index)+' isi':send[1])
    return {op:'send',to,subject:plain(subject?.[1]||''),body:(body?.[1]||'').trim()}
  }
  if(text.length>200||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/\?+/g,'').trim()
  const asked=request(text),add=new RegExp('^(?:'+verbs+')\\s+').exec(asked)
  if(add&&(/^(?:jadwal(?:kan|in))/.test(asked)||new RegExp('^\\S+\\s+(?:(?:saya|aku|untuk|sebuah|acara)\\s+)*(?:rapat|meeting|pertemuan|janji)\\b').test(asked)||/\b(?:jadwal|agenda|acara|event|kalender|calendar)\b/.test(q))&&!/\b(?:aplikasi|kode|file|tabel|halaman|fitur|excel|csv|contoh|template|belajar|pengingat|notulen|undangan|surat|materi|ringkasan|catatan|database|komponen|menu)\b/.test(q)){
    const said=text.trim(),from=said.toLowerCase().indexOf(asked.split(' ')[0]),raw=said.slice(Math.max(0,from)).replace(/[.!?]+$/,'').replace(/\s*\b(?:di|ke|dalam|pada)\s+(?:google\s+)?(?:kalender|calendar|jadwal|agenda)(?:ku|nya)?\b/i,'')
    const time=parseTime(raw,{now})
    const title=plain((time?.rest||raw).replace(/¦/g,' ').replace(new RegExp('^\\s*(?:'+verbs+')\\s+(?:(?:untuk )?(?:saya|aku)\\s+|sebuah\\s+|baru\\s+)?(?:(?:jadwal|agenda|acara|event)\\s+(?:untuk\\s+)?)?','i'),'').replace(/(?:(?:\s+|^)(?:pada|di|untuk|ya|dong))+\s*$/i,''),150)
    if(!time&&!/\b(?:kalender|calendar|agenda)\b/.test(q))return null
    return {op:'add',title:title&&title[0].toUpperCase()+title.slice(1),at:time?.at||0,repeat:!!time?.repeat,problem:time?.problem||''}
  }
  // Deleting is not built in. Saying so is better than a model that claims it was done.
  if(/^(?:hapus(?:kan|in)?|batal(?:kan|in)?|menghapus|membatalkan)\s+/.test(request(text))&&(/\b(?:kalender|calendar)(?:ku|nya)?\b/.test(q)||new RegExp('^\\S+\\s+(?:semua\\s+)?'+thing+'\\b').test(request(text)))&&!/\b(?:aplikasi|kode|file|folder|tabel|halaman|fitur|database|excel|csv|komponen)\b/.test(q))return {op:'remove'}
  if(!other.test(q)&&new RegExp('\\b'+thing+'\\b').test(q)){
    const weekday=weekdays.slice(1).find(day=>new RegExp('\\b'+day+'\\b').test(q)),ahead=weekday?(weekdays.indexOf(weekday)-now.getDay()+7)%7:0,monday=7-(now.getDay()+6)%7
    const span=weekday?/\bdepan\b/.test(q)?{from:monday+weekdays.indexOf(weekday)-1,days:1,name:weekday+' depan'}:{from:ahead,days:1,name:'hari '+weekday}:/\b(?:minggu|pekan) depan\b/.test(q)?{from:monday,days:7,name:'minggu depan'}:/\bbesok\b/.test(q)?{from:1,days:1,name:'besok'}:/\blusa\b/.test(q)?{from:2,days:1,name:'lusa'}:/\b(?:minggu ini|seminggu|pekan ini|7 hari)\b/.test(q)?{from:0,days:7,name:'7 hari ke depan'}:{from:0,days:1,name:'hari ini'}
    const rest=request(text).replace(new RegExp('\\b'+thing+'\\b','g'),' ').replace(/\b(?:senin|selasa|rabu|kamis|jumat|sabtu|apakah|adakah|memiliki|mempunyai|tunjukkan|tunjukin|pagi|siang|sore|malam|nanti|terdapat|rencana|pada|semua|apa|aja|saja|ada|cek|lihat|liat|tampilkan|baca|bacakan|sebutkan|buka|google|di|aku|saya|gue|ku|hari|ini|besok|lusa|minggu|seminggu|pekan|7|ke|depan|untuk|yang|berapa|punya|nggak|ga|gak|tidak|sekarang|dan|atau|isi|daftar|sih|nih)\b/g,' ').trim()
    if(!rest&&!(q==='buka kalender'||q==='buka calendar'))return {op:'agenda',...span}
  }
  if(new RegExp('\\b'+mail+'\\b').test(q)){
    const asked=request(text)
    // “Email dari Budi”: only a name or an address, so the search stays a plain sender search.
    const from=/\bdari\s+([\w.@+-]+(?:\s[\w.@+-]+)?)(?:\s+(?:hari ini|yang (?:baru|belum dibaca)|terbaru|terakhir))?$/.exec(asked)
    const who=from&&!/^(?:saya|aku|ku|mana|siapa|pengirim|semua|yang|kemarin|tadi|pagi|hari|gmail|inbox|\d+)\b/.test(from[1])?from[1]:''
    const rest=(who?asked.slice(0,from.index):asked).replace(new RegExp('\\b'+mail+'\\b','g'),' ').replace(/\b(?:apakah|adakah|periksa|tunjukkan|tunjukin|mendapat(?:kan)?|dapat|menerima|punya|memiliki|semua|terakhir|untuk|apapun|jika|kalau|pesan|suatu|apa|aja|saja|ada|cek|lihat|liat|tampilkan|baca|bacakan|sebutkan|ringkas|ringkaskan|ringkasin|rangkum|rangkumkan|ringkasan|rangkuman|di|aku|saya|gue|hari|ini|yang|belum|dibaca|penting|baru|masuk|terbaru|berapa|nggak|ga|gak|tidak|sekarang|isi|daftar|sih|nih|dari)\b/g,' ').trim()
    if(!rest&&/\b(?:ada|cek|lihat|liat|tampilkan|baca|bacakan|ringkas\w*|rangkum\w*|ringkasan|penting|belum|baru|terbaru|periksa|tunjuk\w*|men\w+|dapat|punya|terakhir)\b/.test(q))return {op:'mail',all:!!who||/\b(?:semua|terbaru|baru|masuk|terakhir)\b/.test(q)&&!/penting/.test(q),...(who?{from:who}:{})}
  }
  return null
}
const header=(message,name)=>(message.payload?.headers||[]).find(h=>h.name?.toLowerCase()===name)?.value||''
const entities={'&amp;':'&','&lt;':'','&gt;':'','&quot;':'"','&#39;':"'"}
const snippet=text=>plain(String(text||'').replace(/&(?:amp|lt|gt|quot|#39);/g,e=>entities[e]).replace(/[\u200b-\u200f\ufeff]|\u034f|\u00ad/g,''),160)
const sender=value=>plain(String(value).replace(/<[^>]*>/g,'').replace(/"/g,''),60)||plain(address.exec(value)?.[0]||'Tanpa nama',60)
const mime=text=>/^[\x20-\x7e]*$/.test(text)?text:'=?UTF-8?B?'+Buffer.from(text).toString('base64')+'?='
function createGoogleWork({google,now=Date.now}){
  async function events(from,days,signal){
    const start=midnight(new Date(now()),from),end=midnight(new Date(now()),from+days)
    const data=await google.api('calendar',CAL+'?'+new URLSearchParams({timeMin:start.toISOString(),timeMax:end.toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'30',fields:'items(summary,location,status,start,end)'}),{signal})
    return (data.items||[]).filter(e=>e.status!=='cancelled').map(e=>{
      const whole=!!e.start?.date,at=whole?new Date(e.start.date+'T00:00').getTime():Date.parse(e.start?.dateTime)
      return {title:plain(e.summary||'Tanpa judul',120),place:plain(e.location,80),whole,at,end:whole?0:Date.parse(e.end?.dateTime)}
    }).filter(e=>Number.isFinite(e.at))
  }
  const line=e=>(e.whole?'Sepanjang hari':clockText(e.at)+(Number.isFinite(e.end)&&e.end>e.at?'–'+clockText(e.end):''))+' · **'+e.title+'**'+(e.place?', '+e.place:'')
  async function agenda({from=0,days=1,name='hari ini'}={},signal){
    const rows=await events(from,days,signal)
    if(!rows.length)return 'Tidak ada jadwal '+name+' di Google Calendar.'
    if(days===1)return '**Jadwal '+name+'**\n\n'+rows.map(e=>'- '+line(e)).join('\n')
    const groups=Map.groupBy(rows,e=>midnight(new Date(Math.max(e.at,midnight(new Date(now())).getTime()))).getTime())
    return '**Jadwal '+name+'**\n\n'+[...groups].map(([day,list])=>'**'+new Date(day).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'})+'**\n\n'+list.map(e=>'- '+line(e)).join('\n')).join('\n\n')
  }
  async function unread(signal,{all=false,from='',max=6}={}){
    const q=from?'in:inbox newer_than:60d from:('+from.replace(/[^\w.@+ -]/g,'')+')':all?'is:unread in:inbox newer_than:7d':'is:unread in:inbox newer_than:7d {is:important is:starred} -category:promotions -category:social'
    const list=await google.api('mail',MAIL+'?'+new URLSearchParams({q,maxResults:String(max)}),{signal})
    const rows=await Promise.all((list.messages||[]).slice(0,max).map(m=>google.api('mail',MAIL+'/'+encodeURIComponent(m.id)+'?format=metadata&metadataHeaders=From&metadataHeaders=Subject&fields=snippet,internalDate,payload/headers',{signal})))
    return rows.map(m=>({from:sender(header(m,'from')),subject:plain(header(m,'subject')||'Tanpa subjek',120),text:snippet(m.snippet),at:Number(m.internalDate)||0}))
  }
  async function mails(intent,signal){
    const rows=await unread(signal,intent)
    if(intent.from)return rows.length?'**'+rows.length+' email terakhir dari '+plain(intent.from,60)+'**\n\n'+rows.map(m=>'- **'+m.subject+'**'+(m.at?', '+whenText(m.at,now()):'')+(m.text?': '+m.text:'')).join('\n'):'Tidak ada email dari '+plain(intent.from,60)+' dalam 60 hari terakhir.'
    if(!rows.length)return intent.all?'Tidak ada email baru yang belum dibaca dalam 7 hari terakhir.':'Tidak ada email penting yang belum dibaca dalam 7 hari terakhir. Untuk melihat semuanya, bilang **cek email terbaru**.'
    return '**'+rows.length+' email '+(intent.all?'terbaru':'penting')+' yang belum dibaca**\n\n'+rows.map(m=>'- **'+m.subject+'** dari '+m.from+(m.at?', '+whenText(m.at,now()):'')+(m.text?': '+m.text:'')).join('\n')
  }
  // ask shows the card in the chat. Without it, as in the mini bar, nothing is written.
  async function run(intent,{ask,signal}={}){
    if(intent.op==='remove')return 'Menghapus atau membatalkan acara belum bisa dari Cik Hermes. Buka acaranya di [Google Calendar](https://calendar.google.com), lalu hapus dari sana.'
    if(intent.op==='agenda')return agenda(intent,signal)
    if(intent.op==='mail')return mails(intent,signal)
    if(!ask)return null
    const state=await google.status()
    if(!state.connected)await google.api(intent.op==='add'?'calendar':'send',intent.op==='add'?CAL:MAIL)
    if(intent.op==='add'){
      if(intent.problem)return intent.problem
      if(intent.repeat)return 'Jadwal berulang belum bisa kubuat di kalender. Sebut satu tanggal dulu, atau pakai pengingat berulang.'
      if(!intent.title||!intent.at)return 'Acaranya apa dan jam berapa? Contoh: **tambah jadwal rapat tim besok jam 10 pagi**.'
      const end=intent.at+3600000
      if(!await ask({kind:'calendar',title:'Tambah ke Google Calendar?',info:'“'+intent.title+'”, '+whenText(intent.at,now())+' sampai '+clockText(end)+'.',button:'Tambah jadwal'}))return 'Jadwal tidak ditambahkan.'
      signal?.throwIfAborted()
      await google.api('calendar',CAL,{method:'POST',signal,body:{summary:intent.title,start:{dateTime:new Date(intent.at).toISOString()},end:{dateTime:new Date(end).toISOString()}}})
      return 'Ditambahkan ke Google Calendar: **'+intent.title+'**, '+whenText(intent.at,now())+'.'
    }
    if(!intent.to||!intent.body)return 'Tulis alamat dan isinya. Contoh: **kirim email ke nama@contoh.com subjek Rapat isi Besok jadi jam 10 ya**.'
    const subject=intent.subject||'(tanpa subjek)'
    if(intent.body.length>1500)return 'Isi email paling panjang 1.500 karakter supaya bisa diperiksa utuh sebelum dikirim.'
    if(!await ask({kind:'mail',title:'Kirim email ini?',info:'Dikirim dari akun Google kamu ke '+intent.to+'.',detail:'Subjek: '+subject+'\n\n'+intent.body,button:'Kirim email'}))return 'Email tidak dikirim.'
    signal?.throwIfAborted()
    const raw=['To: '+intent.to,'Subject: '+mime(intent.subject),'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(intent.body).toString('base64').replace(/.{76}/g,'$&\r\n')].join('\r\n')
    await google.api('send',MAIL+'/send',{method:'POST',signal,body:{raw:Buffer.from(raw).toString('base64url')}})
    return 'Email terkirim ke '+intent.to+'.'
  }
  return {run,events,unread,line}
}
module.exports={googleIntent,createGoogleWork}
