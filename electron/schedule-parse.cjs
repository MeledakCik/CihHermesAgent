// Schedules for scheduled tasks (“tugas terjadwal”), read on this laptop without a model.
// The schedule forms follow the cron of NousResearch Hermes Agent (MIT License, © 2025 Nous Research):
// an interval, a one-shot after a duration, a day and time in words, a 5-field cron expression, or an exact
// date. The code here is written for Cik Hermes and reuses its own Indonesian time reader.
const {parseTime,nextTime,clockText,whenText,lengthText,repeatText}=require('./reminder-time.cjs')

const MIN_EVERY=5*60000
const dayNames=['minggu','senin','selasa','rabu','kamis','jumat','sabtu']
const cap=text=>text&&text[0].toUpperCase()+text.slice(1)
const two=n=>String(n).padStart(2,'0')

// ---- 5-field cron: minute hour day-of-month month day-of-week ----
const fieldNames=[
  {min:0,max:59},{min:0,max:23},{min:1,max:31},
  {min:1,max:12,names:['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']},
  {min:0,max:7,names:['sun','mon','tue','wed','thu','fri','sat']},
]
function parseField(text,{min,max,names}){
  const values=new Set()
  for(const part of text.toLowerCase().split(',')){
    const m=/^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d{1,2}))?$/.exec(part)
    if(!m)return null
    const value=v=>{
      if(/^\d+$/.test(v))return Number(v)
      const i=names?.indexOf(v.slice(0,3))
      return i>=0&&v.length===3?i+min:NaN
    }
    let from=min,to=max
    if(m[1]!=='*'){
      const [a,b]=m[1].split('-')
      from=value(a);to=b===undefined?(m[2]?max:from):value(b)
    }
    const step=m[2]?Number(m[2]):1
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<min||to>max||from>to||step<1)return null
    for(let v=from;v<=to;v+=step)values.add(v)
  }
  return values
}
function parseCron(expr){
  const parts=String(expr).trim().split(/\s+/)
  if(parts.length!==5)return null
  const sets=parts.map((part,i)=>parseField(part,fieldNames[i]))
  if(sets.some(set=>!set))return null
  if(sets[4].has(7)){sets[4].delete(7);sets[4].add(0)}
  return {minute:sets[0],hour:sets[1],dom:sets[2],month:sets[3],dow:sets[4],domAny:parts[2]==='*',dowAny:parts[4]==='*'}
}
// The first minute after `after` that fits. Day-of-month and day-of-week join with OR when both are set, as in cron.
function nextCron(expr,after){
  const c=typeof expr==='string'?parseCron(expr):expr
  if(!c)return NaN
  const d=new Date(after)
  d.setSeconds(0,0);d.setMinutes(d.getMinutes()+1)
  const limit=after+400*86400000
  while(d.getTime()<=limit){
    const dayOk=c.domAny&&c.dowAny?true:c.domAny?c.dow.has(d.getDay()):c.dowAny?c.dom.has(d.getDate()):c.dom.has(d.getDate())||c.dow.has(d.getDay())
    if(!c.month.has(d.getMonth()+1)||!dayOk){d.setDate(d.getDate()+1);d.setHours(0,0,0,0);continue}
    if(!c.hour.has(d.getHours())){d.setHours(d.getHours()+1,0,0,0);continue}
    if(!c.minute.has(d.getMinutes())){d.setMinutes(d.getMinutes()+1,0,0);continue}
    return d.getTime()
  }
  return NaN
}
function cronText(expr){
  const c=parseCron(expr)
  if(!c)return 'cron '+expr
  const [mi,h,dom,mo,dow]=expr.trim().split(/\s+/)
  if(/^\d+$/.test(mi)&&/^\d+$/.test(h)&&mo==='*'){
    const time=' jam '+two(+h)+'.'+two(+mi)
    if(dom==='*'&&dow==='*')return 'tiap hari'+time
    if(dom==='*'&&[...c.dow].sort().join()==='1,2,3,4,5')return 'Senin sampai Jumat'+time
    if(dom==='*')return 'tiap '+[...c.dow].sort().map(d=>cap(dayNames[d])).join(', ')+time
    if(dow==='*'&&/^\d+$/.test(dom))return 'tiap tanggal '+dom+time
  }
  return 'cron '+expr.trim()
}

