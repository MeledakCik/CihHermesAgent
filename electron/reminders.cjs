const {randomUUID}=require('node:crypto')
const {clean}=require('./quick-actions.cjs')
const {parseTime,nextTime,whenText,clockText,lengthText,repeatText}=require('./reminder-time.cjs')

// Reminders, alarms and timers. They are read, stored and fired on this PC and never reach a model or the server.
const set='(?:(?:tolong\\s+)?(?:buat|bikin|pasang|tambah|set|setel|atur|nyala|hidup|mulai|start|jalan|bunyi|aktif)(?:kan|in)?\\s+)'
const starts={
  alarm:new RegExp('^(?:'+set+'?alarm(?:nya)?|bangun(?:in|kan))(?=\\s|$)','i'),
  timer:new RegExp('^(?:'+set+'?(?:timer(?:in|nya)?|hitung(?:an)? mundur|countdown))(?=\\s|$)','i'),
  reminder:new RegExp('^(?:'+set+'?(?:pengingat|reminder)|(?:meng|ng)?ing[ae]t(?:kan|in)|remind(?:\\s+me)?|(?:kasih|kasi|beri)\\s*(?:tahu|tau)|bilang(?:in|kan)|kabar(?:in|kan))(?=\\s|$)','i'),
}
const trailing=/[,.]?\s*(?:tolong\s+|bantu\s+|jangan lupa\s+)?(?:ing[ae]t(?:kan|in)|remind me)(?:\s+(?:aku|saya|gue|gw|ya|yah|dong|deh|lagi|nanti|¦))*\s*$/iu
const code=/\b(?:aplikasi|app|kode|javascript|typescript|react|python|html|css|fungsi|komponen|skrip|script|website|halaman|web|arduino|excel|rumus|api)\b/i
const question=/\b(?:apa|siapa|kenapa|mengapa|gimana|bagaimana|berapa|kemarin|tadi)\b/i
const lead=/^(?:[\s¦,.:;-]|(?:aku|saya|gue|gw|kita|kami|untuk|buat|utk|supaya|biar|agar|kalau|kalo|bahwa|soal|tentang|nanti|ntar|entar|pada|di|ya|dong|tolong|to|jangan sampai lupa|isi(?:nya)?|namanya|judulnya)(?=[\s¦,:]|$))+/iu
const trail=/(?:[\s¦,.:;!?-]|(?<=[\s¦,])(?:ya|yah|dong|deh|aja|saja|nanti|pada|di|please|pls|untuk|buat))+$/iu
const label=text=>{
  const value=text.replace(lead,'').replace(trail,'').replace(/\s*¦\s*/g,' ').replace(/\s+/g,' ').trim().slice(0,200)
  return value&&value[0].toUpperCase()+value.slice(1)
}
const names={alarm:'Alarm',timer:'Timer',reminder:'Pengingat'}
const thing='(?:pengingat|reminder|alarm|timer)(?:ku|nya)?'

