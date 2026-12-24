// Tools modeled on the tool set of NousResearch hermes-agent (MIT License, Copyright (c) 2025 Nous Research,
// https://github.com/NousResearch/hermes-agent/tree/main/tools): process_manage, execute_code, session_search,
// skills_list / skill_view, text_to_speech and image reading. Written fresh for Cik Hermes; no code was copied.
// Everything runs on this laptop. What a tool returns is read by the chosen model, which may be online.
const fs=require('node:fs/promises')
const path=require('node:path')
const {spawn}=require('node:child_process')
const {cleanLine}=require('./agent-terminal.cjs')

const masked=text=>String(text).split(/\r?\n/).map(cleanLine).join('\n')
const powershellPath=()=>path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')
// Runs one fixed script. The input travels as base64 JSON on stdin, so nothing a person or model writes becomes code.
function powershell(script,input,{signal,timeout=30000}={}){
  return new Promise((resolve,reject)=>{
    if(process.platform!=='win32')return reject(Error('Tool ini hanya tersedia di Windows.'))
    const head='[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference="Stop"; $q=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadToEnd().Trim())) | ConvertFrom-Json; '
    const child=spawn(powershellPath(),['-NoLogo','-NoProfile','-NonInteractive','-Command',head+script],{windowsHide:true,stdio:['pipe','pipe','pipe']})
    let out='',err='',done=false
    const stop=()=>{try{child.kill()}catch{}}
    const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);fn(value)}
    const timer=setTimeout(()=>{stop();finish(reject,Error('Waktu habis, tool dihentikan.'))},timeout)
    signal?.addEventListener('abort',stop,{once:true})
    child.stdout.on('data',data=>{if(out.length<4e6)out+=data})
    child.stderr.on('data',data=>{if(err.length<20000)err+=data})
    child.on('error',error=>finish(reject,error))
    child.on('close',code=>{
      if(signal?.aborted)return finish(reject,signal.reason||Error('Dihentikan.'))
      if(code!==0)return finish(reject,Error(cleanLine((err.split(/\r?\n/).find(line=>line.trim())||'PowerShell gagal dengan kode '+code+'.').trim()).slice(0,300)))
      try{finish(resolve,out.trim()?JSON.parse(out):null)}catch{finish(reject,Error('Hasil PowerShell tidak terbaca.'))}
    })
    child.stdin.end(Buffer.from(JSON.stringify(input||{})).toString('base64'))
  })
}