// ---- schedules ----
// {kind:'once',at} · {kind:'rule',rule} (the reminder rules: every, daily, days, monthly) · {kind:'cron',expr}
function nextRun(schedule,after){
  if(schedule?.kind==='once')return schedule.at>after?schedule.at:NaN
  if(schedule?.kind==='rule'){
    if(schedule.rule.type==='every'){
      // An interval keeps its rhythm from its first run.
      const start=schedule.start??after
      return after<start?start:start+(Math.floor((after-start)/schedule.rule.ms)+1)*schedule.rule.ms
    }
    return nextTime(schedule.rule,after)
  }
  if(schedule?.kind==='cron')return nextCron(schedule.expr,after)
  return NaN
}
// Roughly how far apart two runs are, for the catch-up window.
function period(schedule,from=Date.now()){
  if(schedule?.kind!=='rule'&&schedule?.kind!=='cron')return 0
  if(schedule.kind==='rule'&&schedule.rule.type==='every')return schedule.rule.ms
  const a=nextRun(schedule,from),b=nextRun(schedule,a)
  return Number.isFinite(b)?b-a:0
}
function describe(schedule,now=Date.now()){
  if(schedule?.kind==='once')return 'sekali, '+whenText(schedule.at,now)
  if(schedule?.kind==='rule')return repeatText(schedule.rule)
  if(schedule?.kind==='cron')return cronText(schedule.expr)
  return ''
}
function validSchedule(s){
  if(s?.kind==='once')return Number.isFinite(s.at)
  if(s?.kind==='cron')return typeof s.expr==='string'&&s.expr.length<=60&&!!parseCron(s.expr)
  if(s?.kind!=='rule'||!s.rule)return false
  const r=s.rule
  if(r.type==='every')return Number.isSafeInteger(r.ms)&&r.ms>=MIN_EVERY&&(s.start===undefined||Number.isFinite(s.start))
  return ['daily','days','monthly'].includes(r.type)&&Number.isInteger(r.hour)&&r.hour>=0&&r.hour<24&&Number.isInteger(r.minute)&&r.minute>=0&&r.minute<60&&
    (r.type!=='days'||Array.isArray(r.days)&&r.days.length>0&&r.days.every(d=>Number.isInteger(d)&&d>=0&&d<7))&&(r.type!=='monthly'||Number.isInteger(r.day)&&r.day>0&&r.day<32)
}

// Text that reads back as the same schedule, for editing.
function scheduleInput(schedule){
  const time=r=>two(r.hour)+'.'+two(r.minute)
  if(schedule?.kind==='cron')return 'cron '+schedule.expr
  if(schedule?.kind==='once'){const d=new Date(schedule.at);return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate())+' '+two(d.getHours())+':'+two(d.getMinutes())}
  const r=schedule?.rule
  if(!r)return ''
  if(r.type==='every')return r.ms%3600000===0?'tiap '+r.ms/3600000+' jam':'tiap '+Math.round(r.ms/60000)+' menit'
  if(r.type==='daily')return 'tiap hari jam '+time(r)
  if(r.type==='monthly')return 'tiap tanggal '+r.day+' jam '+time(r)
  if(r.days.join()==='1,2,3,4,5')return 'hari kerja jam '+time(r)
  if(r.days.length===1)return 'tiap '+dayNames[r.days[0]]+' jam '+time(r)
  return 'cron '+r.minute+' '+r.hour+' * * '+r.days.join(',')
}