function reminderIntent(text,{now=new Date(),waiting=null}={}){
  if(typeof text!=='string'||text.length>300||/[\r\n¦]/.test(text))return null
  const q=clean(text)
  let m
  if(new RegExp('^(?:(?:lihat|cek|daftar|tampilkan|tunjukkan|sebutkan|ada)\\s+)?(?:daftar\\s+|semua\\s+)?'+thing+'(?:\\s+(?:aku|saya|gue|yang|aktif|jalan|apa|aja|saja|ada|masih|lagi|sekarang|hari ini))*$').test(q)&&!/^(?:alarm|timer|pengingat|reminder)$/.test(q)
    ||new RegExp('^(?:(?:sisa|cek)\\s+timer(?:ku|nya)?|timer(?:ku|nya)?\\s+(?:berapa|sisa).*|(?:jam\\s+berapa|kapan)\\s+'+thing+'.*|'+thing+'(?:\\s+(?:aku|saya))?\\s+jam\\s+berapa.*)$').test(q))return {op:'list'}
  // “Alarm apa saja yang sudah saya setel”, “apakah ada alarm untuk besok pagi”.
  if(/\b(?:alarm|pengingat|timer)\b/.test(q)&&!/\b(?:cara|aplikasi|kode|suara|nada|rumah|mobil|kebakaran|kenapa|mengapa|untuk apa)\b/.test(q)&&
    (/^(?:(?:beri|kasih) ?tahu (?:saya|aku) )?(?:apakah )?(?:(?:saya|aku) )?(?:ada|punya|adakah)(?:kah)? .*\b(?:alarm|pengingat|timer)\b/.test(q)||/^(?:apakah )?(?:alarm|pengingat|timer)(?: alarm)?(?: saya|ku)? (?:apa|mana|yang (?:sudah )?(?:saya|aku|di)|(?:sudah |di)(?:atur|setel|pasang))/.test(q)||/^apakah (?:alarm|pengingat|timer)\b.*\b(?:diatur|disetel|dipasang|aktif|nyala)/.test(q)||/^(?:daftar|lihat|cek) (?:alarm|pengingat|timer)\b/.test(q)))return {op:'list'}
  if((m=new RegExp('^(?:batal(?:kan|in)?|hapus(?:kan|in)?|mati(?:kan|in)|stop(?:kan)?|hentikan|cancel|buang)\\s+(semua\\s+)?('+thing+')(?:\\s+(.+))?$').exec(q))){
    const ref=(m[3]||'').replace(/^(?:yang|nomor|no\.?|untuk|buat)\s+/,'').trim()
    const kind=/^alarm/.test(m[2])?'alarm':/^timer/.test(m[2])?'timer':''
    return {op:'cancel',all:!!m[1]||/^(?:semua|semuanya)$/.test(ref),kind,ref:/^(?:semua|semuanya|itu|tadi|barusan|aku|saya)$/.test(ref)?'':ref}
  }
  if((m=/^(?:tunda|snooze|ntar|nanti)(?:\s+(?:alarm|pengingat|timer|dulu))*(?:\s+(.+?))?(?:\s+lagi)?$/.exec(q))&&/^(?:tunda|snooze)/.test(q)){
    const time=m[1]?parseTime(m[1],{now}):{span:600000,rest:''}
    if(time?.span&&!label(time.rest))return {op:'snooze',ms:time.span}
    return null
  }
  // The answer to “jam berapa?” only needs a time.
  if(waiting){
    const alarm=waiting.kind==='alarm',said=/^\d/.test(q)&&!parseTime(q,{now,alarm})?'jam '+q:q
    const time=parseTime(said,{now,alarm})
    if(time&&!label(time.rest)){
      // The question may already hold the day, as in “besok ingetin bayar listrik”.
      const whole=waiting.raw&&reminderIntent(waiting.raw+' '+said,{now})
      if(whole?.op==='add')return {...whole,answer:true}
      if(time.at)return {op:'add',kind:waiting.kind,text:waiting.text,at:time.at,span:time.span,repeat:time.repeat||null,sure:time.sure,answer:true}
    }
  }
  const raw=text.trim()
    .replace(/^(?:(?:saya|aku|gue|gw|gua) (?:mau|ingin|pengen|butuh|minta) )?(?:tolong )?diing[ae]t(?:in|kan)(?: (?:kalau|kalo) (?:udah|sudah) lewat)?\s+(?=.*\b(?:menit|jam|detik|besok|nanti)\b)/i,'ingatkan ')
    .replace(/^(?:saya|aku|gue|gw|gua) (?:butuh|minta) (?=pengingat\b)/i,'')
    .replace(/^(?:tolong )?(?:setel|pasang|buatkan|buatin) notifikasi (?=.*\b(?:dalam|lagi|besok|nanti|jam)\b)/i,'ingatkan ')
    // “20 menit lagi suruh aku angkat jemuran”.
    .replace(/\bsuruh (?=(?:aku|saya|gue|gw|gua)\b)(?=.*\S)/i,match=>/\b(?:menit|jam|detik|besok|nanti|lusa)\b/i.test(text)?'ingatkan ':match)
    .replace(/^jangan lupa\s+(?=(?:tolong\s+)?ing[ae]t(?:kan|in))/i,'').replace(/^(?:(?:hey|hai|halo|oi|ok|oke|cik(?:\s?h[ae]rmes)?|tolong|coba|bisa|bantu|please|mohon|eh)[,\s]+)+/i,'').replace(/^(?:saya|aku|gue|gw)\s+(?:ingin|mau|pengen|pengin)\s+(?=(?:(?:pasang|setel|set|buat|bikin|atur)\s+)?(?:alarm|timer|pengingat)\b)/i,'')
  if(!/ing[ae]t(?:kan|in)|pengingat|reminder|remind|alarm|timer|bangun(?:in|kan)|hitung(?:an)? mundur|countdown|(?:kasih|kasi|beri)\s*(?:tahu|tau)|\bbilang(?:in|kan)\b|\bkabar(?:in|kan)\b/i.test(raw))return null
  // “Bilangin” is a reminder only with a time, as in “10 menit lagi bilangin cek oven”. “Bilangin ke andi …” is a message.
  if(!/ing[ae]t(?:kan|in)|pengingat|reminder|remind|alarm|timer|bangun|hitung(?:an)? mundur|countdown|(?:kasih|kasi|beri)\s*(?:tahu|tau)/i.test(raw)&&(!parseTime(raw,{now})?.at||/\bbilang(?:in|kan)\s+(?:ke|sama|ama)\b/i.test(raw)))return null
  // “Beri tahu cuaca di Bogor besok” asks for the weather now.
  if(/^(?:kasih|kasi|beri)\s*(?:tahu|tau)(?:kan)?\s+(?:(?:saya|aku)\s+)?(?:cuaca|suhu|ramalan|prakiraan|perkiraan|waktu|jam|tanggal)\b/i.test(raw))return null
  const time=parseTime(raw,{now,alarm:/alarm|bangun(?:in|kan)/i.test(raw)})
  let body=(time?time.rest:raw).replace(/^(?:[\s¦,]|(?:nanti|tolong|coba|bisa|bantu)(?=\s))+/iu,'')
  let kind=Object.keys(starts).find(name=>starts[name].test(body))
  if(kind)body=body.replace(starts[kind],'')
  else if(time?.at&&trailing.test(body)){kind='reminder';body=body.replace(trailing,'')}
  else return null
  const what=label(body)
  if(kind!=='reminder'&&code.test(raw))return null
  if(/^(?:kasih|kasi|beri)/i.test(raw)&&(!time?.at||question.test(what)))return null
  if(time?.problem)return {op:'ask',text:time.problem+' Contoh: “ingetin aku besok jam 7 minum obat”.'}
  if(!time?.at){
    // “Ingatkan saya apa isi rapat kemarin” is a question, not a reminder.
    if(!time&&(question.test(what)||kind!=='reminder'&&what||!what&&kind==='reminder'&&!/^(?:ing|remind|set|buat|bikin|pasang|tambah|pengingat)/i.test(raw)))return null
    return {op:'ask',kind,what,text:kind==='timer'?'Timernya berapa lama? Contoh: **10 menit**.':'Mau '+(kind==='alarm'?'alarm':'diingatkan')+' jam berapa? Contoh: **jam 7 malam** atau **30 menit lagi**.'}
  }
  return {op:'add',kind,text:what,at:time.at,span:time.span,repeat:time.repeat||null,sure:time.sure}
}

