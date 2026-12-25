// Routines the person sets up in plain words: a mode such as “mode kerja” that opens apps, plays music and turns on
// Do Not Disturb, and a morning summary. Both run on this laptop without a model.
const {randomUUID}=require('node:crypto')
const {clean,request}=require('./quick-actions.cjs')
const {days}=require('./clock.cjs')
const {parseTime,nextTime,clockText}=require('./reminder-time.cjs')
const plain=(text,max=60)=>String(text||'').replace(/[*_`[\]<>|\r\n]/g,'').replace(/\s+/g,' ').trim().slice(0,max)
const cap=text=>text&&text[0].toUpperCase()+text.slice(1)
const word='([a-z][a-z-]{1,18})'
// Modes of other things, such as “mode gelap” or “mode agent”, are not routines.
const taken=/^(?:gelap|terang|dark|light|agent|rencana|plan|pro|flash|pesawat|hemat|lanjutan|sederhana|airplane|incognito|penyamaran|developer|pengembang|aman|safe|sleep|apa|yang|ini|itu)$/
function parseSteps(text){
  const steps=[],unknown=[]
  for(const part of String(text).split(/\s*(?:,|;|\+|&|\bdan\b|\blalu\b|\bterus\b|\btrus\b)\s*/i)){
    const q=clean(part).replace(/^(?:buka(?:in|kan)?|nyala(?:kan|in)|aktif(?:kan|in)|aplikasi)\s+/,'').trim()
    if(!q)continue
    if(/^(?:mode\s+)?(?:jangan ganggu|jangan di ?ganggu|dnd|do not disturb|senyap|fokus)$/.test(q)){steps.push({type:'quiet'});continue}
    const music=/^(?:putar|play|setel)\s+(?:musik|lagu)(?:\s+(?:di|dari|pakai)\s+(.+))?$|^(?:musik|lagu)$/.exec(q)
    if(music){steps.push({type:'music',name:plain(music[1]||'spotify')});continue}
    const volume=/^(?:volume|suara)\s+(?:ke\s+)?(\d{1,3})\s*%?$/.exec(q)
    if(volume){steps.push({type:'volume',value:Math.min(100,Number(volume[1]))});continue}
    if(/^[\p{L}\p{N}][\p{L}\p{N} .+#-]{1,40}$/u.test(q))steps.push({type:'open',name:plain(q)});else unknown.push(plain(part))
  }
  return {steps:steps.slice(0,10),unknown}
}
// “Apakah besok hujan”, “perlu bawa payung nanti malam”, “cuaca minggu ini di Bogor”. Questions about why weather
// happens, or about a year or a place in a story, are left to the model.
function weatherIntent(text,now){
  const q=request(text)
  // “Jogja besok dingin ga”: a place, a day and how the weather feels, with no weather word.
  const felt=/^([\p{L}]{4,20}) (besok|lusa|hari ini|nanti(?: malam| sore| pagi| siang)?|malam ini|sore ini) (?:bakal )?(?:panas|dingin|hujan|cerah|mendung)(?: (?:ga|gak|nggak|tidak|enggak|apa (?:ga|gak|nggak|tidak)))?$/u.exec(q)
  // “Bogor hujan ga malam ini”: the day last.
  const later=/^([\p{L}]{4,20}) (?:bakal |akan )?(?:hujan|cerah|mendung) (?:ga|gak|nggak|tidak|enggak)(?: ya)? (besok|lusa|hari ini|nanti(?: malam| sore| pagi| siang)?|malam ini|sore ini)$/u.exec(q)
  if(later&&!/^(?:aku|saya|kamu|dia|kita|kami|rumah|kamar|kantor|hati|kelas|bakal|akan|besok|nanti|apakah|kira)$/.test(later[1]))return {op:'weather',day:{besok:1,lusa:2}[later[2]]||0,span:1,city:later[1]}
  if(felt&&!/^(?:aku|saya|gue|kamu|dia|kita|kami|badan|tubuh|kepala|rumah|kamar|kantor|laptop|hp|airnya?|teh|kopi|sup|makanan)$/.test(felt[1]))return {op:'weather',day:{besok:1,lusa:2}[felt[2]]||0,span:1,city:felt[1]}
  // “Besok di Surabaya panas ga”, “besok Bandung cerah ga”: the day first.
  const there=/^(?:apa(?:kah)? )?(besok|lusa|hari ini|nanti(?: malam| sore| pagi| siang)?|malam ini|sore ini)(?: di)? ([\p{L}]{4,20}) (?:bakal |akan )?(?:panas|dingin|hujan|cerah|mendung)(?: banget)?(?: (?:ga|gak|nggak|tidak|enggak|apa (?:ga|gak|nggak|tidak)))$/u.exec(q)||
    /^(?:apa(?:kah)? )?(besok|lusa|hari ini|nanti(?: malam| sore| pagi| siang)?|malam ini|sore ini) (?:bakal |akan )?(?:panas|dingin|hujan|cerah|mendung)(?: banget)?(?: (?:ga|gak|nggak|tidak|enggak))? di ([\p{L}]{4,20})$/u.exec(q)
  if(there&&!/^(?:aku|saya|kamu|dia|kita|kami|badan|tubuh|kepala|rumah|kamar|kantor|laptop|airnya?|makanan|bakal|akan|kelas|sekolah|hati|dalam|luar)$/.test(there[2]))return {op:'weather',day:{besok:1,lusa:2}[there[1]]||0,span:1,city:there[2]}
  if(!/\b(?:cuaca(?:nya)?|hujan|gerimis|payung|jas hujan|suhu(?:nya)?|temperatur(?:nya)?|prakiraan|perkiraan|ramalan cuaca|mendung)\b/.test(q)||/\b(?:kenapa|mengapa|apa itu|penyebab|artinya|proses|terjadi|aplikasi|kode|api|tahun|asam|sejarah|global|cpu|gpu|prosesor|laptop|badan|tubuh|oven|kulkas|ac|mesin|lagu|puisi|cerita|film|harga|saham|salju|celcius ke|fahrenheit)\b/.test(q))return null
  let day=0,span=1,rest=q
  const take=pattern=>{const m=new RegExp('(?:^|\\s)(?:'+pattern+')(?=\\s|$)').exec(rest);if(m)rest=(rest.slice(0,m.index)+' '+rest.slice(m.index+m[0].length)).trim();return m}
  if(take('(?:selama |untuk )?(?:seminggu(?: ini| ke depan)?|minggu ini|pekan ini|7 hari(?: ke depan)?|tujuh hari(?: ke depan)?|beberapa hari(?: ke depan)?)'))span=7
  else if(take('(?:di )?akhir (?:pekan|minggu)(?: ini)?')){day=(6-now.getDay()+7)%7;span=day===6?1:2}
  else if(take('besok(?: (?:pagi|siang|sore|malam))?'))day=1
  else if(take('lusa'))day=2
  else{const m=take('(?:hari )?('+days.join('|')+')(?: (?:ini|besok|nanti))?(?: (?:pagi|siang|sore|malam))?');if(m&&!/ (?:depan|lalu)/.test(rest))day=(days.indexOf(m[1])-now.getDay()+7)%7}
  if(/\b(?:kemarin|depan|lalu|bulan|tanggal|\d{3,})\b/.test(rest))return null
  const place=/\b(?:di|kota|daerah|untuk)\s+(?!(?:luar|sini|sana|rumah|malam|pagi|siang|sore|hari|saya|aku)\b)([\p{L}][\p{L}'-]*(?:\s[\p{L}'-]+){0,2}?)(?=\s+(?:hari ini|sekarang|saat ini|nanti|malam ini|pagi ini|siang ini|sore ini|gimana|bagaimana|apa|akan|hujan|ga|nggak|gak|tidak)\b|$)/u.exec(rest)
  const bare=/^(?:(?:cek|lihat|info|bagaimana|gimana|laporkan|apa kondisi)\s+)?cuaca\s+([\p{L}]{4,20}(?:\s[\p{L}]{4,20})?)(?:\s+(?:sekarang|hari ini|saat ini|nanti(?: malam| sore| pagi| siang)?|malam ini|sore ini))?$/u.exec(rest)
  const loose=/^(?:hari|ini|saat|sekarang|terkini|seperti|bagus|buruk|cerah|panas|dingin|hujan|yang|akan|ringan|gimana|bagaimana|disini)\b/
  const city=place?.[1]||bare&&!loose.test(bare[1])&&bare[1]||''
  const left=(city?rest.replace(city,' '):rest).replace(/\b(?:cuaca(?:nya)?|hujan|gerimis|payung|jas|suhu(?:nya)?|temperatur(?:nya)?|prakiraan|perkiraan|ramalan|mendung|cek|lihat|info|apa|apakah|dulu|aja|saja|coba|tolong|dong|kamu|akan|akankah|bakal|adakah|ada|kah|haruskah|harus|perlu|perlukah|butuh|membutuhkan|saya|aku|kita|bawa|membawa|pakai|memakai|bagaimana|gimana|berapa|sebutkan|laporkan|kondisi|persentase|kemungkinan|peluang|hari|ini|malam|pagi|siang|sore|sekarang|saat|terkini|nanti|di|kota|daerah|untuk|luar|sini|disini|sana|panas|dingin|cerah|bagus|buruk|lebih|tetap|sama|atau|tidak|ga|gak|nggak|benar|turun|deras|kira|jawa|barat|timur|tengah|utara|selatan|yang|dan|keluar|itu)\b/g,' ').trim()
  return left?null:{op:'weather',day,span,city}
}
function routineIntent(text,{now=new Date()}={}){
  if(typeof text!=='string'||text.length>300||/[\r\n]/.test(text))return null
  const q=clean(text).replace(/\?+$/,'').trim()
  let m
  if(/^(?:(?:kasih|kasi|beri|buat(?:kan|in)?|tampilkan|lihat|bacakan|minta)\s+)?(?:ringkasan|rangkuman|briefing)\s+(?:pagi|hari ini|harian|hariku)(?:\s+(?:ini|ku|untukku))?$/.test(q))return {op:'brief'}
  if(/^(?:matikan|matiin|nonaktifkan|stop|hentikan|hapus)\s+(?:ringkasan|rangkuman|briefing)\s+(?:pagi|harian)$/.test(q))return {op:'brief-off'}
  if((m=/^(?:(?:aktifkan|nyalakan|nyalain|jadwalkan|pasang|kirim|kasih|atur|set)\s+)?(?:ringkasan|rangkuman|briefing)\s+(?:pagi|harian)\s+(?:(?:setiap|tiap)\s+(?:hari|pagi)\s+)?(?:jam|pukul)\s+.+$/.exec(q))){
    const time=parseTime(q.replace(/\b(?:setiap|tiap)\s+(?:hari|pagi)\b/,'').replace(/\bharian\b/,''),{now,alarm:true})
    if(time?.at){const d=new Date(time.at);return {op:'brief-at',hour:d.getHours(),minute:d.getMinutes()}}
  }
  if((m=/^(?:kota(?:ku| saya| aku)?|aku (?:tinggal )?di kota|lokasi cuaca)\s*(?:adalah|itu|:|di)?\s+([\p{L}][\p{L} .'-]{2,40})$/u.exec(q))&&!/\b(?:apa|mana|besar|terbesar|terindah|bagus|di|yang|ini|itu)\b/.test(m[1]))return {op:'city',name:m[1].trim()}
  if((m=/^(?:(?:cek|lihat|info|gimana|bagaimana|berapa)\s+)?(?:cuaca|prakiraan cuaca)(?:nya)?(?:\s+(hari ini|sekarang|besok|lusa))?(?:\s+(?:di|kota)\s+([\p{L}][\p{L} .'-]{2,40}?))?(?:\s+(hari ini|sekarang|besok|lusa))?(?:\s+(?:gimana|bagaimana|apa))?$/u.exec(q)))return {op:'weather',day:{besok:1,lusa:2}[m[1]||m[3]]||0,city:m[2]?.trim()||''}
  const sky=weatherIntent(text,now)
  if(sky)return sky
  if(/^(?:daftar|lihat|cek|tampilkan)\s+(?:(?:semua|daftar)\s+)?(?:mode(?:ku|nya)?|rutinitas(?:ku)?)$|^(?:rutinitas(?:ku)?|mode apa (?:aja|saja)(?: yang ada)?)$/.test(q))return {op:'list'}
  if((m=new RegExp('^(?:hapus|buang)\\s+mode\\s+'+word+'$').exec(q))&&!taken.test(m[1]))return {op:'forget',mode:m[1]}
  if((m=new RegExp('^(?:selesai|udahan|akhiri|matikan|matiin|stop|keluar(?:\\s+dari)?)\\s+(?:mode\\s+)?'+word+'$').exec(q))&&(/\bmode\b/.test(q)||/^selesai kerja$/.test(q))&&!taken.test(m[1]))return {op:'end',mode:m[1]}
  if((m=new RegExp('^(?:(?:atur|buat(?:kan|in)?|bikin(?:in)?|ubah|set|simpan|ganti)\\s+)?mode\\s+'+word+'\\s*(?::|=|(?:itu|isinya|yaitu)\\s+|(?=buka\\s))\\s*(.+)$').exec(q))&&!taken.test(m[1]))return {op:'set',mode:m[1],...parseSteps(m[2])}
  if((m=new RegExp('^(?:(?:mulai|nyalakan|nyalain|aktifkan|aktifin|jalankan|jalanin|masuk|pakai)\\s+)?mode\\s+'+word+'$').exec(q))&&!taken.test(m[1]))return {op:'start',mode:m[1]}
  return null
}
const describe=s=>s.type==='quiet'?'Jangan Ganggu aktif':s.type==='music'?'putar musik di '+s.name:s.type==='volume'?'volume '+s.value+'%':'buka '+s.name
const validStep=s=>s&&(s.type==='quiet'||s.type==='volume'&&Number.isInteger(s.value)&&s.value>=0&&s.value<=100||['open','music'].includes(s.type)&&typeof s.name==='string'&&s.name.length<=60)
const example='Contoh: **atur mode kerja: buka vscode, chrome, spotify, jangan ganggu**.'
const LATE=4*3600000
// quick runs one Windows action, quiet reads or changes Do Not Disturb, parts returns what the summary needs.
function createRoutines({read,write,quick,quiet,weather,agenda=async()=>null,mail=async()=>null,reminders=async()=>[],name=async()=>'',notify=()=>{},now=Date.now,report=()=>{},pause=ms=>new Promise(r=>setTimeout(r,ms))}){
  let store,timer,stopped=false,queue=Promise.resolve()
  const load=async()=>{
    if(store)return store
    const value=await read().catch(()=>null)||{}
    const modes={}
    for(const [key,steps] of Object.entries(value.modes||{}).slice(0,20))if(/^[a-z-]{2,19}$/.test(key)&&Array.isArray(steps))modes[key]=steps.filter(validStep).slice(0,10)
    const b=value.brief
    return store??={modes,city:value.city&&Number.isFinite(value.city.lat)&&Number.isFinite(value.city.lon)?value.city:null,before:value.before||null,
      brief:b&&Number.isInteger(b.hour)&&Number.isInteger(b.minute)&&Number.isFinite(b.next)?b:null}
  }
  const save=change=>{
    const result=queue.then(async()=>{const next={...await load(),...change};await write(next);store=next;arm()})
    queue=result.catch(()=>{})
    return result
  }
  function arm(){
    clearTimeout(timer)
    if(stopped||!store?.brief)return
    timer=setTimeout(()=>void tick(),Math.max(0,Math.min(20000,store.brief.next-now())))
    timer.unref?.()
  }
  const nextBrief=(hour,minute)=>nextTime({type:'daily',hour,minute},now())
  async function tick(){
    try{
      const {brief}=await load()
      if(stopped||!brief||brief.next>now())return arm()
      const late=now()-brief.next
      await save({brief:{...brief,next:nextBrief(brief.hour,brief.minute)}})
      // A summary for seven in the morning is useless in the evening.
      if(late<LATE)notify({id:randomUUID(),text:await summary()})
    }catch(error){report(error);if(!stopped){clearTimeout(timer);timer=setTimeout(()=>void tick(),60000);timer.unref?.()}}
  }
  // Each part may fail on its own, for example without internet. The rest of the summary still shows.
  async function summary(signal){
    const {city}=await load(),hour=new Date(now()).getHours(),who=plain(await name().catch(()=>''),30)
    const safe=promise=>promise.catch(error=>{signal?.throwIfAborted();return 'Belum bisa dibaca. '+error.message})
    const [sky,plan,post,notes]=await Promise.all([city?safe(weather.forecast(city,{signal})):'Belum tahu kotamu. Bilang **kotaku Bandung** supaya cuacanya muncul.',safe(agenda(signal)),safe(mail(signal)),reminders().catch(()=>[])])
    const today=notes.filter(r=>new Date(r.at).toDateString()===new Date(now()).toDateString())
    return ['**Selamat '+(hour<11?'pagi':hour<15?'siang':hour<19?'sore':'malam')+(who?', '+who:'')+'.** '+new Date(now()).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'})+'.',
      '**Cuaca'+(city?' '+city.name:'')+'**\n\n'+sky,plan&&(plan.startsWith('**')?plan:'**Jadwal hari ini**\n\n'+plan),
      '**Pengingat hari ini**\n\n'+(today.length?today.map(r=>'- '+clockText(r.at)+' · '+plain(r.title,120)).join('\n'):'Tidak ada pengingat.'),post&&(post.startsWith('**')?post:'**Email**\n\n'+post)].filter(Boolean).join('\n\n')
  }
  async function start(mode){
    const steps=(await load()).modes[mode]
    if(!steps?.length)return 'Mode **'+mode+'** belum diatur. Tulis isinya sekali saja. '+(mode==='kerja'?example:example.replace('mode kerja','mode '+mode))
    const done=[],failed=[]
    for(const s of steps)try{
      if(s.type==='quiet'){
        const old=await quiet('get')
        if(!old.on){await quiet('on');await save({before:{mode,on:false}})}
        done.push('Jangan Ganggu aktif')
      }else if(s.type==='volume')done.push((await quick({op:'volume',mode:'set',value:s.value})).replace(/\.$/,''))
      else{
        const reply=await quick({op:'open',name:s.name})
        if(!reply)throw Error(s.name+' tidak ditemukan')
        if(s.type==='music'){await pause(5000);await quick({op:'media',key:'play'});done.push(reply.replace(/\.$/,'')+' dan memutar musik')}else done.push(reply.replace(/\.$/,''))
      }
    }catch(error){failed.push(describe(s)+': '+String(error.message||'gagal').replace(/\.$/,''))}
    return '**Mode '+mode+' '+(done.length?'aktif':'belum jalan')+'**\n\n'+[...done.map(x=>'- '+x),...failed.map(x=>'- Gagal '+x)].join('\n')+(steps.some(s=>s.type==='quiet')&&done.length?'\n\nBilang **selesai mode '+mode+'** untuk mengembalikan notifikasi.':'')
  }
  async function end(mode){
    const {before}=await load()
    if(!before)return 'Tidak ada yang perlu dikembalikan. Aplikasi yang terbuka tetap kubiarkan.'
    await quiet('off');await save({before:null})
    return 'Mode '+mode+' selesai. Notifikasi kembali seperti semula, dan aplikasi yang terbuka tetap kubiarkan.'
  }
  async function run(intent,{signal}={}){
    const {modes,brief,city}=await load()
    if(intent.op==='brief')return summary(signal)
    if(intent.op==='brief-off'){await save({brief:null});return brief?'Ringkasan pagi dimatikan.':'Ringkasan pagi memang belum aktif.'}
    if(intent.op==='brief-at'){
      await save({brief:{hour:intent.hour,minute:intent.minute,next:nextBrief(intent.hour,intent.minute)}})
      return 'Ringkasan pagi aktif tiap hari jam '+clockText(store.brief.next)+', selama Cik Hermes menyala.'+(city?'':' Bilang **kotaku Bandung** (ganti dengan kotamu) supaya cuacanya ikut.')
    }
    if(intent.op==='city'){
      const found=await weather.findCity(intent.name,{signal})
      if(!found)return 'Kota “'+plain(intent.name)+'” tidak ditemukan. Coba nama kota yang lebih besar di dekatnya.'
      await save({city:found})
      return 'Oke, kotamu **'+found.name+'**'+(found.region&&found.region!==found.name?', '+found.region:'')+'. '+await weather.forecast(found,{signal}).catch(()=>'')
    }
    if(intent.op==='weather'){
      const place=intent.city?await weather.findCity(intent.city,{signal}):city
      if(!place)return intent.city?'Kota “'+plain(intent.city)+'” tidak ditemukan.':'Kamu di kota mana? Bilang **kotaku Bandung**, nanti kuingat.'
      return '**Cuaca '+place.name+'**\n\n'+await weather.forecast(place,{day:intent.day,span:intent.span,signal})
    }
    if(intent.op==='list'){
      const rows=Object.entries(modes).filter(([,steps])=>steps.length)
      return (rows.length?'**Mode kamu**\n\n'+rows.map(([key,steps])=>'- **'+cap(key)+'**: '+steps.map(describe).join(', ')).join('\n'):'Belum ada mode. '+example)+'\n\nRingkasan pagi '+(brief?'aktif jam '+clockText(brief.next)+'.':'belum aktif. Bilang **ringkasan pagi jam 7** untuk menyalakannya.')
    }
    if(intent.op==='forget'){
      if(!modes[intent.mode])return 'Mode '+intent.mode+' memang belum ada.'
      const next={...modes};delete next[intent.mode];await save({modes:next})
      return 'Mode '+intent.mode+' dihapus.'
    }
    if(intent.op==='set'){
      if(!intent.steps.length)return 'Isi modenya belum terbaca. '+example
      await save({modes:{...modes,[intent.mode]:intent.steps}})
      return 'Mode **'+intent.mode+'** tersimpan: '+intent.steps.map(describe).join(', ')+'.'+(intent.unknown.length?' Bagian ini belum kumengerti: '+intent.unknown.join(', ')+'.':'')+' Bilang **mode '+intent.mode+'** untuk menjalankannya.'
    }
    return intent.op==='start'?start(intent.mode):end(intent.mode)
  }
  return {run,summary,tick,begin:()=>load().then(()=>tick()).catch(report),stop(){stopped=true;clearTimeout(timer)}}
}
module.exports={routineIntent,parseSteps,createRoutines}
