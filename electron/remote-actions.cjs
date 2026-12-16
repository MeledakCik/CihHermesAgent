const {probe,focusChromeSite}=require('./private-session.cjs')
const {webAddress}=require('./browser-panel.cjs')
const {tidy}=require('./phrasing.cjs')
const {openApps,bringForward}=require('./native-control.cjs')
const known='(?:google )?chrome|(?:ms|microsoft )?edge|firefox|vs code|visual studio code|notepad|word|excel|powerpoint|spotify|discord|figma|explorer|file explorer|paint|kalkulator|calculator|whatsapp|telegram|zoom|(?:microsoft )?teams|vlc|obs studio|blender|photoshop|canva|android studio|pengaturan|settings|cik hermes'

// Only explicit user commands reach this path. Recipes never get a focus or navigation primitive.
function parseRemote(prompt){
  const text=tidy(prompt)
  if(/^(?:(?:cek|lihat|periksa|tampilkan|kasih tahu)\s+)?(?:(?:saya|aku|gue|gw)\s+(?:(?:lagi|sedang|sekarang)\s+)?(?:ngapain|melakukan apa|buka apa|buka aplikasi apa)|aktivitas (?:saya|aku|komputer|laptop|desktop)|(?:aplikasi|jendela) (?:apa )?yang (?:sedang )?(?:aktif|saya buka|aku buka)|apa yang (?:sedang |lagi )?(?:aku|saya) lakukan)(?: sekarang| saat ini)?[.?!]*$/i.test(text))return {op:'activity'}
  if(/^(?:buka|tampilkan)\s+(?:terminal|powershell|cmd)(?: proyek)?[.?!]?$/i.test(text))return {op:'terminal',shell:/\bcmd\b/i.test(text)?'cmd':'powershell'}
  if(/^(?:lihat|daftar|tampilkan|cek)\s+(?:aplikasi|jendela)(?: yang)?(?: aktif| terbuka| berjalan)?[.?!]?$/i.test(text))return {op:'apps'}
  if(/^(?:(?:lihat|cek|tampilkan) )?(?:apa (?:aja|saja) )?(?:aplikasi|jendela)(?: apa (?:aja|saja))? (?:yang )?(?:(?:lagi|sedang|sudah|udah) )?(?:terbuka|kebuka|dibuka|berjalan|jalan)(?: sekarang)?[.?!]*$/i.test(text)&&/\bapa\b|^(?:lihat|cek|tampilkan)/i.test(text))return {op:'apps'}
  const direct=new RegExp('^(?:fokus(?:kan)?|pindah|aktifkan)(?: ke)? ('+known+')[.!?]?$','i').exec(text)
  if(direct)return {op:'focus',target:direct[1]}
  const buttons=/^(?:cek|lihat|daftar|tampilkan) tombol (?:di )?(?:aplikasi|jendela) ([\p{L}0-9 ._-]{1,60})$/iu.exec(text)
  if(buttons)return {op:'buttons',target:buttons[1].trim().replace(/\.exe$/i,'')}
  const match=/^(?:fokus(?:kan)?|aktifkan|pindah ke)\s+(?:aplikasi|jendela)\s+([\p{L}0-9 ._-]{1,60})$/iu.exec(text)
  if(match)return {op:'focus',target:match[1].trim().replace(/\.exe$/i,'')}
  const chromeTab=/^(?:pilih|fokuskan|aktifkan|buka|pindah ke|tampilkan)\s+tab\s+(?:https:\/\/)?((?:[a-z\d-]+\.)+[a-z\d-]+(?::\d{1,5})?)\/?\s+di\s+(?:google\s+)?chrome(?: yang (?:sudah|udah) (?:terbuka|kebuka))?[.?!]?$/i.exec(text)
  if(chromeTab)return {op:'chromeSite',target:chromeTab[1].toLowerCase()}
  if(/^(?:buka |buat )?tab baru(?: di browser kerja)?[.!]?$/i.test(text))return {op:'new'}
  if(/^(?:buka|tampilkan) browser kerja[.!]?$/i.test(text))return {op:'show'}
  if(/^(?:lihat|cek|daftar|tampilkan)\s+tab(?: yang)?(?: aktif| terbuka)?(?: (?:di )?browser kerja)?[.!?]?$/i.test(text))return {op:'list'}
  const tab=/^(?:pilih|aktifkan|buka|pindah ke)\s+tab\s+([\w.-]+(?::\d{1,5})?)(?: di browser kerja)?$/i.exec(text)
  if(tab&&tab[1].toLowerCase()!=='baru')return {op:'select',target:tab[1]}
  const move=/^(?:scroll|gulir)\s+(?:ke\s+)?(atas|bawah|awal|akhir)(?: (?:sedikit|dikit))?(?: (?:di )?browser kerja)?[.!]?$/i.exec(text)
  if(move)return {op:'scroll',target:move[1].toLowerCase()}
  const nav=/^(kembali|maju|muat ulang|refresh|reload)(?: halaman)? (?:di )?browser kerja[.!]?$/i.exec(text)
  if(nav)return {op:{kembali:'back',maju:'forward','muat ulang':'reload',refresh:'reload',reload:'reload'}[nav[1].toLowerCase()]}
  return null
}
async function runRemote(action,{browser,workspace,signal,activity,check=probe,update,indicatorReady}){
  signal.throwIfAborted()
  if(action.op==='chromeSite'){
    activity('Memilih tab '+action.target,'browser','Chrome')
    await indicatorReady?.()
    await focusChromeSite(action.target,signal,check)
    return 'Tab '+action.target+' aktif di Chrome.'
  }
  if(action.op==='activity'){
    activity('Memeriksa aplikasi yang terlihat','desktop')
    const raw=await check({kind:'app',address:''},'activity',signal)
    signal.throwIfAborted()
    let data
    try{data=JSON.parse(raw)}catch{/* basic list below */}
    const names=new Map([['code','Visual Studio Code'],['chrome','Google Chrome'],['msedge','Microsoft Edge'],['cikharmes agent','Cik Hermes'],['windowsterminal','Windows Terminal'],['winword','Word']])
    const label=value=>typeof value==='string'&&/^[\p{L}\d ._-]{1,60}$/u.test(value)?names.get(value.toLowerCase())||value:''
    const active=label(data?.active)
    if(!active)return 'Fokus Windows belum terbaca.\n\n'+await runRemote({op:'apps'},{browser,workspace,signal,activity,check})
    const other=Array.isArray(data.others)?[...new Set(data.others.map(label).filter(t=>t&&t!==active))].slice(0,4):[]
    const tab=browser?.panels?.list(workspace).find(t=>t.active&&!t.error)
    const domain=typeof data.host==='string'&&/^[a-z0-9.-]{1,180}$/i.test(data.host)?data.host:''
    const lines=['Saat dicek, **'+active+'** sedang aktif'+(domain?' di **'+domain+'**':'')+'.']
    if(tab?.host)lines.push('Tab yang dipilih di Browser kerja mengarah ke **'+tab.host+'**.')
    if(other.length)lines.push('Jendela lain yang terlihat di desktop termasuk '+other.join(', ')+'.')
    lines.push('Ini hanya cuplikan jendela saat ini. Aktivitas sebelumnya tidak direkam.')
    return lines.join('\n\n')
  }
  if(['apps','focus','buttons'].includes(action.op)){
    activity('Memeriksa jendela Windows','desktop')
    if(check===probe&&action.op==='apps'){
      const open=await openApps(signal)
      return open.length?'Aplikasi yang terbuka\n\n'+open.slice().sort((a,b)=>a.localeCompare(b)).map(s=>'- '+s).join('\n'):'Tidak ada jendela aplikasi yang terdeteksi.'
    }
    if(check===probe&&action.op==='focus'){
      const own={'explorer':'explorer','file explorer':'explorer','edge':'msedge','cik hermes':'CikHarmes Agent','settings':'pengaturan','calculator':'kalkulator'}[action.target.toLowerCase()]
      await indicatorReady?.()
      signal.throwIfAborted()
      return 'Jendela '+await bringForward(own||action.target,signal)+' sekarang di depan.'
    }
    const raw=await check({kind:'app',address:''},'list',signal)
    signal.throwIfAborted()
    let list
    try{list=JSON.parse(raw)}catch{}
    if(!Array.isArray(list))throw Error('Daftar jendela Windows tidak tersedia.')
    const apps=list.filter(a=>/^\d+-\d+$/.test(a.key)&&/^[\p{L}0-9 ._-]{1,60}$/u.test(a.label))
    if(action.op==='apps')return apps.length?'Jendela aktif di perangkat\n\n'+[...new Set(apps.map(a=>a.label))].sort().map(s=>'- '+s).join('\n'):'Tidak ada jendela aplikasi yang terdeteksi.'
    const name=action.target.toLowerCase()
    const aliases=new Map([['vs code','code'],['visual studio code','code'],['google chrome','chrome'],['edge','msedge']])
    const matches=apps.filter(a=>a.label.toLowerCase()===(aliases.get(name)||name))
    if(matches.length!==1)throw Error('Pilih satu aplikasi yang sedang terbuka. Ketik “daftar aplikasi” untuk melihat nama proses.')
    if(action.op==='buttons'){
      activity('Memeriksa tombol aplikasi','desktop',matches[0].label)
      const response=await check({kind:'running',address:matches[0].key},'buttons',signal)
      signal.throwIfAborted()
      let labels
      try{labels=JSON.parse(response)}catch{}
      if(!Array.isArray(labels)||!labels.length)throw Error('Tombol tidak terbaca. Pastikan satu jendela aplikasi terbuka dan tidak menampilkan formulir privat.')
      update({kind:'desktop',title:matches[0].label,info:'Tombol Windows yang terlihat',detail:labels.slice(0,24).join('\n')})
      return 'Terlihat '+labels.length+' tombol pada jendela aplikasi yang dipilih.'
    }
    activity('Mengaktifkan jendela '+matches[0].label,'desktop',matches[0].label)
    await indicatorReady?.()
    signal.throwIfAborted()
    const result=await check({kind:'running',address:matches[0].key},'focus',signal)
    signal.throwIfAborted()
    if(result!=='focused')throw Error('Windows belum mengizinkan perpindahan jendela atau ada beberapa jendela yang cocok.')
    return 'Jendela '+matches[0].label+' sudah difokuskan.'
  }
  activity('Menavigasi Browser kerja','browser')
  if(action.op==='list'){
    const tabs=browser.panels.list(workspace)
    if(!tabs.length)return 'Belum ada tab di panel Browser kerja. Ketik “buka” diikuti alamat situs.'
    return '**Tab Browser kerja**\n\n'+tabs.map(t=>t.number+'. '+(t.host||'Halaman belum siap')+(t.active?' · aktif':'')+(t.error?' · gagal dimuat':'')).join('\n')+'\n\nKetik “pilih tab” diikuti nomor untuk berpindah.'
  }
  if(action.op==='select'){
    const host=browser.panels.select(workspace,action.target)
    return 'Tab '+host+' aktif di Browser kerja.'
  }
  const wc=browser.current(workspace)
  if(!wc||wc.isDestroyed()||!webAddress(wc.getURL()))throw Error('Pilih halaman di Browser kerja terlebih dahulu.')
  if(action.op==='scroll'){
    const code={atas:'scrollBy(0,-innerHeight*0.8)',bawah:'scrollBy(0,innerHeight*0.8)',awal:'scrollTo(0,0)',akhir:'scrollTo(0,document.documentElement.scrollHeight)'}[action.target]
    if(!code)throw Error('Arah gulir tidak valid.')
    const moved=await wc.executeJavaScriptInIsolatedWorld(1001,[{code:'(()=>{const start=scrollY;'+code+';return new Promise(ok=>setTimeout(()=>ok(scrollY!==start),350))})()'}])
    return moved?'Halaman digulir ke '+action.target+'.':'Posisi halaman tidak berubah. Area ini mungkin sudah mencapai batas gulir.'
  }
  const history=wc.navigationHistory
  if(action.op==='back'&&history.canGoBack())history.goBack()
  else if(action.op==='forward'&&history.canGoForward())history.goForward()
  else if(action.op==='reload')wc.reload()
  else throw Error('Riwayat navigasi untuk arah ini kosong.')
  return 'Navigasi dijalankan di Browser kerja.'
}
module.exports={parseRemote,runRemote}