const validRepeat=rule=>rule===null||rule?.type==='every'&&Number.isSafeInteger(rule.ms)&&rule.ms>=60000||
  ['daily','days','monthly'].includes(rule?.type)&&Number.isInteger(rule.hour)&&rule.hour>=0&&rule.hour<24&&Number.isInteger(rule.minute)&&rule.minute>=0&&rule.minute<60&&
  (rule.type!=='days'||Array.isArray(rule.days)&&rule.days.length>0&&rule.days.every(d=>Number.isInteger(d)&&d>=0&&d<7))&&(rule.type!=='monthly'||Number.isInteger(rule.day)&&rule.day>0&&rule.day<32)
const validRow=row=>row&&typeof row.id==='string'&&Object.hasOwn(names,row.kind)&&typeof row.text==='string'&&Number.isFinite(row.at)&&validRepeat(row.repeat??null)
// The newest turn of a repeating reminder that has passed. An interval keeps its rhythm.
function latest(row,time){
  if(!row.repeat)return row.at
  if(row.repeat.type==='every')return row.at+Math.floor((time-row.at)/row.repeat.ms)*row.repeat.ms
  let last=row.at
  for(let i=0,next;i<400&&(next=nextTime(row.repeat,last))<=time;i++)last=next
  return last
}
const LIMIT=100,LATE=5*60000,STALE=12*3600000