// ---- processes (hermes-agent: process_manage) -------------------------------------------------
const listScript=`
$before=@{}; Get-Process | ForEach-Object { $before[$_.Id]=$_.CPU }
Start-Sleep -Milliseconds 1000
$procs=@(Get-Process); $cores=[Environment]::ProcessorCount
$rows=$procs | Group-Object ProcessName | ForEach-Object {
  $g=$_.Group; $d=0
  foreach($p in $g){ if($p.CPU -ne $null -and $before[$p.Id] -ne $null){ $d+=$p.CPU-$before[$p.Id] } }
  [pscustomobject]@{name=$_.Name;count=$g.Count;ram=[math]::Round((($g|Measure-Object WorkingSet64 -Sum).Sum)/1MB);cpu=[math]::Round(100*$d/$cores,1);ids=@($g|Select-Object -First 4 -ExpandProperty Id);app=[bool]($g|Where-Object {$_.MainWindowHandle -ne 0})}
}
$key=if($q.sort -eq 'cpu'){'cpu'}else{'ram'}
$os=Get-CimInstance Win32_OperatingSystem
@{rows=@($rows|Sort-Object $key -Descending|Select-Object -First ([int]$q.top));free=[math]::Round($os.FreePhysicalMemory/1KB);all=[math]::Round($os.TotalVisibleMemorySize/1KB);count=$procs.Count} | ConvertTo-Json -Compress -Depth 4`
const findScript=`
$p=if($q.pid){@(Get-Process -Id ([int]$q.pid) -ErrorAction SilentlyContinue)}else{@(Get-Process -Name $q.name -ErrorAction SilentlyContinue)}
@{rows=@($p|ForEach-Object {@{id=$_.Id;name=$_.ProcessName;parent=[int](Get-CimInstance Win32_Process -Filter ("ProcessId="+$_.Id)).ParentProcessId;app=($_.MainWindowHandle -ne 0)}})} | ConvertTo-Json -Compress -Depth 4`
// Close the window first, as a person would, and only then end the process.
const stopScript=`
$left=@()
foreach($id in $q.ids){ $p=Get-Process -Id $id -ErrorAction SilentlyContinue; if($p -and $p.MainWindowHandle -ne 0){ [void]$p.CloseMainWindow() } }
$end=(Get-Date).AddSeconds(4)
while((Get-Date) -lt $end -and @($q.ids|Where-Object {Get-Process -Id $_ -ErrorAction SilentlyContinue}).Count){ Start-Sleep -Milliseconds 250 }
$forced=0
foreach($id in $q.ids){ $p=Get-Process -Id $id -ErrorAction SilentlyContinue; if($p){ try{ Stop-Process -Id $id -Force; $forced++ }catch{ $left+=$id } } }
Start-Sleep -Milliseconds 300
$alive=@($q.ids|Where-Object {Get-Process -Id $_ -ErrorAction SilentlyContinue})
@{forced=$forced;alive=$alive} | ConvertTo-Json -Compress`
// Windows itself, security software and this app are never stopped from chat.
const essential=new Set(['system','idle','registry','smss','csrss','wininit','winlogon','services','lsass','lsaiso','svchost','fontdrvhost','dwm','explorer','sihost','ctfmon','msmpeng','nissrv','securityhealthservice','securityhealthsystray','memory compression','spoolsv','audiodg','taskhostw','runtimebroker','startmenuexperiencehost','shellexperiencehost','searchhost','textinputhost','wudfhost','conhost','dllhost','lsm','powershell','pwsh'])
const ownApp=name=>/^(?:cik ?h[ae]rmes|electron)$/i.test(name)||name.toLowerCase()===path.parse(process.execPath).name.toLowerCase()

// ---- code (hermes-agent: execute_code) --------------------------------------------------------
// Node's permission model: the code may read and write only the project folder and cannot start programs.
async function runCode(code,{folder,signal,timeout=15000}){
  const major=Number(process.versions.node.split('.')[0]),minor=Number(process.versions.node.split('.')[1])
  if(major<20)throw Error('Versi Node di aplikasi ini belum mendukung sandbox kode.')
  const flag=major>22||major===22&&minor>=13?'--permission':'--experimental-permission'
  const root=await fs.realpath(folder)
  const env={ELECTRON_RUN_AS_NODE:'1',NODE_OPTIONS:'',NO_COLOR:'1',SystemRoot:process.env.SystemRoot||'',TEMP:process.env.TEMP||'',TMP:process.env.TMP||''}
  return new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[flag,'--allow-fs-read='+root,'--allow-fs-write='+root,'--no-warnings','--input-type=commonjs','-e',code],
      {cwd:root,env,windowsHide:true,shell:false,stdio:['ignore','pipe','pipe']})
    let log='',timedOut=false,done=false
    const add=data=>{if(log.length<24000)log+=data}
    const stop=()=>{try{child.kill()}catch{}}
    const timer=setTimeout(()=>{timedOut=true;stop()},timeout)
    signal?.addEventListener('abort',stop,{once:true})
    child.stdout.on('data',add);child.stderr.on('data',add)
    const finish=(fn,value)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);fn(value)}
    child.on('error',error=>finish(reject,error))
    child.on('close',code=>{
      if(signal?.aborted)return finish(reject,signal.reason||Error('Dihentikan.'))
      if(/bad option|is not allowed in NODE_OPTIONS|unknown option/i.test(log)&&code)return finish(reject,Error('Sandbox kode belum didukung oleh versi aplikasi ini.'))
      finish(resolve,{code,timedOut,log})
    })
  })
}

