// Dates and clocks in plain Indonesian: “jam berapa di tokyo”, “tanggal 17 agustus hari apa”, “rabu depan tanggal berapa”.
const months=['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember']
const days=['minggu','senin','selasa','rabu','kamis','jumat','sabtu']
const digits=['nol','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan']
const zones={wib:'Asia/Jakarta',wita:'Asia/Makassar',wit:'Asia/Jayapura',tokyo:'Asia/Tokyo',jepang:'Asia/Tokyo',osaka:'Asia/Tokyo',korea:'Asia/Seoul','korea selatan':'Asia/Seoul',seoul:'Asia/Seoul',cina:'Asia/Shanghai',china:'Asia/Shanghai',beijing:'Asia/Shanghai',shanghai:'Asia/Shanghai',
  hongkong:'Asia/Hong_Kong','hong kong':'Asia/Hong_Kong',taiwan:'Asia/Taipei',singapura:'Asia/Singapore',singapore:'Asia/Singapore',malaysia:'Asia/Kuala_Lumpur','kuala lumpur':'Asia/Kuala_Lumpur',thailand:'Asia/Bangkok',bangkok:'Asia/Bangkok',vietnam:'Asia/Ho_Chi_Minh',filipina:'Asia/Manila',manila:'Asia/Manila',
  india:'Asia/Kolkata',mumbai:'Asia/Kolkata',dubai:'Asia/Dubai',arab:'Asia/Riyadh','arab saudi':'Asia/Riyadh',mekkah:'Asia/Riyadh',makkah:'Asia/Riyadh',madinah:'Asia/Riyadh',turki:'Europe/Istanbul',istanbul:'Europe/Istanbul',mesir:'Africa/Cairo',kairo:'Africa/Cairo',
  london:'Europe/London',inggris:'Europe/London',paris:'Europe/Paris',prancis:'Europe/Paris',jerman:'Europe/Berlin',berlin:'Europe/Berlin',belanda:'Europe/Amsterdam',amsterdam:'Europe/Amsterdam',italia:'Europe/Rome',roma:'Europe/Rome',spanyol:'Europe/Madrid',madrid:'Europe/Madrid',moskow:'Europe/Moscow',
  'new york':'America/New_York','los angeles':'America/Los_Angeles','san francisco':'America/Los_Angeles',sydney:'Australia/Sydney',melbourne:'Australia/Melbourne',perth:'Australia/Perth'}