// notify(row,{late}) shows one reminder. read and write keep the list encrypted in the app's data folder.
function createReminders({read,write,notify,changed=()=>{},now=Date.now,startsWithWindows=()=>true,report=()=>{}}){
  let rows=[],recent=[],ready,timer,waiting=null,stopped=false,queue=Promise.resolve()
  const load=()=>ready??=read().then(store=>{rows=(Array.isArray(store?.rows)?store.rows:[]).filter(validRow).slice(0,LIMIT)}).catch(error=>{ready=null;throw error})
  const sorted=()=>rows.slice().sort((a,b)=>a.at-b.at)
  // One change at a time. A change that could not be saved is undone, so the reply is never wrong.
  const edit=change=>{
    const result=queue.then(async()=>{
      await load()
      const before=rows
      const value=change()
      try{if(rows!==before)await write({version:1,rows})}catch(error){rows=before;throw error}
      arm();changed()
      return value
    })
    queue=result.catch(()=>{})
    return result
  }
  function arm(){
    clearTimeout(timer)
    if(stopped||!rows.length)return
    // Timers stand still while the laptop sleeps, so the clock is looked at again at least every 20 seconds.
    timer=setTimeout(()=>void tick(),Math.max(0,Math.min(20000,Math.min(...rows.map(row=>row.at))-now())))
    timer.unref?.()
  }
  async function tick(){
    if(stopped)return
    try{
      await edit(()=>{
        const time=now(),due=rows.filter(row=>row.at<=time)
        if(!due.length)return
        rows=rows.flatMap(row=>{
          if(row.at>time)return [row]
          if(!row.repeat)return []
          const next=nextTime(row.repeat,latest(row,time))
          return Number.isFinite(next)?[{...row,at:next}]:[]
        })
        for(const row of due){
          const late=time-latest(row,time)
          if(row.repeat&&late>STALE)continue
          recent=[{...row,fired:time},...recent].slice(0,20)
          try{notify(row,{late:late>LATE?late:0})}catch(error){report(error)}
        }
      })
    }catch(error){
      report(error)
      clearTimeout(timer)
      if(!stopped)timer=setTimeout(()=>void tick(),20000)
    }
  }
  const title=row=>row.text||(row.kind==='timer'&&row.span?'Timer '+lengthText(row.span):names[row.kind])
  const line=row=>'**'+title(row).replace(/[*_`[\]]/g,'')+'** · '+(row.repeat?repeatText(row.repeat)+' (berikutnya '+whenText(row.at,now())+')':row.kind==='timer'?lengthText(row.at-now())+' lagi':whenText(row.at,now()))
  function add({kind='reminder',text='',at,span,repeat=null}){
    if(!Number.isFinite(at)||at<=now()||!validRepeat(repeat))throw Error('Waktu pengingat tidak valid.')
    return edit(()=>{
      if(rows.length>=LIMIT)throw Error('Sudah ada '+LIMIT+' pengingat. Hapus beberapa dulu.')
      const row={id:randomUUID(),kind,text:String(text).slice(0,200),at,...(span?{span}:{}),repeat,made:now()}
      rows=[...rows,row]
      return row
    })
  }
  const remove=ids=>edit(()=>{
    const gone=rows.filter(row=>ids.includes(row.id))
    if(gone.length)rows=rows.filter(row=>!ids.includes(row.id))
    return gone
  })
  async function snooze(id,ms=600000){
    await load()
    const row=id?recent.find(item=>item.id===id):recent.find(item=>now()-item.fired<3600000)
    if(!row)return null
    return add({kind:row.kind==='timer'?'reminder':row.kind,text:title(row),at:now()+ms})
  }
  function find({ref,kind}){
    let list=sorted()
    if(kind&&list.some(row=>row.kind===kind))list=list.filter(row=>row.kind===kind)
    if(!ref)return list
    if(/^\d{1,3}$/.test(ref)){const row=sorted()[Number(ref)-1];return row?[row]:[]}
    const time=parseTime(ref,{now:new Date(now())}),plain=ref.toLowerCase()
    const named=list.filter(row=>title(row).toLowerCase().includes(plain))
    if(named.length||!time?.at||time.span)return named.length?named:list.filter(row=>row.span&&row.span===time?.span)
    const clock=clockText(time.at),other=clockText(time.at+12*3600000)
    const exact=list.filter(row=>clockText(row.at)===clock)
    return exact.length?exact:list.filter(row=>clockText(row.at)===other)
  }
  // Returns the reply for a reminder request, or null when the text is something else.
  async function handle(text){
    if(waiting&&now()-waiting.asked>180000)waiting=null
    const asked=waiting
    const intent=reminderIntent(text,{now:new Date(now()),waiting})
    waiting=null
    if(!intent)return null
    if(intent.op==='ask'){
      if(intent.kind)waiting={kind:intent.kind,text:intent.what||'',raw:text.trim().replace(/[.!?]+$/,''),asked:now()}
      return intent.text
    }
    await load()
    if(intent.op==='list'){
      const list=sorted()
      return list.length?'**Pengingat yang aktif**\n\n'+list.map((row,i)=>(i+1)+'. '+line(row)).join('\n')+'\n\nUntuk menghapus, bilang **hapus pengingat 1**.':'Belum ada pengingat. Coba **ingetin aku jam 7 minum obat** atau **timer 10 menit**.'
    }
    if(intent.op==='snooze'){
      const row=await snooze('',intent.ms)
      return row?'Oke, aku ingatkan lagi '+whenText(row.at,now())+'.':'Tidak ada pengingat yang baru saja berbunyi.'
    }
    if(intent.op==='cancel'){
      const found=intent.all?sorted().filter(row=>!intent.kind||row.kind===intent.kind):find(intent)
      if(!found.length)return rows.length?'Tidak ada yang cocok. Ini yang aktif:\n\n'+sorted().map((row,i)=>(i+1)+'. '+line(row)).join('\n'):'Tidak ada pengingat yang aktif.'
      if(found.length>1&&!intent.all)return 'Yang mana? Bilang **hapus pengingat** dan nomornya.\n\n'+sorted().map((row,i)=>(i+1)+'. '+line(row)).join('\n')
      const gone=await remove(found.map(row=>row.id))
      return gone.length===1?'Dihapus: '+title(gone[0])+'.':gone.length+' pengingat dihapus.'
    }
    const row=await add(intent)
    if(intent.answer&&asked?.replaces)await remove([asked.replaces])
    // “Jam 7” can be morning or evening. Answering with the other time moves this reminder.
    if(intent.sure===false)waiting={kind:row.kind,text:row.text,replaces:row.id,asked:now()}
    return confirm(row,intent.sure)
  }
  function confirm(row,sure=true){
    const what=row.text?' untuk **'+row.text.replace(/[*_`[\]]/g,'')+'**':''
    const away=row.at-now()
    let reply=row.kind==='timer'&&!row.repeat?'Timer '+lengthText(row.span||away)+' mulai'+what+'. Selesai jam '+clockText(row.at)+'.':
      'Siap, '+(row.kind==='alarm'?'alarm':'pengingat')+what+' aktif '+(row.repeat?repeatText(row.repeat)+'. Berikutnya '+whenText(row.at,now()):whenText(row.at,now())+(away<86400000?' ('+lengthText(away)+' lagi)':''))+'.'
    if(sure===false)reply+=' Kalau maksudmu jam '+clockText(row.at+12*3600000)+', balas dengan jamnya, misalnya **jam '+(new Date(row.at).getHours()%12||12)+(new Date(row.at).getHours()<12?' malam':' pagi')+'**.'
    if(away>3600000&&!startsWithWindows())reply+='\n\nPengingat berbunyi selama Cik Hermes menyala, termasuk saat di tray. Nyalakan **Mulai saat Windows masuk** di Pengaturan → Komputer supaya tetap jalan setelah laptop direstart.'
    return reply
  }
  // For models, when the sentence is too free for the rules above.
  async function tool(id,args){
    await load()
    if(id==='pengingat.daftar')return sorted().map((row,i)=>(i+1)+'. '+line(row)).join('\n')||'Belum ada pengingat.'
    if(id==='pengingat.hapus'){
      const row=sorted()[args.nomor-1]
      if(!row)throw Error('Nomor pengingat tidak ada.')
      await remove([row.id])
      return 'Dihapus: '+title(row)
    }
    const m=/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(String(args?.waktu||''))
    if(id!=='pengingat.buat'||!m||typeof args.teks!=='string')throw Error('Isi teks dan waktu dengan format YYYY-MM-DDTHH:MM.')
    const date=new Date(+m[1],+m[2]-1,+m[3],+m[4],+m[5])
    if(date.getDate()!==+m[3]||date.getHours()!==+m[4])throw Error('Waktu itu tidak ada.')
    const hour=date.getHours(),minute=date.getMinutes()
    const repeat={harian:{type:'daily',hour,minute},'hari-kerja':{type:'days',days:[1,2,3,4,5],hour,minute},mingguan:{type:'days',days:[date.getDay()],hour,minute}}[args.ulang]||null
    const at=repeat?nextTime(repeat,Math.max(now(),date.getTime()-1)):date.getTime()
    if(at<=now())throw Error('Waktu itu sudah lewat. Sekarang '+whenText(now(),now())+'.')
    if(at-now()>366*86400000)throw Error('Paling lama satu tahun ke depan.')
    return confirm(await add({text:args.teks.trim().replace(/\s+/g,' '),at,repeat}))
  }
  const view=async()=>{await load();return sorted().map(row=>({id:row.id,kind:row.kind,title:title(row),when:row.repeat?repeatText(row.repeat):whenText(row.at,now()),at:row.at}))}
  return {
    handle,tool,view,remove,snooze,title,
    start:()=>load().then(()=>tick()).catch(report),
    tick,
    stop(){stopped=true;clearTimeout(timer)},
  }
}
const tools=[
  {id:'pengingat.buat',title:'Buat pengingat',risk:'read',description:'Pasang pengingat atau alarm di laptop pengguna. Hitung waktu dari jam sekarang yang tertulis di pesan. Untuk dua waktu berbeda, panggil dua kali.',
    schema:{type:'object',properties:{teks:{type:'string',maxLength:200,description:'Hal yang diingatkan.'},waktu:{type:'string',maxLength:20,description:'Waktu lokal YYYY-MM-DDTHH:MM.'},ulang:{type:'string',maxLength:12,enum:['sekali','harian','hari-kerja','mingguan']}},required:['teks','waktu'],additionalProperties:false}},
  {id:'pengingat.daftar',title:'Lihat pengingat',risk:'read',description:'Daftar pengingat, alarm, dan timer yang aktif di laptop pengguna.',schema:{type:'object',properties:{},additionalProperties:false}},
  {id:'pengingat.hapus',title:'Hapus pengingat',risk:'read',description:'Hapus satu pengingat memakai nomornya dari daftar pengingat.',schema:{type:'object',properties:{nomor:{type:'integer',minimum:1,maximum:100}},required:['nomor'],additionalProperties:false}},
]
module.exports={reminderIntent,createReminders,tools}