// ---- skills (hermes-agent: skills_list / skill_view) ------------------------------------------
const skillRoots=['.agents/skills','.claude/skills','skills']
function front(text){
  const m=/^---\r?\n([\s\S]*?)\r?\n---/.exec(text),meta={}
  if(m)for(const line of m[1].split(/\r?\n/)){const kv=/^(name|description):\s*(.+)$/.exec(line);if(kv)meta[kv[1]]=kv[2].trim().replace(/^["']|["']$/g,'')}
  const body=m?text.slice(m[0].length):text
  if(!meta.description){
    const lines=body.split(/\r?\n/).map(line=>line.trim())
    meta.description=lines.find(line=>line&&!line.startsWith('#'))||''
  }
  return meta
}
// Skill folders start with a dot, which the file tools keep closed, so these are opened here: only SKILL.md, never through a link.
async function skillFile(folder,root,name){
  if(!/^[\w][\w .-]{0,119}$/.test(name)||/[. ]$/.test(name))throw Error('Nama skill tidak valid.')
  const base=await fs.realpath(folder)
  let current=base
  for(const part of [...root.split('/'),name,'SKILL.md']){
    current=path.join(current,part)
    const stat=await fs.lstat(current)
    if(stat.isSymbolicLink())throw Error('Tautan tidak diikuti.')
  }
  const stat=await fs.stat(current)
  if(!stat.isFile())throw Error('SKILL.md tidak ditemukan.')
  return {full:current,rel:root+'/'+name+'/SKILL.md'}
}
async function skills(folder,readText){
  const found=[]
  for(const root of skillRoots){
    let entries
    try{
      if((await fs.lstat(path.join(folder,root))).isSymbolicLink())continue
      entries=await fs.readdir(path.join(folder,root),{withFileTypes:true})
    }catch{continue}
    for(const entry of entries.filter(entry=>entry.isDirectory()).slice(0,200)){
      try{
        const file=await skillFile(folder,root,entry.name)
        const meta=front(await readText(file.full))
        found.push({name:meta.name||entry.name,folder:entry.name,root,rel:file.rel,description:cleanLine(meta.description).slice(0,200)})
      }catch{}
    }
  }
  return found
}

// ---- reading images (hermes-agent: vision tools, here with the OCR built into Windows) ---------
const ocrScript=`
Add-Type -AssemblyName System.Runtime.WindowsRuntime
[void][Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Graphics.Imaging.BitmapDecoder,Windows.Foundation,ContentType=WindowsRuntime]
[void][Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Foundation,ContentType=WindowsRuntime]
$asTask=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation' + [char]96 + '1' } | Select-Object -First 1
function Wait-It($op,[Type]$type){ $asTask.MakeGenericMethod($type).Invoke($null,@($op)).GetAwaiter().GetResult() }
$engine=[Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if(!$engine){ throw 'OCR Windows tidak tersedia di laptop ini.' }
$stream=New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
$writer=New-Object Windows.Storage.Streams.DataWriter($stream)
$writer.WriteBytes([IO.File]::ReadAllBytes($q.file))
[void](Wait-It ($writer.StoreAsync()) ([uint32])); [void]$writer.DetachStream(); $stream.Seek(0)
$decoder=Wait-It ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
$max=[Windows.Media.Ocr.OcrEngine]::MaxImageDimension
if($decoder.PixelWidth -gt $max -or $decoder.PixelHeight -gt $max){ throw ('Gambar lebih besar dari '+$max+' piksel. Perkecil dulu.') }
$bitmap=Wait-It ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
$result=Wait-It ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
@{lang=$engine.RecognizerLanguage.LanguageTag;width=$decoder.PixelWidth;height=$decoder.PixelHeight;lines=@($result.Lines|ForEach-Object {$_.Text})} | ConvertTo-Json -Compress -Depth 3`

// ---- speech to a file (hermes-agent: text_to_speech) ------------------------------------------
const speakScript=`
Add-Type -AssemblyName System.Speech
$s=New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices=@($s.GetInstalledVoices()|Where-Object {$_.Enabled}|ForEach-Object {$_.VoiceInfo})
$pick=$voices|Where-Object {$_.Culture.Name -like ($q.lang+'*')}|Select-Object -First 1
if($pick){ $s.SelectVoice($pick.Name) }
$s.Rate=[int]$q.rate
$s.SetOutputToWaveFile($q.file)
$s.Speak([string]$q.text)
$name=$s.Voice.Name; $culture=$s.Voice.Culture.Name
$s.Dispose()
@{voice=$name;culture=$culture;matched=[bool]$pick} | ConvertTo-Json -Compress`
async function wavSeconds(file){
  const handle=await fs.open(file,'r')
  try{
    const head=Buffer.alloc(64);await handle.read(head,0,64,0)
    const rate=head.readUInt32LE(28),size=(await handle.stat()).size
    return rate?Math.max(0,(size-44)/rate):0
  }finally{await handle.close()}
}

module.exports=({locate,readText,denied})=>({
  async 'proses.daftar'({urut='ram',jumlah=12},ctx){
    const data=await powershell(listScript,{sort:urut,top:jumlah},{signal:ctx.signal,timeout:30000})
    const rows=data.rows.map(row=>'- '+row.name+(row.count>1?' ('+row.count+' proses)':'')+' · RAM '+row.ram.toLocaleString('id-ID')+' MB · CPU '+String(row.cpu).replace('.',',')+'%'+(row.app?' · ada jendela':'')+' · PID '+row.ids.join(', '))
    return data.count+' proses berjalan · RAM bebas '+(data.free/1024).toFixed(1).replace('.',',')+' dari '+(data.all/1024).toFixed(1).replace('.',',')+' GB\nUrut menurut '+(urut==='cpu'?'CPU (diukur 1 detik)':'RAM')+':\n'+rows.join('\n')
  },
  async 'proses.hentikan'({nama,pid},ctx){
    if(!nama===!pid)throw Error("Isi salah satu: 'nama' program atau 'pid'.")
    const name=nama?.trim().replace(/\.exe$/i,'')
    const {rows}=await powershell(findScript,pid?{pid}:{name},{signal:ctx.signal})
    if(!rows.length)throw Error('Tidak ada proses '+(pid?'dengan PID '+pid:'bernama '+name)+' yang sedang berjalan.')
    const own=new Set([process.pid,process.ppid])
    const refused=rows.filter(row=>essential.has(row.name.toLowerCase())||ownApp(row.name)||own.has(row.id)||own.has(row.parent))
    if(refused.length)throw Error(refused[0].name+' adalah bagian dari Windows, pengaman, atau Cik Hermes sendiri, jadi tidak dihentikan dari chat.')
    if(rows.length>20)throw Error('Ada '+rows.length+' proses dengan nama itu. Sebutkan PID-nya.')
    const list=rows.map(row=>row.name+' (PID '+row.id+')').join(', ')
    if(!await ctx.ask({kind:'terminal',title:'Hentikan program ini?',info:'Jendelanya ditutup dulu. Bila tidak menutup dalam 4 detik, prosesnya dihentikan paksa dan pekerjaan yang belum disimpan bisa hilang.',detail:list,button:'Hentikan'}))return denied('Dibatalkan. Tidak ada proses yang dihentikan.')
    const result=await powershell(stopScript,{ids:rows.map(row=>row.id)},{signal:ctx.signal,timeout:20000})
    const alive=result.alive||[]
    if(alive.length===rows.length)throw Error('Proses tidak mau berhenti. Mungkin butuh hak administrator.')
    return 'Dihentikan: '+rows.filter(row=>!alive.includes(row.id)).map(row=>row.name+' (PID '+row.id+')').join(', ')+(result.forced?'\n'+result.forced+' proses perlu dihentikan paksa.':'\nSemua tertutup dengan normal.')+(alive.length?'\nMasih berjalan: PID '+alive.join(', '):'')
  },
  async 'kode.jalankan'({kode},ctx){
    if(!await ctx.ask({kind:'terminal',title:'Jalankan kode JavaScript ini?',info:'Berjalan di sandbox Node: hanya bisa membaca dan menulis file di '+ctx.folder+', tidak bisa menjalankan program lain. Akses internet tetap ada. Batas 15 detik.',detail:kode,button:'Jalankan sekali'}))return denied('Dibatalkan. Kode tidak dijalankan.')
    const finish=ctx.trace?.start('terminal','Kode JavaScript')
    try{
      const {code,timedOut,log}=await runCode(kode,ctx)
      const text=masked(log.trim()||'Tidak ada keluaran. Pakai console.log untuk menampilkan hasil.').slice(0,12000)
      finish?.(code===0?'ok':'failed',{log:text,code})
      if(timedOut)throw Error('Kode berjalan lebih dari 15 detik dan dihentikan.\n\n'+text.slice(-2000))
      if(code!==0){
        // Only the error itself: the stack and the runtime's own source lines mean nothing to a person.
        const reason=text.split('\n').find(line=>/^\w*Error\b|^\w+Error:|ERR_ACCESS_DENIED/.test(line.trim()))
        const denied=/has been restricted|ERR_ACCESS_DENIED/.test(text)
        throw Error(denied?'Ditolak sandbox: kode hanya boleh membaca dan menulis file di folder proyek dan tidak boleh menjalankan program lain.':'Kode selesai dengan error'+(reason?': '+reason.trim().slice(0,400):' (kode '+code+').'))
      }
      return text
    }catch(error){finish?.('failed',{});throw error}
  },
  async 'chat.cari'({kata,jumlah=8},ctx){
    if(!ctx.chats)throw Error('Riwayat chat tidak tersedia di sini.')
    const needle=kata.trim().toLowerCase(),words=needle.split(/\s+/).filter(word=>word.length>1)
    const hits=[]
    for(const chat of await ctx.chats()){
      for(const message of chat.messages||[]){
        if(typeof message?.text!=='string'||!message.text)continue
        const body=message.text.toLowerCase()
        const exact=body.indexOf(needle)
        if(exact<0&&!words.every(word=>body.includes(word)))continue
        const at=exact>=0?exact:body.indexOf(words[0])
        const snippet=message.text.slice(Math.max(0,at-90),at+160).replace(/\s+/g,' ').trim()
        hits.push({score:(exact>=0?10:0)+words.filter(word=>body.includes(word)).length,when:chat.updatedAt||0,title:chat.title||'Tanpa judul',who:message.role==='user'?'Kamu':'Cik Hermes',snippet})
      }
    }
    if(!hits.length)return 'Tidak ada chat lama yang menyebut “'+kata.trim()+'”.'
    hits.sort((a,b)=>b.score-a.score||b.when-a.when)
    return hits.length+' pesan cocok'+(hits.length>jumlah?', '+jumlah+' teratas':'')+'\n'+hits.slice(0,jumlah).map(hit=>'- '+cleanLine(hit.title).slice(0,80)+' · '+(hit.when?new Date(hit.when).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'}):'')+' · '+hit.who+': …'+cleanLine(hit.snippet)+'…').join('\n')
  },
  async 'skill.daftar'(_,ctx){
    const rows=await skills(ctx.folder,readText)
    // Only names, never absolute paths or untrusted instructions from SKILL.md.
    if(ctx.listSkills){
      const pack=await ctx.listSkills()
      const own=pack.skills.filter(s=>s.own)
      const list=(scope,items)=>{
        const names=[...new Set(items.map(item=>cleanLine(item).replace(/[^\p{L}\d._ -]/gu,'').trim().slice(0,90)).filter(Boolean))].sort()
        return names.length+' skill '+scope+(names.length?'\n'+names.map(name=>'- '+name).join('\n'):'')
      }
      return [list('di paket aktif',pack.skills.filter(s=>!s.own).map(s=>s.id)),...(own.length?[list('buatanmu',own.map(s=>s.id))]:[]),list('di proyek',rows.map(s=>s.name))].join('\n\n')
    }
    if(!rows.length)return 'Belum ada skill di proyek ini. Skill adalah file SKILL.md di folder .agents/skills/<nama>/.'
    return rows.length+' skill di proyek\n'+rows.map(row=>'- '+row.name+(row.description?': '+row.description:'')+' ('+row.rel+')').join('\n')
  },
  async 'skill.lihat'({nama},ctx){
    const key=nama.trim().toLowerCase()
    const rows=await skills(ctx.folder,readText)
    const row=rows.find(row=>row.name.toLowerCase()===key||row.folder.toLowerCase()===key)||rows.find(row=>row.name.toLowerCase().includes(key))
    // The pack and the user's own skills open too. A project skill with the same name wins, as before.
    const other=!row&&ctx.listSkills?(await ctx.listSkills()).skills.find(item=>item.id===key.replace(/\s+/g,'-')||item.name.toLowerCase()===key):null
    if(other){
      const text=await readText(other.path)
      return other.id+(other.own?' (buatanmu)':' (paket aktif)')+'\n\n'+masked(text.slice(0,20000))+(text.length>20000?'\n…':'')
    }
    if(!row)throw Error('Skill “'+nama.trim()+'” tidak ada.'+(rows.length?' Pilihan: '+rows.slice(0,30).map(row=>row.name).join(', ')+'.':''))
    const text=await readText((await skillFile(ctx.folder,row.root,row.folder)).full)
    return row.rel+'\n\n'+masked(text.slice(0,20000))+(text.length>20000?'\n…':'')
  },
  async 'suara.buat'({teks,path:name,bahasa='id',kecepatan=0},ctx){
    const stamp=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,19).replace(/[-:]/g,'').replace('T','-')
    const file=await locate(ctx.folder,name||'suara/cik-'+stamp+'.wav',true)
    const exists=await fs.stat(file.full).then(()=>true,()=>false)
    if(!await ctx.ask({kind:'terminal',title:(exists?'Timpa':'Buat')+' file suara ini?',info:'Suara Windows di laptop ini membacakan teks lalu menyimpannya ke '+file.rel+'.',detail:teks,button:exists?'Timpa':'Buat'}))return denied('Dibatalkan. File suara tidak dibuat.')
    await fs.mkdir(path.dirname(file.full),{recursive:true})
    const voice=await powershell(speakScript,{text:teks,file:file.full,lang:bahasa==='en'?'en':'id',rate:kecepatan},{signal:ctx.signal,timeout:120000})
    const seconds=await wavSeconds(file.full)
    return 'File suara '+file.rel+' · '+seconds.toFixed(1).replace('.',',')+' detik · suara '+voice.voice+(voice.matched?'':'\nSuara '+(bahasa==='en'?'Inggris':'Indonesia')+' belum terpasang di Windows, jadi memakai suara bawaan. Tambahkan lewat Settings → Time & language → Speech.')
  },
  async 'gambar.baca'({path:name},ctx){
    const file=await locate(ctx.folder,name)
    if(!/\.(?:png|jpe?g|bmp|gif|tiff?)$/i.test(file.rel))throw Error('Pakai gambar .png, .jpg, .bmp, .gif, atau .tif.')
    if((await fs.stat(file.full)).size>15_000_000)throw Error('Gambar dibatasi 15 MB.')
    const data=await powershell(ocrScript,{file:file.full},{signal:ctx.signal,timeout:60000})
    const lines=(data.lines||[]).map(cleanLine).filter(line=>line.trim())
    return file.rel+' · '+data.width+'×'+data.height+' piksel · OCR '+data.lang+'\n'+(lines.length?lines.join('\n').slice(0,16000):'Tidak ada teks yang terbaca di gambar ini.')
  }
})

const {externalChat}=require('./spoken-intent.cjs')
const unquote=text=>text.trim().replace(/^["“]([\s\S]*)["”]$/,'$1')
function parse(text,line){
  let m
  if(/^(?:(?:daftar|lihat|cek) (?:proses|program yang (?:jalan|berjalan))|proses apa (?:saja )?yang (?:jalan|berjalan)|task ?manager)$/i.test(line))return {id:'proses.daftar',args:{}}
  if(/^(?:program|proses|aplikasi) apa (?:yang )?(?:paling )?(?:berat|makan (?:cpu|ram|memori)|boros (?:cpu|ram|memori))(?: sekarang)?$/i.test(line))return {id:'proses.daftar',args:{urut:/cpu/i.test(line)?'cpu':'ram'}}
  if((m=/^(?:hentikan|matikan|tutup paksa|kill) (?:proses|program) (?:pid )?(\d{1,10})$/i.exec(line)))return {id:'proses.hentikan',args:{pid:Number(m[1])}}
  if((m=/^(?:hentikan|matikan|tutup paksa|kill) (?:proses|program) ([\w.()+-][\w .()+-]{0,78})$/i.exec(line)))return {id:'proses.hentikan',args:{nama:m[1].trim()}}
  if((m=/^(?:jalankan|run|eksekusi) (?:kode )?(?:js|javascript|node)(?: ini)?:\s*([\s\S]+)$/i.exec(text)))return {id:'kode.jalankan',args:{kode:m[1].replace(/^```(?:js|javascript)?\n?([\s\S]*?)\n?```$/,'$1')}}
  if(!externalChat(text)&&(m=/^(?:gimana|bagaimana|ingat|inget|apa sih|cek(?: aja)?|cari(?:in)?(?: dulu)?) (?:chat|percakapan|obrolan) kita(?: (?:sebelumnya|kemarin|yang lalu|waktu lalu))? (?:soal|tentang|mengenai) ([^?!.;\n]{2,80})[?!. ]*$/i.exec(text))&&!/\b(?:lalu|kemudian|kirim|hapus|jangan|tanpa)\b/i.test(m[1]))return {id:'chat.cari',args:{kata:m[1].trim()}}
  if(!externalChat(text)&&(m=/^(?:cari (?:di )?(?:chat|percakapan|obrolan) (?:lama|sebelumnya)|cari riwayat chat):? (\S[^\n]{1,198})$/i.exec(text)))return {id:'chat.cari',args:{kata:unquote(m[1].replace(/^(?:kita )?(?:soal|mengenai|tentang|terkait) (?=\S{2})/i,''))}}
  if(/^(?:daftar|lihat) skill(?: proyek)?$/i.test(line))return {id:'skill.daftar',args:{}}
  if((m=/^(?:lihat|buka|baca) skill ([\w .-]{1,120})$/i.exec(line)))return {id:'skill.lihat',args:{nama:m[1].trim()}}
  if((m=/^(?:jadikan|ubah jadi|buat) (?:file )?suara(?: (inggris|english))?:\s*([\s\S]{1,5000})$/i.exec(text)))return {id:'suara.buat',args:{teks:m[2].trim(),...(m[1]?{bahasa:'en'}:{})}}
  if((m=/^(?:baca|ambil) (?:teks|tulisan) (?:di|dari) gambar ("[^"\n]+"|\S+)$/i.exec(line)))return {id:'gambar.baca',args:{path:unquote(m[1])}}
}
Object.assign(module.exports,{parse,powershell,runCode,essential})