// English and short forms become the Indonesian the time reader knows.
function normalize(text){
  let t=' '+String(text).replace(/\s+/g,' ').trim()+' '
  const unit={m:'menit',min:'menit',mins:'menit',minute:'menit',minutes:'menit',h:'jam',hr:'jam',hrs:'jam',hour:'jam',hours:'jam',d:'hari',day:'hari',days:'hari'}
  t=t.replace(/(?<=\s)(\d{1,3})\s?(mins?|minutes?|m|hrs?|hours?|h|days?|d)(?=\s)/gi,(_,n,u)=>n+' '+unit[u.toLowerCase()])
  t=t.replace(/(?<=\s)in\s+(\d{1,3} (?:menit|jam|hari))(?=\s)/gi,'$1 lagi')
  t=t.replace(/(?<=\s)(?:every|each)\s+(?=\d)/gi,'setiap ')
  t=t.replace(/(?<=\s)(?:every|each)\s+(minute|hour)(?=\s)/gi,(_,u)=>'setiap 1 '+unit[u.toLowerCase()])
  t=t.replace(/(?<=\s)hourly(?=\s)/gi,'setiap 1 jam')
  t=t.replace(/(?<=\s)(?:every\s+day|daily)(?:\s+at)?(?=\s)/gi,'setiap hari')
  t=t.replace(/(?<=\s)(?:every\s+)?weekdays?(?:\s+at)?(?=\s)/gi,'setiap hari kerja')
  const en={monday:'senin',tuesday:'selasa',wednesday:'rabu',thursday:'kamis',friday:'jumat',saturday:'sabtu',sunday:'minggu'}
  t=t.replace(/(?<=\s)(?:every\s+)(monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+at)?(?=\s)/gi,(_,d)=>'setiap '+en[d.toLowerCase()])
  t=t.replace(/(?<=\s)(\d{1,2})(?::(\d\d))?\s?(am|pm)(?=\s)/gi,(_,h,m,p)=>'jam '+h+(m?'.'+m:'')+(p.toLowerCase()==='am'?' pagi':(+h===12?' siang':+h<6?' sore':' malam')))
  t=t.replace(/(?<=\s)at\s+(?=jam\s)/gi,'')
  // “Tiap jam” alone means every hour, while “tiap jam 9” is a daily time.
  t=t.replace(/(?<=\s)(setiap|tiap)\s+jam(?=\s+(?![\d]|setengah|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas))/gi,'$1 1 jam')
  t=t.replace(/(?<=\s)(setiap|tiap)\s+menit(?=\s)/gi,'$1 5 menit')
  // “Hari kerja jam 8” is meant to repeat.
  if(!/\b(?:setiap|tiap)\s+hari\s+kerja\b/i.test(t))t=t.replace(/(?<=\s)(?:pada\s+)?hari\s+kerja(?=\s)/i,'setiap hari kerja')
  return t.trim()
}
const leftover=rest=>String(rest||'').replace(/¦/g,' ').replace(/\s+/g,' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g,'').trim()

// Returns {schedule, rest} where rest is what is left of the text, {problem} when a time was meant but cannot be
// used, or null when there is no schedule in the text.
function parseSchedule(text,{now=new Date()}={}){
  if(typeof text!=='string'||!text.trim()||text.length>600)return null
  // “Tiap senin rabu jumat”: days said one after the other.
  const raw=text.trim().replace(/\b((?:setiap|tiap)\s+(?:hari\s+)?)((?:senin|selasa|rabu|kamis|jumat|jum.at|sabtu|minggu)(?:\s+(?:senin|selasa|rabu|kamis|jumat|jum.at|sabtu|minggu))+)\b/gi,(_,head,days)=>head+days.trim().split(/\s+/).join(' dan '))
    // “Tiap jumat sore jam 4” is “tiap jumat jam 4 sore”.
    .replace(/^((?:.{0,40}\s)?(?:setiap|tiap)\s+[a-z' ]{3,40}?)\s+(pagi|siang|sore|malam)\s+((?:jam|pukul)\s+(?:setengah\s+)?\d{1,2}(?:[.:]\d{2})?)(?!\s*(?:pagi|siang|sore|malam))/i,'$1 $3 $2')
  // “cron 0 9 * * 1-5 rangkum …” or a bare expression at the start.
  let m=/^(?:cron[:\s]+)?((?:[\d*a-z,\/-]+\s+){4}[\d*a-z,\/-]+)(?=\s|$)(.*)$/i.exec(raw)
  if(m&&parseCron(m[1])&&/[\d*]/.test(m[1].split(/\s+/)[0])){
    const expr=m[1].trim().replace(/\s+/g,' ')
    if(!Number.isFinite(nextCron(expr,now.getTime())))return {problem:'Jadwal cron itu tidak pernah jalan.'}
    return {schedule:{kind:'cron',expr},rest:leftover(m[2])}
  }
  // An exact date and time: 2026-12-20T09:00 or 2026-12-20 09:00.
  m=/(?:^|\s)(?:pada\s+|at\s+)?(\d{4})-(\d\d)-(\d\d)[T ](\d\d)[:.](\d\d)(?=\s|$)/.exec(raw)
  if(m){
    const date=new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5])
    if(date.getDate()!==+m[3]||date.getHours()!==+m[4])return {problem:'Tanggal atau jam itu tidak ada.'}
    if(date.getTime()<=now.getTime())return {problem:'Waktu itu sudah lewat.'}
    if(date.getTime()-now.getTime()>366*86400000)return {problem:'Paling lama satu tahun ke depan.'}
    return {schedule:{kind:'once',at:date.getTime()},rest:leftover(raw.slice(0,m.index)+' '+raw.slice(m.index+m[0].length))}
  }
  const said=normalize(raw)
  const time=parseTime(said,{now})
  if(!time)return null
  if(time.problem)return {problem:time.problem}
  if(!time.at)return null
  if(time.repeat){
    if(time.repeat.type==='every'&&time.repeat.ms<MIN_EVERY)return {problem:'Paling sering tiap 5 menit, supaya kuota model tidak habis.'}
    const schedule=time.repeat.type==='every'?{kind:'rule',rule:time.repeat,start:now.getTime()+time.repeat.ms}:{kind:'rule',rule:time.repeat}
    return {schedule,rest:leftover(time.rest)}
  }
  // “Jam 7” without pagi or malam is a guess. The reply says which one was taken.
  return {schedule:{kind:'once',at:time.at},rest:leftover(time.rest),sure:time.sure!==false}
}

// ---- what a chat message asks for ----
const NOUN='(?:tugas\\s+(?:terjadwal|otomatis|rutin)|jadwal\\s+otomatis|cron(?:\\s*job)?|cronjob|scheduled\\s+tasks?|jobs?\\s+terjadwal)'
const NOUNS='(?:'+NOUN+'(?:\\s?(?:ku|nya))?|tugas\\s+terjadwal(?:\\s?(?:ku|nya))?)'
// Words that start a task a model can do. Without one of these, “tiap senin jam 9 rapat” is not a task.
const VERB='(?:rangkum(?:kan|in)?|ringkas(?:kan|in)?|cari(?:kan|in)?|cek|cekin|periksa|pantau(?:in)?|buat(?:kan|in)?|bikin(?:kan|in)?|tulis(?:kan|in)?|susun(?:kan)?|siapkan|analisis|analisa|bandingkan|terjemahkan|beri(?:kan)?|kasih|ajari|ajarkan|jelaskan|rekap(?:in)?|kabar(?:in|i)|review|tinjau|kumpulkan|laporkan|sebutkan|hitung|prediksi|evaluasi|rencanakan|summarize|search|check|find|write|make|draft|monitor|review|list|give|tell)'
const cleanPrompt=text=>leftover(text).replace(/^(?:untuk|buat|supaya|agar|tolong|coba|lalu|dan|perintah(?:nya)?|isi(?:nya)?|yaitu|:)\s+/i,'').replace(/^:\s*/,'').trim()
function scheduleIntent(text,{now=new Date()}={}){
  if(typeof text!=='string'||text.length>600||/[\r\n]/.test(text))return null
  const q=text.trim().replace(/[.!?]+$/,'').replace(/^(?:(?:hey|hai|halo|oke|ok|cik(?:\s?h[ae]rmes)?|tolong|coba|bisa|bantu|please|mohon)[,\s]+)+/i,'').trim()
  const lower=q.toLowerCase()
  let m
  if(new RegExp('^(?:(?:lihat|liat|daftar|cek|tampilkan|tunjukkan|list|show)\\s+)?(?:semua\\s+|daftar\\s+)?'+NOUNS+'(?:\\s+(?:aku|saya|yang\\s+aktif|apa\\s+saja|apa\\s+aja|yang\\s+ada))*$','i').test(lower)||/^(?:apa\s+saja|ada\s+apa\s+saja)\s+tugas\s+terjadwal(?:ku)?$/i.test(lower))return {op:'list'}
  if((m=new RegExp('^(hapus|buang|batalkan|batalin|jeda|pause|hentikan\\s+sementara|lanjutkan|aktifkan\\s+lagi|resume|jalankan|jalanin|run|riwayat|hasil(?:\\s+terakhir)?)\\s+'+NOUNS+'\\s+(?:nomor\\s+|no\\.?\\s*)?(\\d{1,2}|.{2,60}?)(\\s+sekarang)?$','i').exec(q))){
    const verb=m[1].toLowerCase()
    const op=/^(?:hapus|buang|batal)/.test(verb)?'remove':/^(?:jeda|pause|hentikan)/.test(verb)?'pause':/^(?:lanjutkan|aktifkan|resume)/.test(verb)?'resume':/^(?:jalan|run)/.test(verb)?'run':'runs'
    return {op,ref:m[2].trim()}
  }
  if((m=new RegExp('^(?:hapus|buang)\\s+semua\\s+'+NOUNS+'$','i').exec(q)))return {op:'remove',all:true}
  // Adding: an explicit word for it, or a repeating time followed by something to do.
  const explicit=new RegExp('^(?:(?:jadwalkan|jadwalin|schedule)(?:\\s+(?:tugas|perintah))?|(?:buat(?:kan|in)?|bikin(?:in)?|tambah(?:kan)?|pasang|atur|set)\\s+'+NOUN+')(?:\\s*[:,-]?\\s*)','i')
  let body
  if((m=explicit.exec(q)))body=q.slice(m[0].length)
  // “Bikin jadwal tiap senin jam 7: ringkas berita” names a task after the time. Without one it is a calendar entry.
  else if((m=/^(?:buat(?:kan|in)?|bikin(?:in)?|pasang|atur|set)\s+jadwal\s+(?=(?:setiap|tiap)\b)/i.exec(q))){
    const found=parseSchedule(q.slice(m[0].length),{now}),rest=found?.schedule?cleanPrompt(found.rest):''
    return found?.schedule&&found.schedule.kind!=='once'&&new RegExp('^'+VERB+'\\b','i').test(rest)?{op:'add',schedule:found.schedule,prompt:rest,...times(rest)}:null
  }
  else if(/^(?:setiap|tiap|every|each|hari\s+kerja|weekdays?|daily|hourly|cron\s)/i.test(q)||/^(?:[\d*\/,-]+\s+){4}[\d*\/,a-z-]+\s/i.test(q)){
    const found=parseSchedule(q,{now})
    if(!found?.schedule||found.schedule.kind==='once')return null
    const rest=cleanPrompt(found.rest)
    if(!new RegExp('^'+VERB+'\\b','i').test(rest))return null
    return {op:'add',schedule:found.schedule,prompt:rest,...times(rest)}
  }else return null
  if(!body.trim())return {op:'ask',text:'Mau dijadwalkan apa dan kapan? Contoh: **jadwalkan tiap senin jam 9: rangkum berita AI minggu ini**.'}
  const found=parseSchedule(body,{now})
  if(found?.problem)return {op:'ask',text:found.problem+' Contoh: **jadwalkan tiap hari jam 7 pagi: rangkum berita teknologi**.'}
  if(!found?.schedule)return {op:'ask',text:'Kapan dijalankan? Contoh: **tiap hari jam 7 pagi**, **tiap 2 jam**, **dalam 30 menit**, atau cron **0 9 * * 1-5**.'}
  const prompt=cleanPrompt(found.rest)
  if(prompt.length<4)return {op:'ask',text:'Apa yang harus dikerjakan Cik Hermes waktu itu? Contoh: **jadwalkan tiap hari jam 7: rangkum berita teknologi**.'}
  return {op:'add',schedule:found.schedule,prompt,sure:found.sure!==false,...times(prompt)}
}
// “… sebanyak 3 kali” limits how many times it runs.
function times(prompt){
  const m=/\s*(?:,\s*)?(?:sebanyak\s+|cukup\s+|hanya\s+)?(\d{1,3})\s*(?:kali|x)(?:\s+saja|\s+aja)?$/i.exec(prompt)
  return m&&+m[1]>0?{times:+m[1],prompt:prompt.slice(0,m.index).trim()}:{}
}

module.exports={scheduleInput,parseSchedule,scheduleIntent,parseCron,nextCron,nextRun,period,describe,validSchedule,normalize,MIN_EVERY,clockText,whenText,lengthText}
