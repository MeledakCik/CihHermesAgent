const {spoken}=require('./clock.cjs')
// Reads everyday Indonesian times such as “jam setengah 8 malam”, “2 jam lagi”, or “tiap senin jam 7”.
// Everything here is plain arithmetic on this PC, so a reminder never needs a model.
const words={satu:1,dua:2,tiga:3,empat:4,lima:5,enam:6,tujuh:7,delapan:8,sembilan:9,sepuluh:10,sebelas:11,'dua belas':12,'lima belas':15,'dua puluh':20,'tiga puluh':30,'empat puluh':40,'empat puluh lima':45}
const wordList=Object.keys(words).sort((a,b)=>b.length-a.length).join('|')
const N='(?:\\d{1,4}(?:[.,]\\d{1,2})?|'+wordList+')'
const H='(?:\\d{1,2}|'+wordList+')'
const number=value=>words[value.toLowerCase()]??Number(value.replace(',','.'))
const units={detik:1000,dtk:1000,second:1000,seconds:1000,menit:60000,mnt:60000,min:60000,minute:60000,minutes:60000,jam:3600000,hour:3600000,hours:3600000,hari:86400000,minggu:604800000}
const U='(?:detik|dtk|seconds?|menit|mnt|min(?:utes?)?|jam|hours?|hari|minggu)'
const one='(?:setengah\\s+jam|seperempat\\s+jam|se(?:jam|menit|detik|hari|minggu)(?:\\s+setengah)?|'+N+'(?:\\s+setengah)?\\s*'+U+'(?:\\s+setengah)?)'
const DURATION=one+'(?:\\s*(?:dan\\s+|lebih\\s+)?'+one+')*'
const days=['minggu','senin','selasa','rabu','kamis','jumat','sabtu']
const D='(?:senin|selasa|rabu|kamis|jum\'?at|sabtu|minggu)'
const months=['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember']
const M='(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|juni?|juli?|agu(?:stus)?|ags|sep(?:t(?:ember)?)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)'
const PART='(?:pagi|siang|sore|malam|malem|subuh|dini hari)'
const dayOf=name=>days.indexOf(name.toLowerCase().replace("'",''))
const monthOf=name=>{const key=name.toLowerCase().replace('ags','agu').slice(0,3);return months.findIndex(m=>m.startsWith(key))}
const partOf=name=>({malem:'malam','dini hari':'subuh'})[name]||name

function duration(text){
  let total=0
  for(const [piece] of text.matchAll(new RegExp(one,'gi'))){
    const p=piece.toLowerCase()
    if(/^setengah/.test(p)){total+=1800000;continue}
    if(/^seperempat/.test(p)){total+=900000;continue}
    const m=new RegExp('^(se(?='+U+')|'+N+')(\\s+setengah)?\\s*('+U+')(\\s+setengah)?$').exec(p)
    if(!m)return NaN
    total+=((m[1]==='se'?1:number(m[1]))+(m[2]||m[4]?0.5:0))*units[m[3]]
  }
  return Math.round(total)
}
// The hour a person most likely means. Without “pagi” or “malam”, hours at night are never guessed.
function hour24(hour,part,hint,{fixed,alarm}){
  if(hour>12||hour===0)return [hour%24]
  const p=part||hint
  if(p==='pagi'||p==='subuh'||p==='am')return [hour%12]
  if(p==='siang')return [hour>=10?hour:hour+12]
  if(p==='sore'||p==='pm')return [hour===12?12:hour+12]
  if(p==='malam')return [hour===12?0:hour<5?hour:hour+12]
  if(hour===12)return [12]
  if(alarm)return [hour<3?hour+12:hour]
  if(fixed)return [hour<5?hour+12:hour]
  return hour<5?[hour+12]:[hour,hour+12]
}
const midnight=(now,add=0)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+add)
const at=(day,h,m)=>new Date(day.getFullYear(),day.getMonth(),day.getDate(),h,m).getTime()