const local={'Asia/Jakarta':'jakarta|bandung|surabaya|semarang|yogyakarta|jogja|solo|malang|bogor|depok|bekasi|tangerang|medan|palembang|padang|pekanbaru|lampung|pontianak|aceh|batam|cirebon|sumedang|garut|tasikmalaya','Asia/Makassar':'bali|denpasar|makassar|manado|balikpapan|banjarmasin|samarinda|lombok|mataram|kupang|palu|kendari|gorontalo','Asia/Jayapura':'jayapura|ambon|papua|sorong|manokwari|ternate|merauke'}
for(const [zone,names] of Object.entries(local))for(const name of names.split('|'))zones[name]=zone
const unit='(?:nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)'
// “dua puluh tiga” → 23. Only the small numbers that dates and clocks use.
function spoken(text){
  return String(text).replace(new RegExp('\\b('+unit+') puluh(?: ('+unit+'))?\\b','g'),(_,a,b)=>String(digits.indexOf(a)*10+(b?digits.indexOf(b):0)))
    .replace(new RegExp('\\b('+unit+') belas\\b','g'),(_,a)=>String(digits.indexOf(a)+10)).replace(/\bsepuluh\b/g,'10').replace(/\bsebelas\b/g,'11').replace(new RegExp('\\b'+unit+'\\b','g'),a=>String(digits.indexOf(a)))
}
const now='(?:\\s*(?:sekarang|saat ini|kini|terkini|ini|sih|ya))*'
function clockIntent(q){
  let m
  const city='(?:kota |negara )?([a-z]+(?: [a-z]+){0,2}?)'
  for(const pattern of ['(?:(?:cek |sekarang |di sana )?(?:jam|pukul) berapa(?: sekarang)?|waktu(?: setempat| terkini| saat ini| sekarang)?|bagaimana waktu) (?:di|untuk) '+city+now,'(?:sekarang )?di '+city+'(?: sekarang| saat ini)? (?:jam|pukul) berapa'+now])
    if((m=new RegExp('^'+pattern+'$').exec(q))){const name=m[1].replace(/ (?:sekarang|saat ini|barat|timur|utara|selatan|pusat)$/,'');if(Object.hasOwn(zones,m[1])||Object.hasOwn(zones,name))return {op:'zone',zone:zones[m[1]]||zones[name],name:m[1]}}
  if(/^(?:(?:(?:sekarang|saat ini) )?(?:jam|pukul) berapa|(?:cek |tampilkan )?(?:jam|waktu)(?: saat ini| sekarang)?|waktu terkini)(?: sekarang| saat ini| ini| di sini)*$/.test(q)&&!/^(?:jam|waktu)$/.test(q))return {op:'time'}
  if(/^(?:(?:hari ini|sekarang|saat ini) )?(?:hari apa|tanggal berapa|bulan apa|tahun berapa|bulan dan tahun berapa|hari dan tanggal berapa)(?: sekarang| ini| hari ini| saat ini)*$|^(?:cek |tampilkan )?tanggal(?: berapa)? (?:sekarang|hari ini)$|^tampilkan tanggal$/.test(q))return {op:'date'}
  const s=spoken(q)
  const year='(?: (?:tahun )?(\\d{4}|ini|depan))?'
  if((m=new RegExp('^(?:(?:jatuh )?(?:pada )?hari apa )?(?:tanggal )?(\\d{1,2})(?: ('+months.join('|')+')'+year+'| bulan ini)?(?: (?:itu|ini))?(?: (?:jatuh )?(?:di |pada )?hari apa)?$').exec(s))&&/hari apa/.test(s)&&/tanggal|[a-z]{3,} hari apa/.test(s))return {op:'day',day:Number(m[1]),month:m[2]?months.indexOf(m[2]):null,year:m[3]||''}
  if((m=new RegExp('^(?:hari )?('+days.join('|')+') (depan|ini)(?: itu)? tanggal berapa$').exec(s)))return {op:'which',weekday:days.indexOf(m[1]),next:m[2]==='depan'}
  if((m=new RegExp('^(?:kalau )?(besok|lusa|kemarin)(?: itu)? (?:hari apa|tanggal berapa|hari dan tanggal berapa)$').exec(s)))return {op:'shift',days:{besok:1,lusa:2,kemarin:-1}[m[1]],name:m[1]}
  return null
}
const full=date=>date.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
function answerClock(intent,at=new Date()){
  if(intent.op==='zone'){
    const name=intent.name.length<4?intent.name.toUpperCase():intent.name.replace(/\b[a-z]/g,c=>c.toUpperCase())
    return 'Di '+name+' sekarang jam **'+at.toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit',timeZone:intent.zone})+'**, '+at.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',timeZone:intent.zone})+'.'
  }
  if(intent.op==='shift')return intent.name[0].toUpperCase()+intent.name.slice(1)+' **'+full(new Date(at.getFullYear(),at.getMonth(),at.getDate()+intent.days))+'**.'
  if(intent.op==='which'){
    const gap=(intent.weekday-at.getDay()+7)%7
    // “Rabu depan” is the Wednesday of next week, counted from Monday as calendars here do.
    const add=intent.next?7-(at.getDay()+6)%7+(intent.weekday+6)%7:gap
    return 'Itu **'+full(new Date(at.getFullYear(),at.getMonth(),at.getDate()+add))+'**.'
  }
  const year=/^\d{4}$/.test(intent.year)?Number(intent.year):at.getFullYear()+(intent.year==='depan'?1:0),month=intent.month??at.getMonth(),date=new Date(year,month,intent.day)
  if(date.getMonth()!==month||!intent.day)return 'Tanggal itu tidak ada.'
  return intent.day+' '+months[month][0].toUpperCase()+months[month].slice(1)+' '+year+' jatuh pada hari **'+date.toLocaleDateString('id-ID',{weekday:'long'})+'**.'
}
module.exports={clockIntent,answerClock,spoken,days}
