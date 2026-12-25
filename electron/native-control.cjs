const path=require('node:path')
const {lead,trailing}=require('./phrasing.cjs')
const {spawn}=require('node:child_process')
const {createInterface}=require('node:readline')
const {split,quoteError}=require('./command-parts.cjs')
const {focusChromeSite}=require('./private-session.cjs')
const {setTimeout:delay}=require('node:timers/promises')
const bin=name=>path.join(__dirname.replace(/app\.asar(?=[\\/]|$)/,'app.asar.unpacked'),'native',name+'.exe')
const aliases=new Map([['google chrome','chrome'],['vs code','Code'],['visual studio code','Code'],['microsoft word','WINWORD'],['word','WINWORD'],['kalkulator','CalculatorApp'],['paint','mspaint'],['excel','EXCEL'],['microsoft excel','EXCEL'],['powerpoint','POWERPNT'],['calculator','CalculatorApp']])
const unquote=s=>s?.trim().replace(/^["“](.*)["”]$/u,'$1')||''
const help='Coba “lihat kontrol di Chrome”, “klik tombol Detail di Chrome”, atau “ketik "Halo" di kolom Catatan di Chrome”.'
function destination(raw){
  const parts=/^(?:(?:aplikasi|jendela|app)\s+)?([\p{L}\d _.-]{1,64}?)(?:\s+#(\d{1,12}))?(?:\s+(?:pada|situs|di)\s+([a-z\d.-]+(?::\d{1,5})?))?$/iu.exec(trailing(raw))
  if(!parts)return null
  const name=parts[1].trim().toLowerCase().replace(/\s+(?:yang )?(?:(?:sudah|udah) )?(?:terbuka|kebuka|aktif)$/,'').replace(/\.exe$/,'')
  const app=aliases.get(name)||name
  if(!app||parts[2]&&Number(parts[2])===0||parts[3]&&app!=='chrome')return null
  return {app,hwnd:Number(parts[2])||0,host:parts[3]?.toLowerCase()||''}
}
// “Centang X” and “pilih X” are clicks, “isi kolom K dengan V” is typing. “Pilih” is also everyday speech,
// so it only counts when a window is named in so many words.
function plain(text){
  const q=lead(text)
  const fill=/^isi(?:kan)?\s+(kolom|kotak|field)\s+(.{1,96}?)\s+(?:dengan|pakai|pake)\s+(.+)\s+(?:di|pada)\s+(.{1,155})$/i.exec(q)
  if(fill)return 'ketik '+(/^["“]/.test(fill[3])?fill[3]:fill[3].includes('"')?fill[3]:'"'+fill[3]+'"')+' di '+fill[1]+' '+fill[2]+' di '+fill[4]
  if(/^centang\s+.+\s(?:di|pada)\s/i.test(q)||/^pilih\s+(?!tab\b).+\s(?:di|pada)\s+(?:(?:aplikasi|jendela|app)\s+\S|(?:google )?chrome\b)/i.test(q))return q.replace(/^\S+/,'klik')
  return q
}
function nativeIntent(text){
  const q=plain(text)
  const point=/^(?:tunjukkan|temukan|sorot|tandai)\s+(tombol|kolom)\s+(.{1,96}?)\s+di\s+(.{1,155}?)\s*[.?!]?$/i.exec(q)
  if(point){
    const dest=destination(point[3])
    const label=unquote(point[2])
    if(!dest||!label||/[\p{Cc}\p{Cf}]|sandi|password|token|otp|passcode|kredensial/iu.test(label))return {error:help}
    return {...dest,action:'list',highlight:point[1].toLowerCase()==='tombol'?'click':'type',label,content:''}
  }
  const move=/^(?:gulir|scroll)\s+(?:ke\s+)?(atas|bawah)\s+di\s+(.{1,155}?)\s*[.?!]?$/i.exec(q)
  const tab=/^(?:pilih|aktifkan|pindah ke|buka)\s+tab\s+([1-9]\d?)\s+di\s+((?:google )?chrome(?: #\d+)?)\s*[.?!]?$/i.exec(q)
  if(tab||move&&!/^browser kerja$/i.test(move[2])){
    const match=tab||move
    const dest=destination(match[2])
    return dest?{...dest,action:tab?'tab':'scroll',content:'',label:match[1].toLowerCase()}:{error:help}
  }
  if(!/^(?:klik|tekan|ketik(?:kan)?|tulis(?:kan)?|isi|lihat|cek|tampilkan|daftar)\s/i.test(q))return null
  const typing=/^ketik(?:kan)?\s/i.test(q)||/^(?:isi|tulis(?:kan)?)\s/i.test(q)&&(/^(?:isi|tulis(?:kan)?)\s+["“]/i.test(q)||/\b(?:kolom|kotak|field|chrome|notepad|aplikasi|jendela|vs code|word)\b/i.test(q))
  if(!typing&&(/^(?:isi|tulis(?:kan)?)\s/i.test(q)||/\b(?:browser kerja|halaman ini|tab aktif)[.?!]?$/i.test(q)))return null
  if(q.length>2400||/[\r\n]/.test(q))return typing||/^(?:klik|tekan)\s/i.test(q)?{error:help}:null
  if(!split(q))return {error:quoteError}
  let action,label='',content='',target
  const list=/^(?:lihat|cek|tampilkan|daftar)\s+(?:kontrol|kolom|tombol)\s+(?:di\s+)?(.+?)\s*[?!]?$/i.exec(q)
  const click=/^(?:klik|tekan)\s+(?:tombol\s+)?(.+)\s+(?:di|pada)\s+((?:(?:aplikasi|jendela|app) )?(?:google )?chrome(?: #\d+)?(?: (?:pada|situs|di) [\w.:-]+)?|.+)$/i.exec(q)
  const fill=/^(?:ketik(?:kan)?|tulis(?:kan)?)\s+("[^"]+"|“[^”]+”|.+?)\s+(?:di|ke|pada)\s+(?:(?:kolom|kotak|field)\s+(.+?)\s+(?:di|pada)\s+)?(.+)$/i.exec(q)
  const reverse=/^(?:ketik(?:kan)?|tulis(?:kan)?|isi)\s+(?:di\s+)?(?:(?:kolom|kotak|field)\s+(.{1,96}?)\s+di\s+)?([^"“”]{1,200}?)\s*:\s+(.+)$/i.exec(q)
  if(list&&!/^(?:halaman ini|tab aktif)$/i.test(list[1])){
    action='list';target=list[1]
  }else if(click){
    action='click';label=unquote(click[1]);target=click[2]
    const split=/^(.*) (?:di|pada) ((?:google )?chrome(?: #\d+)?)$/i.exec(label)
    if(split){label=unquote(split[1]);target=split[2]+' situs '+target}
  }else if(reverse){
    action='type';label=unquote(reverse[1]);content=unquote(reverse[3]);target=reverse[2]
  }else if(fill){
    action='type';label=unquote(fill[2]);content=unquote(fill[1]);target=fill[3]
  }else if(typing||/^(?:klik|tekan)\s.*\b(?:aplikasi|chrome|notepad)\b/i.test(q))return {error:help}
  else return null
  const dest=destination(target.replace(/[.?!]$/,''))
  if(!dest||label.length>96||content.length>2000||/[\p{Cc}\p{Cf}]/u.test(content+label)||action==='type'&&!content.trim())return {error:help}
  if(/\b(?:password|sandi|otp|pin|api[_ -]?key|bearer|token|secret|private key|cvv|verification code)\b|sk-[a-z0-9_-]{12,}/i.test(label+' '+content+' '+dest.app))return {error:'Gunakan Sesi privat untuk data autentikasi.'}
  return {...dest,action,content,label}
}
// “Buka notepad lalu ketik halo”: a step without an app belongs to the app named before it, or after it.
function stepIn(text,app){
  const q=lead(text),typing=/^(?:ketik(?:kan)?|tulis(?:kan)?)\s/i.test(q)
  const press=/^(?:centang|pilih)\s+(?!tab\b)/i.test(q)?q.replace(/^\S+/,'klik'):q
  const own=nativeIntent(press),known=destination(app)
  if(!known||!/^(?:klik|tekan|ketik(?:kan)?|tulis(?:kan)?|gulir|scroll|isi(?:kan)?\s+(?:kolom|kotak|field))\s/i.test(press))return own
  if(own&&!own.error&&(!typing||own.app===known.app||own.label))return own
  if(own?.error&&/Sesi privat/.test(own.error))return own
  const body=trailing(press).replace(/[.?!]$/,'')
  const content=/^(?:ketik(?:kan)?|tulis(?:kan)?)\s+([^"“”]+)$/i.exec(body)
  return nativeIntent((content&&!/\s(?:kolom|kotak|field)\s/i.test(body)?'ketik "'+content[1]+'"':body)+' di '+app)
}
const errors={
  foreground:'Jendela belum bisa ditampilkan di depan. Aktifkan jendelanya, lalu coba lagi.',
  tab:'Tab tidak ditemukan. Pilih nomor tab yang terlihat dari kiri.',
  missing:'Jendela belum ditemukan. Buka jendelanya dan pastikan tidak diminimalkan.',
  page:'Tab Chrome belum terbaca. Aktifkan tab HTTPS atau localhost yang dituju. Pastikan halaman siap dan tanpa bingkai tambahan.',
  frames:'Ada beberapa dokumen di jendela Chrome. Tutup panel atau dialog tambahan agar targetnya jelas.',
  private:'Halaman privat. Gunakan Sesi privat untuk autentikasi.',
  blocked:'Aplikasi ini tidak tersedia untuk kontrol langsung.',
  changed:'Jendela, tab, atau kontrol berubah. Periksa kembali target sebelum melanjutkan.',
  control:'Kontrol belum terlihat atau tidak mendukung aksesibilitas. Coba “lihat kontrol di Chrome” atau sebutkan aplikasi tujuan.',
  unsafe:'Tombol itu termasuk yang berisiko, misalnya hapus, kirim, simpan, atau bayar. Aku tidak menekannya, jadi klik sendiri kalau memang mau.',
  duplicate:'Ada lebih dari satu kontrol yang cocok. Pilih nama kolom yang unik.',
  occupied:'Kolom sudah berisi teks. Isinya tidak diubah.',
  timeout:'Kontrol Windows tidak merespons. Periksa jendela sebelum mencoba lagi.',
  closed:'Kontrol Windows berhenti. Periksa jendela tujuan.',
  unsupported:'Kontrol ini memerlukan Cik Hermes untuk Windows.'
}
function connect(query,signal){
  signal.throwIfAborted()
  const child=spawn(bin('CikControls'),[],{stdio:['pipe','pipe','ignore'],windowsHide:true})
  const lines=createInterface({input:child.stdout,crlfDelay:Infinity})[Symbol.asyncIterator]()
  const cancel=()=>{if(child.exitCode===null)child.kill()}
  const close=()=>{signal.removeEventListener('abort',cancel);child.stdin.end();cancel()}
  signal.addEventListener('abort',cancel,{once:true})
  child.on('error',cancel)
  child.stdin.on('error',()=>{})
  async function exchange(input,ms=9000){
    signal.throwIfAborted()
    const timer=setTimeout(cancel,ms)
    try{
      child.stdin.write(JSON.stringify(input)+'\n')
      const {value,done}=await lines.next()
      signal.throwIfAborted()
      if(done||!value)return {error:child.killed?'timeout':'closed'}
      return JSON.parse(value)
    }finally{clearTimeout(timer)}
  }
  return {inspect:()=>exchange(query),apply:text=>exchange(text),close}
}
function message(code){return errors[code]||errors.closed}
async function chromePage({host='',path='',read},signal,announce){
  if(process.platform!=='win32')throw Error(errors.unsupported)
  const channel=connect({app:'chrome',action:'web',host,label:path},signal)
  try{
    const result=await channel.inspect()
    signal.throwIfAborted()
    if(result.error)throw Error(message(result.error))
    if(result.state!=='page'||!read)return result
    if(host&&host!==result.host)return {state:'changed'}
    announce(result.host)
    signal.throwIfAborted()
    const data=await channel.apply('read')
    signal.throwIfAborted()
    if(data.error)throw Error(message(data.error))
    return data.host&&data.host!==result.host?{state:'changed'}:data
  }finally{channel.close()}
}
async function focusDashboard(signal){
  if(process.platform!=='win32')return {state:'unavailable'}
  const channel=connect({app:'chrome',action:'dashboard'},signal)
  try {
    const response=await channel.inspect()
    signal.throwIfAborted()
    if(response.error==='changed')return {state:'changed'}
    return response.state?response:{state:'unavailable'}
  }finally{channel.close()}
}
// The open apps by the name people know, and bringing one of them to the front.
async function openApps(signal,link=connect){
  const channel=link({app:'',action:'apps'},signal)
  try{const result=await channel.inspect();signal.throwIfAborted();if(!Array.isArray(result.apps))throw Error('Daftar jendela Windows tidak tersedia.');return result.apps}finally{channel.close()}
}
async function bringForward(name,signal,link=connect){
  const channel=link({app:destination(name)?.app||name,action:'front'},signal)
  try{const result=await channel.inspect();signal.throwIfAborted();if(result.error)throw Error(result.error==='missing'?'Aplikasi '+name+' belum terbuka. Ketik “buka '+name+'” untuk membukanya.':message(result.error));return result.label}finally{channel.close()}
}
async function runNative(intent,ctx){
  const {agent,signal,activity,update,ask,outcome,fixture}=ctx
  if(intent.error)throw Error(intent.error)
  const {app,host,hwnd,action,label,content}=intent
  const chrome=app==='chrome'
  const target=chrome?'Chrome':app
  if(process.platform!=='win32')throw Error(errors.unsupported)
  if(action!=='list'&&!agent)throw Error('Pilih mode Agent untuk klik dan mengetik.')
  const metric=action==='list'?'controls':(chrome?'chrome':'windows')+action[0].toUpperCase()+action.slice(1)
  const query={app,hwnd,host,action,label,...(fixture?{fixturePid:fixture.pid,fixtureUrl:fixture.url}: {})}
  let channel,sent=false,riskApproved=false
  // A window that has just opened is replaced once more while the app starts.
  if(intent.opening)await delay(1500,undefined,{signal})
  try{
    if(chrome&&host&&!hwnd&&!fixture&&host.includes('.')&&!/^127\./.test(host)){
      activity('Memilih tab '+host,'browser','Chrome')
      await ctx.indicatorReady?.()
      await focusChromeSite(host,signal,ctx.check)
    }
    activity('Memeriksa kontrol di '+target,'desktop',target)
    let info
    // An app that was opened a moment ago may still be drawing its window.
    for(let i=0;i<(fixture||intent.opening?14:3);i++){
      signal.throwIfAborted()
      channel=(ctx.connect||connect)(query,signal)
      info=await channel.inspect()
      if(fixture&&process.env.CIKHARMES_TEST_NATIVE==='diagnose')console.log('fixture',info.error||'ready',info.stage||'')
      if(!['missing','page','frames','control'].includes(info.error)&&!(action==='list'&&info.items?.length===0))break
      channel.close()
      await delay(350,undefined,{signal})
    }
    signal.throwIfAborted()
    if(info.selected){await outcome(metric,true);return 'Tab '+label+' sudah aktif di Chrome.'}
    if(info.error==='windows'){
      ctx.halt?.()
      update({kind:'desktop',title:'Pilih jendela '+target,info:'Tambahkan nomor setelah nama aplikasi.',detail:info.windows.map(w=>target+' #'+w.handle+(w.host?'    '+w.host:'')).join('\n')})
      return 'Ada beberapa jendela. Gunakan nomor jendela yang ditampilkan untuk menentukan tujuan.'
    }
    if(info.error&&action==='scroll'&&['control','duplicate'].includes(info.error))throw Error(info.error==='duplicate'?'Ada beberapa area gulir. Pilih jendela dengan satu area gulir.':'Tidak ada area gulir yang dapat dikontrol di jendela ini.')
    if(info.error==='unsafe'){
      const operation={type:'Ketik di “'+label+'”',click:'Klik “'+label+'”',tab:'Aktifkan tab '+label,scroll:'Gulir ke '+label}[action]
      const accepted=await ask({kind:'desktop',title:operation,info:target+(host?' · '+host:'')+'\nTombol ini ditandai berisiko. Periksa target dan dampaknya sebelum melanjutkan.',detail:action==='type'?content:undefined,button:'Konfirmasi sekali'})
      if(!accepted){ctx.halt?.();return 'Tindakan berisiko dibatalkan.'}
      channel.close()
      channel=(ctx.connect||connect)({...query,allowRisky:true},signal)
      info=await channel.inspect()
      signal.throwIfAborted()
      riskApproved=true
    }
    if(info.error)throw Error(message(info.error))
    if(ctx.targets&&action!=='tab'){
      const prior=ctx.targets.get(app)
      if(!info.stamp||prior&&info.stamp!==prior)throw Error(errors.changed)
      ctx.targets.set(app,info.stamp)
    }
    const title=target+' #'+info.handle+(info.host?' · '+info.host:'')
    if(action==='list'){
      if(!info.items?.length)throw Error(errors.control)
      const dest=target+' #'+info.handle+(info.host?' situs '+info.host:'')
      const controls=info.items.map(({kind,label,unique:distinct})=>{
        const draft=(kind==='type'?'Ketik "" di kolom ':'Klik tombol ')+'“'+label+'” di '+dest
        const parsed=nativeIntent(kind==='type'?draft.replace('""','"X"'):draft)
        const unique=distinct!==false&&info.items.filter(x=>x.kind===kind&&x.label.toLowerCase()===label.toLowerCase()).length===1
        const valid=unique&&parsed?.action===kind&&parsed.app===app&&parsed.hwnd===info.handle&&parsed.label===label&&parsed.host===(info.host||'')
        return {kind,label,draft:valid?draft:''}
      })
      if(intent.highlight){
        const found=info.items.filter(x=>x.kind===intent.highlight&&x.label.toLowerCase()===label.toLowerCase())
        if(found.length!==1||found[0].unique===false||!found[0].point){
          ctx.halt?.()
          const choices=controls.filter(x=>x.kind===intent.highlight&&x.draft)
          update({kind:'desktop',title,info:'Target belum unik. Pilih dari kontrol yang tersedia.',controls:choices})
          await outcome(metric,false)
          return found.length?errors.duplicate:'Target tidak ditemukan. '+choices.length+' pilihan tersedia. Tidak ada kontrol yang dijalankan.'
        }
        await ctx.indicatorReady?.()
        signal.throwIfAborted()
        if(ctx.valid&&!ctx.valid())throw Error(errors.changed)
        activity('Menyorot '+(intent.highlight==='type'?'kolom':'tombol')+' di '+target,'desktop',target)
        ctx.point?.({...found[0].point,preview:true},true)
        await delay(1450,undefined,{signal})
        await outcome(metric,true)
        return 'Target ditandai di '+target+'. Tidak ada klik atau ketikan.'
      }
      update({kind:'desktop',title,info:'Pilih kontrol untuk menyiapkan perintah. Tinjau sebelum menjalankan.',controls})
      await outcome(metric,true)
      return 'Terlihat '+info.items.length+' kontrol. Pilih tombol atau kolom, lalu kirim perintahnya.'
    }
    if(!info.review)throw Error(errors.changed)
    const type=action==='type'
    activity('Meninjau target di '+target,'desktop',target)
    const operation={type:'Ketik di “'+info.label+'”',click:'Klik “'+info.label+'”',tab:'Aktifkan tab '+label+' · '+info.label,scroll:'Gulir ke '+label}
    const accepted=riskApproved||ctx.fullAccess||await ask({kind:'desktop',title:operation[action],info:title+(type?'\nTanpa menekan Enter.':action==='tab'?'\nDomain di atas adalah tab asal.':''),detail:type?content:undefined,button:{type:'Ketik sekali',click:'Klik sekali',tab:'Pilih tab',scroll:'Gulir sekali'}[action]})
    if(!accepted){ctx.halt?.();return 'Tindakan dibatalkan.'}
    await ctx.indicatorReady?.()
    signal.throwIfAborted()
    activity(({type:'Mengetik di ',click:'Mengklik di ',tab:'Memilih tab ',scroll:'Menggulir di '})[action]+target,'desktop',target)
    if(info.point)ctx.point?.(info.point,true)
    sent=true
    const result=await channel.apply(type?content:action)
    signal.throwIfAborted()
    if(fixture&&process.env.CIKHARMES_TEST_NATIVE==='diagnose'&&result.error)console.log('fixture apply',result.error,result.stage||'')
    if(!result.sent)throw Error(message(result.error))
    const verified=result.verified===true
    await outcome(metric,verified)
    if(!verified){ctx.halt?.();return 'Tindakan sudah dilakukan sekali di '+target+', tapi perubahannya tidak terlihat di layar. Jadi tidak kuulang, cek dulu hasilnya.'}
    if(action==='tab'){ctx.targets?.delete(app);return 'Tab '+label+' aktif di Chrome.'}
    if(action==='scroll')return 'Posisi gulir di '+target+' berubah ke '+label+'.'
    return type?'Teks terverifikasi di '+target+'. Enter tidak ditekan.':'Klik dilakukan sekali di '+target+'. Perubahan tampilan terverifikasi.'
  }catch(error){
    if(!signal.aborted)await outcome(metric,false)
    if(sent&&/tidak merespons|berhenti/.test(error.message))throw Error('Hasil belum terverifikasi. Periksa target sebelum mengulang tindakan.')
    throw error
  }finally{channel?.close()}
}
module.exports={connect,destination,openApps,bringForward,nativeIntent,stepIn,runNative,bin,focusDashboard,chromePage}