// Returns what was understood and the text that is left, or null when there is no time in it.
function parseTime(text,{now=new Date(),alarm=false}={}){
  // “Tanggal dua puluh satu” is a date like “tanggal 21”, never today.
  if(typeof text==='string')text=text.replace(/\btanggal\s+((?:(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|puluh|belas)(?:\s+|$))+)/gi,(_,n)=>'tanggal '+spoken(n.toLowerCase().replace(/\s+/g,' '))+'')
  let rest=' '+text+' '
  const take=(pattern,keep=()=>true)=>{
    const m=new RegExp('(?<![\\p{L}\\d])(?:'+pattern+')(?![\\p{L}\\d])','iu').exec(rest)
    if(!m||!keep(m))return null
    rest=rest.slice(0,m.index)+' ¦ '+rest.slice(m.index+m[0].length)
    return m
  }
  const result=value=>({...value,rest:rest.replace(/\s+/g,' ').trim()})
  let m,repeat=null,day=null,today=false,part='',before=0
  // Repeats first, because “tiap jam 7” is a daily time while “tiap 7 jam” is an interval.
  if((m=take('(?:se)?tiap\\s+('+DURATION+')(?:\\s+sekali)?|('+DURATION+')\\s+sekali'))){
    const every=duration(m[1]||m[2])
    if(every%86400000===0)repeat=every===86400000?{type:'daily'}:{type:'every',ms:every}
    else repeat={type:'every',ms:every}
  }else if(take('(?:se)?tiap\\s+(?:jam|hour)(?!\\s+(?:\\d|setengah|'+wordList+'))'))repeat={type:'every',ms:3600000}
  else if(take('(?:se)?tiap\\s+menit'))repeat={type:'every',ms:60000}
  else if(take('(?:(?:se)?tiap\\s+)?(?:hari\\s+)?senin\\s*(?:sampai|sampe|s\\/?d|-|–|hingga)\\s*jum\'?at|(?:se)?tiap\\s+(?:hari\\s+kerja|weekdays?)'))repeat={type:'days',days:[1,2,3,4,5]}
  else if(take('(?:se)?tiap\\s+(?:weekend|akhir pekan)'))repeat={type:'days',days:[0,6]}
  else if((m=take('(?:se)?tiap\\s+(?:hari\\s+)?('+D+'(?:\\s*(?:,|dan|sama|&)\\s*(?:dan\\s+)?(?:hari\\s+)?'+D+')*)')))repeat={type:'days',days:[...new Set(m[1].match(new RegExp(D,'gi')).map(dayOf))].sort()}
  else if((m=take('(?:se)?tiap\\s+(?:bulan\\s+)?(?:tanggal|tgl)\\s+(\\d{1,2})')))repeat={type:'monthly',day:Number(m[1])}
  else if((m=take('(?:se)?tiap\\s+('+PART+')'))){repeat={type:'daily'};part=partOf(m[1].toLowerCase())}
  else if(take('(?:se)?tiap\\s+hari|setiap\\s+harinya|harian|every\\s*day'))repeat={type:'daily'}
  else if((m=take('(?:se)?tiap(?=\\s+(?:jam|pukul|pkl)\\s)')))repeat={type:'daily'}
  if(repeat?.type==='every'&&(repeat.ms<60000||repeat.ms>31*86400000))return result({problem:'Pengulangan paling cepat tiap 1 menit dan paling lama tiap 31 hari.'})
  if(repeat?.type==='monthly'&&(repeat.day<1||repeat.day>31))return result({problem:'Tanggal itu tidak ada.'})

  if((m=take('('+DURATION+')\\s+sebelum(?=\\s+(?:jam|pukul|pkl)\\s)')))before=duration(m[1])

  const clock='(?:setengah\\s+('+H+')|('+H+')(?:\\s*[.:]\\s*([0-5]\\d))?)(?:\\s+(lewat|lebih|kurang)\\s+('+N+'|seperempat|setengah)(?:\\s*menit)?)?(?:\\s*(?:wib|wita|wit))?(?:\\s+('+PART+')|\\s*(am|pm))?(?:\\s*(?:wib|wita|wit))?'
  m=take('(?:(?:pada|di|at)\\s+)?(?:jam|pukul|pkl)\\.?\\s*'+clock+'(?:\\s+teng)?',found=>!new RegExp('^\\s*'+U+'\\b','i').test(rest.slice(found.index+found[0].length)))
  if(!m){
    const bare=take('(\\d{1,2})[.:]([0-5]\\d)(?:\\s*(?:wib|wita|wit))?(?:\\s+('+PART+')|\\s*(am|pm))?',found=>Number(found[1])<24&&!/(?:rp|v|versi)\s*$/i.test(rest.slice(0,found.index))&&!/^[.,:%]\d/.test(rest.slice(found.index+found[0].length)))
    if(bare)m=[bare[0],undefined,bare[1],bare[2],undefined,undefined,bare[3],bare[4]]
  }
  let hour,minute=0
  if(m){
    hour=number(m[1]||m[2]);minute=Number(m[3]||0)
    if(m[1]){hour=hour===1?12:hour-1;minute=30}
    if(!Number.isInteger(hour)||hour>24)return result({problem:'Jam itu tidak ada.'})
    if(m[4]){
      const n=({seperempat:15,setengah:30})[m[5].toLowerCase()]??number(m[5])
      if(m[4].toLowerCase()==='kurang'){minute-=n;if(minute<0){minute+=60;hour=hour===1?12:hour-1}}
      else minute+=n
      if(!(minute>=0&&minute<60))return result({problem:'Menit itu tidak ada.'})
    }
    if(m[6]||m[7])part=partOf((m[6]||m[7]).toLowerCase())
    hour%=24
  }
  const exact=m
  // Days. “2 hari lagi jam 8” is a date, “2 jam lagi” is a duration.
  let span=null
  if(exact&&(m=take('('+N+'|se)\\s*(hari|minggu)\\s+(?:lagi|ke depan|dari sekarang)')))day=midnight(now,(m[1].toLowerCase()==='se'?1:number(m[1]))*(m[2].toLowerCase()==='hari'?1:7))
  if(!day&&!repeat){
    if(take('besok\\s+lusa|lusa'))day=midnight(now,2)
    else if((m=take('(?:besok|besuk|bsk|tomorrow)(?:\\s+('+PART+'))?'))){day=midnight(now,1);if(m[1]&&!part)part=partOf(m[1].toLowerCase())}
    else if((m=take('(?:hari\\s+)?('+PART+')\\s+ini|(?:nanti|ntar|entar)\\s+('+PART+')|hari\\s+ini|today|tonight'))){
      today=true
      const named=m[1]||m[2]
      if(named&&!part)part=partOf(named.toLowerCase())
    }else if((m=take('(?:tanggal|tgl)\\s+(\\d{1,2})(?:\\s+('+M+')(?:\\s+(20\\d\\d))?|\\s*[/-]\\s*(\\d{1,2})(?:\\s*[/-]\\s*(20\\d\\d))?)?|(\\d{1,2})\\s+('+M+')(?:\\s+(20\\d\\d))?'))){
      const date=Number(m[1]||m[6]),month=m[2]||m[7]?monthOf(m[2]||m[7]):m[4]?Number(m[4])-1:null,year=Number(m[3]||m[5]||m[8]||0)
      let y=year||now.getFullYear(),mo=month??now.getMonth()
      let found=new Date(y,mo,date)
      if(found.getDate()!==date||found.getMonth()!==mo)return result({problem:'Tanggal itu tidak ada.'})
      if(!year&&found<midnight(now))found=month===null?new Date(y,mo+1,date):new Date(y+1,mo,date)
      if(found.getDate()!==date)return result({problem:'Tanggal itu tidak ada di bulan depan. Sebutkan bulannya.'})
      day=found
    }else if((m=take('(?:hari\\s+('+D+')|('+D.replace('|minggu','')+'))(?:\\s+(?:depan|besok|ini))?(?:\\s+('+PART+'))?')
      ||exact&&take('()(minggu)(?!\\s+depan)(?:\\s+('+PART+'))?'))){
      const ahead=(dayOf(m[1]||m[2])-now.getDay()+7)%7
      day=midnight(now,ahead);day.weekday=ahead===0
      if(m[3]&&!part)part=partOf(m[3].toLowerCase())
    }else if(take('minggu\\s+depan'))day=midnight(now,7)
  }
  if(!exact){
    if(repeat?.type==='every')return result({at:now.getTime()+repeat.ms,repeat})
    if(!repeat&&!day&&!today){
      m=take('(?:(?:dalam|setelah|sesudah|habis|selama|untuk|buat)\\s+)?('+DURATION+')(?:\\s+(?:lagi|kemudian|dari sekarang|ke depan))?')
      if(m)span=duration(m[1])
      if(span>0){
        if(span>366*86400000)return result({problem:'Paling lama satu tahun ke depan.'})
        return result({at:now.getTime()+span,span})
      }
    }
    return repeat||day||today||part?result({needsHour:true,repeat}):null
  }
  take('(?:nanti|ntar|entar)')
  const left=rest.toLowerCase()
  const hint=/\b(?:malam|malem|tidur)\b/.test(left)&&hour>=5?'malam':/\bsore\b/.test(left)?'sore':/\b(?:sarapan|pagi|subuh)\b/.test(left)?'pagi':''
  const hours=hour24(hour,part,hint,{fixed:!!(repeat||day),alarm})
  if(repeat&&repeat.type!=='every'){
    const rule={...repeat,hour:hours[0],minute}
    if(before){const moved=new Date(2026,0,5,rule.hour,rule.minute-Math.round(before/60000));rule.hour=moved.getHours();rule.minute=moved.getMinutes()}
    return result({at:nextTime(rule,now.getTime()),repeat:rule})
  }
  let time
  // “Malam ini jam 12” and “besok malam jam 1” belong to the night that starts on that day.
  const late=part==='malam'&&hours[0]<5?1:0
  if(day||today){
    const base=day||midnight(now)
    const options=(today?hours:hours.slice(0,1)).map(h=>at(new Date(base.getFullYear(),base.getMonth(),base.getDate()+(late&&!(today&&now.getHours()<5&&hours[0]>now.getHours())?1:0)),h,minute)-before)
    time=options.find(value=>value>now.getTime())
    if(!time&&day?.weekday)time=at(midnight(now,7+late),hours[0],minute)-before
  }else time=[0,1].flatMap(add=>hours.map(h=>at(midnight(now,add),h,minute)-before)).filter(value=>value>now.getTime()).sort((a,b)=>a-b)[0]
  if(!time)return result({problem:'Waktu itu sudah lewat.'})
  if(time-now.getTime()>366*86400000)return result({problem:'Paling lama satu tahun ke depan.'})
  if(repeat)return result({at:time,repeat})
  return result({at:time,sure:hours.length===1})
}
// The first time after `after` that fits a repeat rule.
function nextTime(rule,after){
  const from=new Date(after)
  if(rule.type==='every')return after+rule.ms
  for(let i=0;i<370;i++){
    const day=midnight(from,i)
    if(rule.type==='days'&&!rule.days.includes(day.getDay()))continue
    if(rule.type==='monthly'){
      // A month without that date uses its last day.
      const last=new Date(day.getFullYear(),day.getMonth()+1,0).getDate()
      if(day.getDate()!==Math.min(rule.day,last))continue
    }
    const time=at(day,rule.hour,rule.minute)
    if(time>after)return time
  }
  return NaN
}
const two=n=>String(n).padStart(2,'0')
const clockText=time=>{const d=new Date(time);return two(d.getHours())+'.'+two(d.getMinutes())}
const cap=text=>text[0].toUpperCase()+text.slice(1)
function dayText(time,now=Date.now()){
  const d=new Date(time),gap=Math.round((midnight(d)-midnight(new Date(now)))/86400000)
  if(gap===0)return 'hari ini'
  if(gap===1)return 'besok'
  return cap(days[d.getDay()])+', '+d.getDate()+' '+cap(months[d.getMonth()])+(d.getFullYear()!==new Date(now).getFullYear()?' '+d.getFullYear():'')
}
const whenText=(time,now=Date.now())=>dayText(time,now)+' jam '+clockText(time)
function lengthText(ms){
  const total=Math.max(1,Math.round(ms/1000)),parts=[]
  for(const [name,size] of [['hari',86400],['jam',3600],['menit',60],['detik',1]]){
    const n=Math.floor(total%(name==='hari'?Infinity:name==='jam'?86400:name==='menit'?3600:60)/size)
    if(n)parts.push(n+' '+name)
  }
  return parts.slice(0,2).join(' ')
}
function repeatText(rule){
  if(!rule)return ''
  if(rule.type==='every')return 'tiap '+lengthText(rule.ms)
  const time=' jam '+two(rule.hour)+'.'+two(rule.minute)
  if(rule.type==='daily')return 'tiap hari'+time
  if(rule.type==='monthly')return 'tiap tanggal '+rule.day+time
  if(rule.days.join()==='1,2,3,4,5')return 'Senin sampai Jumat'+time
  return 'tiap '+rule.days.map(d=>cap(days[d])).join(', ')+time
}
module.exports={parseTime,nextTime,duration,whenText,clockText,lengthText,repeatText}
