const {setTimeout:delay}=require('node:timers/promises')
const {chromePage}=require('./native-control.cjs')
const {openWeb}=require('./private-session.cjs')
const {timelineIntent}=require('./session-intent.cjs')

// Aliases are conveniences only. Exact HTTPS domains and paths work without a site adapter.
const names=new Map(Object.entries({
  'google classroom':'classroom.google.com',classroom:'classroom.google.com',github:'github.com',
  gitlab:'gitlab.com',trello:'trello.com',notion:'www.notion.so',youtube:'www.youtube.com',
  wikipedia:'www.wikipedia.org',gmail:'mail.google.com','google calendar':'calendar.google.com',
  'google drive':'drive.google.com','google docs':'docs.google.com'
}))
const active=/^(?:(?:isi )?(?:halaman|tab|situs|web)(?: (?:ini|aktif|sekarang|yang aktif|yang terbuka))?|aktif|ini)?$/i
const privatePath=/(?:^|[/.#_-])(?:login|logout|sign-?(?:in|out)|oauth2?|auth|password|checkout|payments?|billing|confirm|delete|remove|unsubscribe|reset|transfer|token|verify|authorize)(?:$|[/.#_-])/i
function addressOf(text){
  const raw=names.get(text.toLowerCase())||text
  if(!/^(?:https:\/\/)?(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*(?::\d{1,5})?(?:\/[a-z0-9_./~-]*)?$/i.test(raw))return null
  try{
    const u=new URL(/^https:\/\//i.test(raw)?raw:'https://'+raw)
    if(privatePath.test(u.pathname))return null
    return {url:u.href,host:u.host,path:u.pathname==='/'?'':u.pathname}
  }catch{return null}
}
function webIntent(value,history=[]){
  const line=String(value||'').trim().replace(/^(?:(?:coba|tolong|bantu|silakan)\s+)+/i,'').replace(/(?:\s+(?:dong|ya))?[.!?]*$/i,'').replace(/\s+/g,' ')
  if(!line||line.length>600||/\b(?:password|sandi|kode verifikasi|api key|otp|token|kredensial)\b/i.test(line))return null
  const multi=/^(ringkas|rangkum|baca|cek tugas|cari ["“][^"”]{2,60}["”]) (?:di |dari )?(.+?) (?:di |pakai |pake )?(chrome|browser kerja)$/i.exec(line)
  if(multi&&/(?:, | dan )/i.test(multi[2])){
    const targets=multi[2].split(/\s*(?:,\s+|\s+dan\s+)/i).map(t=>addressOf(t.trim()))
    if(targets.length>4||targets.some(t=>!t)||new Set(targets.map(t=>t.url)).size!==targets.length)
      return {error:'Sebutkan dua hingga empat alamat HTTPS berbeda tanpa parameter.'}
    const search=/["“](.+)["”]/.exec(multi[1])
    const kind=search?'find':/^cek tugas/i.test(multi[1])?'tasks':'summary'
    return {batch:targets.map(t=>({...t,kind,query:search?.[1]||'',read:true,work:/kerja/i.test(multi[3]),allowOpen:false}))}
  }
  const followPage=/^(ringkas|rangkum|cek tugas|cari ["“]([^"”]{2,60})["”]) (?:di sana|di situ|di halaman tadi|di tab tadi|halaman tadi)$/i.exec(line)
  if(followPage&&Array.isArray(history)&&history.at(-1)?.provider==='Web lokal'&&history.at(-1)?.role==='assistant'&&history.at(-2)?.role==='user'){
    const prior=webIntent(history.at(-2).text)
    if(prior?.host)return {...prior,read:true,kind:followPage[2]?'find':/^cek/i.test(line)?'tasks':'summary',query:followPage[2]||'',allowOpen:false}
    return {error:'Sebutkan satu domain untuk pemeriksaan lanjutan.'}
  }
  // Do not consume dedicated local commands or private session actions.
  if(/^buka tab /i.test(line))return null
  const suffix=/\s+(?:di |pakai |pake |lewat |dengan |via |gunakan )?(?:google )?chrome(?: (?:yang )?(?:(?:sudah|udah|lagi) )?(?:kebuka|terbuka|aktif|dibuka))?$/i
  const work=/\b(?:di |pakai |pake |lewat )?browser kerja$/i.test(line)
  const follow=/^buka (.+?) (?:lalu|dan) (?:ringkas(?:kan)?|rangkum|baca)(?: (?:isinya|halamannya|halaman ini))?$/i.exec(line.replace(suffix,''))
  let input=follow?'buka '+follow[1]:line
  const chrome=suffix.test(input)||suffix.test(line)
  if(chrome)input=input.replace(suffix,'').trim()
  if(work)input=input.replace(/(?:di |pakai |pake |lewat )?browser kerja$/i,'').trim()
  const op=/^(ringkas(?:kan)?|rangkum(?:kan)?|baca|buka|cek|lihat|periksa|tampilkan|cari|apa aja|apa saja)\b\s*(.*)$/i.exec(input)
  if(!op)return null
  const verb=op[1].toLowerCase()
  let rest=op[2].trim(),kind='summary',query=''
  const tasks=/^(?:apa saja |apa aja )?(?:daftar )?(?:tugas|tenggat|deadline|jadwal|assignments?)(?=\s|$)/i
  if(tasks.test(rest)&&!/^buka$/i.test(verb)){
    if(timelineIntent(line,history)==='explicit'&&!/\btab aktif\b/i.test(line))return null
    kind='tasks'
    rest=rest.replace(tasks,'').trim().replace(/^(?:(?:saya|aku|yang ada|saya yang ada) )?(?:di |dari |pada )?/i,'').replace(/^lms (?=[\w-]+\.)/i,'').trim()
    if(/^(?:lms|lms saya|saya|aku)$/i.test(rest))rest=''
  }else if(verb==='cari'){
    const find=/^(?:["“]([^"”]{2,60})["”]|([\p{L}\d -]{2,60})) (?:di|pada|dalam) (.+)$/iu.exec(rest)
    if(!find)return null
    kind='find';query=find[1]||find[2];rest=find[3]
  }else if(verb==='buka'){
    if(!chrome||work)return null
    kind=follow?'summary':'open'
  }else if(!/^(ringkas|rangkum|baca)/i.test(verb)&&!/(?:halaman|tab|situs|web)/i.test(rest))return null
  const explicitPage=active.test(rest)
  const name=explicitPage?'':rest.replace(/^(?:isi )?(?:dari |di )?(?:situs |web |website |halaman |tab |artikel )?(?:di )?/i,'').trim()
  const target=name?addressOf(name):null
  if(name&&!target){
    if(chrome&&/https?:\/\/|[a-z0-9]\.[a-z]{2}/i.test(name))return {error:'Gunakan domain HTTPS atau jalur halaman biasa tanpa parameter, sandi, atau kode akses.'}
    return null
  }
  if(kind==='open'&&!target)return null
  if(!chrome&&!work&&kind==='summary')return null
  if(work&&kind==='summary'&&!target&&!/tab aktif/i.test(rest))return null
  if(!target&&!chrome&&!work&&kind==='tasks'&&Array.isArray(history)){
    // Short follow-up only after a successful named site request in this chat.
    const last=history.at(-1)
    if(last?.role==='assistant'&&last.provider==='Web lokal'&&history.at(-2)?.role==='user'){
      const prev=webIntent(history.at(-2).text)
      if(prev?.host&&prev.read)return {...prev,kind,query:'',allowOpen:false}
    }
  }
  if(!target&&!chrome&&!work)return null
  if(!target&&chrome&&!rest&&kind==='summary')return null
  return {kind,query,work,read:kind!=='open',...target,
    allowOpen:verb==='buka'&&!/\b(?:kebuka|terbuka|dibuka|aktif)\b/i.test(line)}
}
const risky=/\b(?:otp|password|passcode|sandi|api[ _-]?key|token|secret|bearer|recovery code|kode (?:akses|verifikasi)|pin|sk-[a-z\d]|ghp_|eyJ[a-z0-9_-]{8})|(?:\d[ -]?){13,}|\b\d{6,8}\b/i
const taskLine=/\b(?:tugas|deadline|jadwal|tenggat|batas (?:akhir|waktu)|jatuh tempo|dikumpulkan|pengumpulan|assignments?|due|overdue|to[ -]?do|tasks?|kuis|quiz|belum selesai|terlambat|pengingat|milestone)\b/i
const dateLine=/\b(?:hari ini|besok|today|tomorrow|(?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]* \d+|\d{1,2} (?:jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)[a-z]*|\d{1,2}[./:-]\d{1,2})\b/i
function clean(lines){
  return [...new Set(lines.filter(t=>typeof t==='string').map(t=>t.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim())
    .filter(t=>t.length>=3&&!risky.test(t)&&!/^https?:\/\//i.test(t)).map(t=>t.slice(0,320)))]
}
function plain(text){
  return text.replace(/([\\\x60*_{}[\]()<>!|#~])/g,'\\$1')
}
function renderWeb(task,page){
  const where=plain(page.host)+' · '+(task.work?'Browser kerja':'Chrome')
  if(task.kind==='open')return 'Tab **'+plain(page.host)+'** aktif di Chrome.'
  const lines=clean(page.lines||[])
  if(!lines.length)throw Error('Belum ada teks yang bisa dibaca. Pastikan halaman sudah dimuat dan teksnya terlihat.')
  let title='Ringkasan',rows=[]
  if(task.kind==='tasks'){
    title='Tugas dan tenggat yang terlihat'
    for(const [i,text] of lines.entries()){
      if(!taskLine.test(text))continue
      if(text.length<24&&lines[i+1]&&dateLine.test(lines[i+1])&&i>0)rows.push(lines[i-1])
      rows.push(text)
      if(dateLine.test(lines[i+1]||''))rows.push(lines[i+1])
    }
    if(!rows.length)return 'Belum terlihat penanda tugas atau tenggat di **'+where+'**. Coba buka daftar tugas atau gulir halaman, lalu cek lagi.'
  }else if(task.kind==='find'){
    title='Hasil pencarian'
    rows=lines.filter(t=>t.toLowerCase().includes(task.query.toLowerCase()))
    if(!rows.length)return 'Kata tersebut tidak terlihat di **'+where+'**.'
  }else{
    // Extractive summary. Keep complete sentences in page order and drop repeated navigation.
    const prose=lines.filter(t=>t.length>=36&&/[\p{L}]{3}/u.test(t))
    rows=(prose.length?prose:lines.filter(t=>t.length>=8)).slice(0,5)
    if(!rows.length)rows=lines.slice(0,3)
  }
  return '**'+title+'** · '+where+'\n\n'+[...new Set(rows)].slice(0,10).map(t=>'- '+plain(t)).join('\n')
}
const issues={
  ambiguous:'Ada beberapa tab Chrome yang cocok. Aktifkan satu tab tujuan lalu coba lagi.',
  private:'Halaman ini tidak tersedia untuk pembacaan otomatis. Pilih halaman HTTPS biasa yang sudah terbuka.',
  manual:'Chrome belum dapat tampil di depan. Aktifkan jendelanya dan coba lagi.',
  changed:'Tab Chrome berubah saat diperiksa. Pembacaan dihentikan.',
  missing:'Tab belum ditemukan. Buka situs atau aktifkan tab yang dimaksud lalu coba lagi.',
  mismatch:'Alamat tab tidak sesuai dengan situs yang diminta. Tidak ada isi halaman yang dibaca.'
}
async function runWeb(task,ctx){
  const {activity,indicatorReady,signal,shell,browser,workspace,revealBrowser,inspect=chromePage,open=openWeb,smart,valid,outcome}=ctx
  const check=()=>{signal.throwIfAborted();if(valid&&!valid())throw Error(issues.changed)}
  check()
  if(task.batch){
    const pages=[]
    for(const entry of task.batch){
      check()
      activity('Tab '+(pages.length+1)+'/'+task.batch.length+' · '+entry.host,'browser',entry.work?'Browser kerja':'Chrome')
      try{pages.push(await runWeb(entry,ctx))}
      catch(e){
        check()
        if(e.message===issues.changed)throw e
        pages.push('**'+plain(entry.host)+'** · Halaman tidak bisa dibaca. Periksa tab dan akses halaman.')
      }
    }
    check()
    return pages.join('\n\n---\n\n')
  }
  if(task.error)throw Error(task.error)
  const label=task.work?'Browser kerja':'Chrome'
  const announce=text=>activity(text,'browser',label)
  signal.throwIfAborted()
  announce(task.host?'Mencari tab '+task.host:'Memeriksa tab aktif')
  await indicatorReady?.()
  signal.throwIfAborted()
  if(task.work){
    await revealBrowser()
    check()
    if(task.host)browser.panels.select(workspace,task.host,task.path)
    signal.throwIfAborted()
    const page=await browser.visibleText(workspace,task)
    signal.throwIfAborted()
    check()
    if(!page)throw Error('Pilih tab yang sesuai dan pastikan halaman biasa sudah dimuat di Browser kerja.')
    return renderWeb(task,page)
  }
  const locate=async()=>{check();const result=await inspect(task,signal,host=>announce('Membaca '+host));check();return result}
  let result=await locate()
  signal.throwIfAborted()
  // A named tab may still be rendering. Never repeat an open, focus a different
  // domain, retry a private page, or silently switch browser profiles.
  if(smart&&task.host&&task.read&&result.state==='missing'){
    announce('Memeriksa ulang tab '+task.host)
    await delay(350,undefined,{signal})
    if(valid&&!valid())throw Error(issues.changed)
    result=await locate()
    signal.throwIfAborted()
    await outcome?.('retry',result.state==='read'&&result.host===task.host)
  }
  if(result.state==='missing'&&task.allowOpen&&task.url){
    announce('Membuka '+task.host)
    await open(shell,task.url,true)
    for(let i=0;i<6&&result.state==='missing';i++){
      await delay(350,undefined,{signal})
      result=await locate()
    }
  }
  signal.throwIfAborted()
  if(result.state!==(task.read?'read':'page'))throw Error(issues[result.state]||'Tab Chrome belum dapat diverifikasi.')
  if(!result.host||task.host&&result.host!==task.host)throw Error(issues.mismatch)
  return renderWeb(task,result)
}
module.exports={webIntent,runWeb,renderWeb}
