const fs=require('node:fs/promises')
const {createReadStream}=require('node:fs')
const path=require('node:path')
const dns=require('node:dns/promises')
const net=require('node:net')
const {randomUUID}=require('node:crypto')
const {createTwoFilesPatch}=require('diff')
const catalog=require('./toolkit.json')
const {protectedFile}=require('./workspace-tools.cjs')
const {scan}=require('./project-scan.cjs')
const {cleanLine,execute}=require('./agent-terminal.cjs')
const tools=new Map(catalog.map(tool=>[tool.id,tool]))
const council=require('./council.cjs')
const workTools=require('./work-tools.cjs')
const hermesTools=require('./hermes-tools.cjs')
const craftTools=require('./craft-tools.cjs')
const limit=512*1024

// Every call is checked against the published schema, whoever makes it.
function validArgs(id,args){
  const schema=tools.get(id)?.schema
  return !!schema&&matches(schema,args)
}
function matches(rule,value){
  if(rule.type==='integer')return Number.isSafeInteger(value)&&value>=(rule.minimum??-Infinity)&&value<=(rule.maximum??Infinity)
  if(rule.type==='number')return Number.isFinite(value)&&value>=(rule.minimum??-Infinity)&&value<=(rule.maximum??Infinity)
  if(rule.type==='boolean')return typeof value==='boolean'
  if(rule.type==='array')return Array.isArray(value)&&value.length<=rule.maxItems&&value.every(item=>matches(rule.items,item))
  if(rule.type==='object'){
    if(!value||typeof value!=='object'||Array.isArray(value))return false
    // Free-form records, such as a research packet, are checked by their own tool.
    if(!rule.properties)return JSON.stringify(value).length<=200000
    return !Object.keys(value).some(key=>!Object.hasOwn(rule.properties,key))&&!(rule.required||[]).some(key=>value[key]===undefined)&&Object.entries(value).every(([key,item])=>matches(rule.properties[key],item))
  }
  return typeof value==='string'&&value.length>=(rule.minLength||0)&&value.length<=rule.maxLength&&!value.includes('\0')&&(!rule.enum||rule.enum.includes(value))&&(!rule.pattern||new RegExp(rule.pattern).test(value))
}
// Only files inside the project, never through a link, and never secret or generated files.
async function locate(folder,name,create=false){
  const root=await fs.realpath(folder)
  const raw=String(name).trim().replace(/^["']|["']$/g,'')
  const full=path.resolve(root,raw)
  const rel=path.relative(root,full)
  if(!rel||rel.startsWith('..')||path.isAbsolute(rel))throw Error('File harus berada di dalam folder proyek.')
  const parts=rel.split(path.sep)
  // A colon would reach an NTFS stream; Windows also drops a trailing dot or space, which would slip past the name check.
  if(parts.some(part=>protectedFile(part)||/[:*?"<>|]|[. ]$/.test(part)||/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part)))throw Error('File ini dilindungi dan tidak dapat dibuka oleh tool.')
  let current=root
  for(const [i,part] of parts.entries()){
    current=path.join(current,part)
    const stat=await fs.lstat(current).catch(error=>{if(error.code!=='ENOENT')throw error;return null})
    if(!stat){
      if(create)break
      throw Error('File tidak ditemukan di proyek: '+parts.join('/'))
    }
    if(stat.isSymbolicLink()||await fs.realpath(current)!==current&&(await fs.realpath(current)).toLowerCase()!==current.toLowerCase())throw Error('Tautan folder atau file tidak diikuti.')
    if(i===parts.length-1&&!stat.isFile())throw Error('Pilih sebuah file, bukan folder.')
    if(i<parts.length-1&&!stat.isDirectory())throw Error('Lokasi file tidak valid.')
  }
  return {full,rel:parts.join('/')}
}
async function readText(full){
  const stat=await fs.stat(full)
  if(stat.size>limit)throw Error('Hanya file teks hingga 512 KB yang dapat dibuka.')
  const data=await fs.readFile(full)
  if(data.includes(0))throw Error('File ini bukan teks.')
  const text=data.toString('utf8')
  if(!Buffer.from(text).equals(data))throw Error('File ini tidak memakai teks UTF-8.')
  return text
}
// Reads a large text file line by line, so a long log never has to fit in memory. A very long line is searched in its first part.
const searchLimit=200*1024*1024
async function eachLine(full,visit,signal){
  const input=createReadStream(full,{encoding:'utf8',signal})
  let rest='',n=0
  for await(const chunk of input){
    if(chunk.includes('\0'))throw Error('File ini bukan teks.')
    const lines=(rest+chunk).split(/\r?\n/)
    rest=lines.pop()
    for(const line of lines)visit(line,++n)
    if(rest.length>1e6)rest=rest.slice(0,1e6)
  }
  if(rest)visit(rest,n+1)
}
function globRegex(pattern){
  const value=pattern.trim().replace(/\\/g,'/').replace(/^\.?\//,'')
  if(!value||(value.match(/\*+/g)||[]).length>6)throw Error('Pola file tidak valid.')
  const body=value.replace(/[.+^${}()|[\]]/g,'\\$&').replace(/\*\*\/|\*\*|\*|\?/g,m=>m==='**/'?'(?:[^/]+/)*':m==='**'?'.*':m==='*'?'[^/]*':'[^/]')
  // A pattern without a folder matches the name at any depth. A plain word matches part of the name.
  if(value.includes('/'))return new RegExp('^'+body+'$','i')
  return /[*?.]/.test(value)?new RegExp('(?:^|/)'+body+'$','i'):new RegExp('[^/]*'+body+'[^/]*$','i')
}
const masked=text=>text.split(/\r?\n/).map(line=>cleanLine(line)).join('\n')
function patch(rel,before,after){
  const text=createTwoFilesPatch(rel,rel,before,after,'','',{context:2}).split('\n').slice(2).join('\n')
  return masked(text.length>14000?text.slice(0,14000)+'\n… perubahan lebih panjang dari pratinjau':text)
}
async function save(file,before,after,ctx){
  if(before===after)return 'Isi **'+file.rel+'** sudah sama. Tidak ada yang diubah.'
  if(!await ctx.ask({[require('./operator.cjs').routine]:before===null&&/\.(?:txt|md|csv|tsv)$/i.test(file.rel),kind:'terminal',title:before===null?'Buat file '+file.rel+'?':'Ubah file '+file.rel+'?',info:'Hanya file ini yang ditulis di '+ctx.folder,detail:patch(file.rel,before||'',after),button:before===null?'Buat file':'Simpan perubahan'}))return denied('Dibatalkan. File tidak diubah.')
  ctx.signal.throwIfAborted()
  // The approval covers the content that was shown, so a file that changed meanwhile is left alone.
  const again=await locate(ctx.folder,file.rel,true)
  const now=await fs.readFile(again.full,'utf8').catch(error=>{if(error.code!=='ENOENT')throw error;return null})
  if(now!==before)throw Error('File berubah saat menunggu persetujuan. Ulangi perintahnya.')
  await fs.mkdir(path.dirname(again.full),{recursive:true})
  const temp=again.full+'.'+randomUUID()+'.tmp'
  try{await fs.writeFile(temp,after,{flag:'wx'});await fs.rename(temp,again.full)}finally{await fs.rm(temp,{force:true}).catch(()=>{})}
  return 'File **'+file.rel+'** tersimpan.'
}
const denied=text=>Object.assign(new String(text),{denied:true})

const blocked=/\b(?:diskpart|bcdedit|format-volume|clear-disk|initialize-disk|vssadmin|cipher\s+\/w|shutdown|stop-computer|restart-computer|set-executionpolicy|set-mppreference|encodedcommand|invoke-expression|iex|reg(?:\.exe)?\s+(?:add|delete)|runas)\b|\bformat(?:\.com)?\s+[a-z]:|\s-enc?\b|(?:remove-item|rmdir|rd|del|erase|rm)\b[^|;\n]*(?:\s["']?(?:[a-z]:[\\/]?|[\\/]|~|\$home|\$env:\w+|\.\.)[\\/*]*["']?(?:\s|$))/i
function powershell(){return path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe')}

function privateAddress(address){
  if(net.isIPv6(address)){
    const value=address.toLowerCase()
    const mapped=/^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value)
    return mapped?privateAddress(mapped[1]):!/^[23]/.test(value)
  }
  const [a,b]=address.split('.').map(Number)
  return a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<128||a===169&&b===254||a===172&&b>=16&&b<32||a===192&&(b===168||b===0)||a===198&&(b===18||b===19)
}
// A slow connection is not a missing site: try once more, then say what is really wrong.
async function findHost(host,lookup){
  // Windows also says “not found” when its name server never answers, but only after a long wait.
  const started=Date.now()
  const busy=error=>Date.now()-started>4000||['EAI_AGAIN','ETIMEOUT','ETIMEDOUT','ESERVFAIL','ECONNREFUSED'].includes(error?.code)
  try{return await lookup(host,{all:true}).catch(error=>{if(!busy(error))throw error;return lookup(host,{all:true})})}
  catch(error){throw Error(busy(error)?'Internet di laptop ini sedang tersendat, jadi alamat '+host+' belum bisa dicari. Coba lagi sebentar.':'Situs tidak ditemukan. Cek ejaannya, atau koneksi internet laptop ini.')}
}
async function publicUrl(value,lookup){
  let url
  try{url=new URL(value)}catch{throw Error('Masukkan alamat HTTPS lengkap.')}
  if(url.protocol!=='https:'||url.username||url.password||url.port&&url.port!=='443')throw Error('Hanya halaman HTTPS publik tanpa login yang dapat diambil.')
  const host=url.hostname.replace(/^\[|\]$/g,'')
  const list=net.isIP(host)?[{address:host}]:await findHost(host,lookup)
  if(!list.length||list.some(row=>privateAddress(row.address)))throw Error('Alamat jaringan lokal tidak dapat diambil.')
  return url
}
const entities={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}
function cutBlocks(html,tag){
  const lower=html.toLowerCase(),open='<'+tag,close='</'+tag
  let out='',at=0
  for(;;){
    let start=lower.indexOf(open,at)
    while(start>=0&&!/[\s>/]/.test(lower[start+open.length]||'>'))start=lower.indexOf(open,start+1)
    if(start<0)return out+html.slice(at)
    out+=html.slice(at,start)
    const end=lower.indexOf(close,start),after=end<0?-1:lower.indexOf('>',end)
    if(after<0)return out
    at=after+1
  }
}
function pageText(html){
  const title=/<title[^>]*>([^<]{0,300})/i.exec(html)?.[1]||''
  const decode=text=>text.replace(/&(#x?[\da-f]{1,6}|[a-z]{2,6});/gi,(all,code)=>{
    if(code[0]!=='#')return entities[code.toLowerCase()]??all
    const n=/^#x/i.test(code)?parseInt(code.slice(2),16):Number(code.slice(1))
    return n>31&&n<0x110000?String.fromCodePoint(n):' '
  })
  // Cut whole blocks by position, so a hostile page cannot make a pattern run for long.
  const rest=['script','style','noscript','svg','template','head'].reduce(cutBlocks,html)
  const text=decode(rest.replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^<>]{0,200}>/gi,'\n').replace(/<[^<>]{0,4000}>/g,' '))
  return {title:decode(title).replace(/\s+/g,' ').trim(),text:text.split('\n').map(line=>line.replace(/\s+/g,' ').trim()).filter(Boolean).join('\n')}
}
async function fetchPage(address,{signal,request=fetch,lookup=dns.lookup}){
  const stop=AbortSignal.any([signal,AbortSignal.timeout(15000)])
  let url=await publicUrl(address,lookup)
  for(let hop=0;hop<4;hop++){
    const response=await request(url.href,{redirect:'manual',signal:stop,credentials:'omit',headers:{accept:'text/html,text/plain,application/json','user-agent':'CikHarmesAgent'}})
    if(response.status>=300&&response.status<400&&response.headers.get('location')){
      await response.body?.cancel()
      url=await publicUrl(new URL(response.headers.get('location'),url).href,lookup)
      continue
    }
    if(!response.ok)throw Error('Situs menjawab dengan kode '+response.status+'.')
    const type=response.headers.get('content-type')||''
    if(!/^(?:text\/|application\/(?:json|xml|xhtml))/i.test(type))throw Error('Halaman ini bukan teks.')
    const parts=[]
    let size=0
    for await(const chunk of response.body){
      size+=chunk.length
      parts.push(Buffer.from(chunk))
      if(size>1_500_000)break
    }
    const raw=Buffer.concat(parts).toString('utf8')
    return {url:url.href,...(/html/i.test(type)?pageText(raw):{title:'',text:raw})}
  }
  throw Error('Terlalu banyak pengalihan halaman.')
}

const run={
  async 'file.read'({path:name,from=1,to},{folder}){
    const file=await locate(folder,name)
    const lines=(await readText(file.full)).replace(/^\uFEFF/,'').split(/\r?\n/)
    if(to!==undefined&&to<from||from>lines.length)throw Error('Nomor baris di luar isi file ('+lines.length+' baris).')
    const end=Math.min(lines.length,to??from+399,from+399)
    let text='',last=from-1
    for(let i=from;i<=end&&text.length<24000;i++){text+=String(i).padStart(5)+'  '+cleanLine(lines[i-1])+'\n';last=i}
    return file.rel+' · baris '+from+'–'+last+' dari '+lines.length+'\n'+text.trimEnd()
  },
  async 'file.find'({pattern},ctx){
    const match=globRegex(pattern)
    const {names,partial}=await scan(ctx)
    const found=names.filter(name=>match.test(name)).sort()
    return found.length+' file cocok'+(partial?' (pemindaian sebagian)':'')+'\n'+found.slice(0,200).join('\n')+(found.length>200?'\n…':'')
  },
  async 'text.search'({text,folder:part},ctx){
    const base=part?part.trim().replace(/\\/g,'/').replace(/^\.?\/|\/$/g,''):''
    const {names,partial,closed}=await scan(ctx)
    const inside=names.filter(name=>!base||name===base||name.startsWith(base+'/'))
    const shut=closed.filter(name=>!base||name===base||name.startsWith(base+'/')||base.startsWith(name+'/'))
    if(base&&!inside.length)throw Error(shut.length?'Folder “'+base+'” tertutup untuk tool karena bisa berisi kunci atau kata sandi. Belum ada yang dicari di sana.':'Folder “'+base+'” tidak ditemukan di proyek.')
    const needle=text.toLowerCase(),rows=[],unread=[]
    // One name is also found when it is written another way: batasHarian, batas_harian, BATAS-HARIAN.
    const squash=value=>value.toLowerCase().replace(/[_\-\s]+/g,'')
    const word=/^[A-Za-z][\w-]{3,60}$/.test(text.trim())?squash(text):''
    let total=0,files=0,bytes=0,stopped=false
    for(const name of inside){
      ctx.signal.throwIfAborted()
      if(/\.(?:png|jpe?g|gif|ico|webp|pdf|zip|exe|dll|onnx|wav|mp[34]|woff2?|ttf|docx|xlsx|pptx|sqlite|map)$/i.test(name))continue
      if(bytes>searchLimit){stopped=true;break}
      let found=0
      const hit=(line,n)=>{
        if(!line.toLowerCase().includes(needle)&&!(word&&squash(line).includes(word)))return
        found++;total++
        if(rows.length<100)rows.push(name+':'+n+'  '+cleanLine(line.trim().slice(0,220)))
      }
      try{
        const {full}=await locate(ctx.folder,name),{size}=await fs.stat(full)
        if(size>searchLimit){unread.push(name);continue}
        bytes+=size
        if(size>limit)await eachLine(full,hit,ctx.signal)
        else (await readText(full)).split(/\r?\n/).forEach((line,i)=>hit(line,i+1))
      }catch{ctx.signal.throwIfAborted();unread.push(name)}
      if(found)files++
    }
    const few=list=>list.slice(0,8).join(', ')+(list.length>8?', dan '+(list.length-8)+' lagi':'')
    // What was left out is always said, so nobody takes "0 baris" for "not there".
    const missed=[...(shut.length?['Folder tertutup, tidak dicari: '+few(shut)]:[]),...(unread.length?['File tidak terbaca, tidak dicari: '+few(unread)]:[]),...(partial||stopped?['Proyek terlalu besar, jadi hanya sebagian yang dicari.']:[])]
    return total+' baris di '+files+' file'+(partial||stopped?' (pemindaian sebagian)':'')+(word?' (termasuk penulisan lain, misalnya dengan _ atau - atau huruf besar)':'')+(missed.length?'\nPENTING, sampaikan ke pengguna: '+missed.join(' '):'')+'\n'+rows.join('\n')+(total>rows.length?'\n…':'')+(missed.length?'\n'+missed.join('\n'):'')
  },
  async 'file.write'({path:name,content},ctx){
    const file=await locate(ctx.folder,name,true)
    const before=await readText(file.full).catch(error=>{if(error.code!=='ENOENT')throw error;return null})
    return save(file,before,content,ctx)
  },
  async 'file.edit'({path:name,old,new:next},ctx){
    const file=await locate(ctx.folder,name)
    const before=await readText(file.full)
    // A request typed with plain line ends also matches a Windows file, and keeps its line ends.
    const crlf=!before.includes(old)&&before.includes('\r\n')
    const find=crlf?old.replace(/\r?\n/g,'\r\n'):old,put=crlf?next.replace(/\r?\n/g,'\r\n'):next
    const at=before.indexOf(find)
    if(at<0)throw Error('Teks yang akan diganti tidak ditemukan di '+file.rel+'.')
    if(before.indexOf(find,at+1)>=0)throw Error('Teks itu muncul lebih dari sekali di '+file.rel+'. Sertakan potongan yang lebih panjang.')
    return save(file,before,before.slice(0,at)+put+before.slice(at+find.length),ctx)
  },
  async 'shell.run'({command},ctx){
    if(blocked.test(command))throw Error('Perintah ini dapat merusak sistem atau melewati pengaman, jadi tidak dijalankan dari sini. Gunakan Terminal bila memang diperlukan.')
    if(cleanLine(command)!==command.replace(/\r/g,'')&&!command.includes('\n')||/\n/.test(command))throw Error('Tulis satu baris perintah tanpa sandi atau token.')
    if(!await ctx.ask({kind:'terminal',title:'Jalankan perintah ini?',info:'PowerShell di '+ctx.folder+'\nPerintah bisa mengubah file dan mengakses jaringan.',detail:command,button:'Jalankan sekali'}))return denied('Dibatalkan. Perintah tidak dijalankan.')
    ctx.signal.throwIfAborted()
    const finish=ctx.trace?.start('terminal',command.slice(0,120))
    let log=''
    try{
      const {code}=await execute({folder:ctx.folder,signal:ctx.signal,timeout:Math.min(ctx.timeout||300000,600000),
        command:ctx.shell||powershell(),args:['-NoLogo','-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[Text.Encoding]::UTF8; '+command],
        emit:text=>{log=(log+text).slice(-16000);finish?.('running',{log})}})
      finish?.(code===0?'ok':'failed',{log,code})
      const text='Kode '+code+'\n'+(log.trim()||'Tidak ada keluaran.')
      if(code!==0)throw Object.assign(Error('Perintah selesai dengan kode '+code+'.\n\n'+log.trim().slice(-3000)),{code:'CH_EXIT'})
      return text
    }catch(error){if(error.code!=='CH_EXIT')finish?.(ctx.signal.aborted?'stopped':'failed',{log});throw error}
  },
  async 'web.search'({query},{signal,request}){
    const {pages,news}=await require('./web-search.cjs').search(query,signal,request)
    const rows=[...pages,...news].slice(0,10)
    if(!rows.length)throw Error('Tidak ada hasil yang cocok. Coba kata kunci lain.')
    return rows.map((row,i)=>(i+1)+'. '+row.title+(row.date?' ('+row.date+')':'')+'\n   '+row.url+(row.snippet?'\n   '+row.snippet.slice(0,200):'')).join('\n')
  },
  async 'web.fetch'({url},ctx){
    const page=await fetchPage(url,ctx)
    return (page.title?page.title+'\n':'')+page.url+'\n\n'+masked(page.text.slice(0,12000))+(page.text.length>12000?'\n…':'')
  },
  async 'todo.list'(_,{learning}){return todoText(await learning.todos())},
  async 'todo.add'({text},{learning}){
    return todoText(await learning.editTodos(rows=>{
      if(rows.length>=100)throw Error('Daftar todo penuh.')
      rows.push({text:cleanLine(text.trim()),done:false})
    }))
  },
  async 'todo.done'({number},{learning}){
    return todoText(await learning.editTodos(rows=>{
      if(!rows[number-1])throw Error('Nomor todo tidak ada.')
      rows[number-1].done=true
      // Finished items stay visible until there are many of them.
      while(rows.filter(row=>row.done).length>20)rows.splice(rows.findIndex(row=>row.done),1)
    }))
  }
}
const devTools=require('./dev-tools.cjs')
const fileUndo=require('./file-undo.cjs')
Object.assign(run,devTools({locate,readText,denied,masked,publicUrl}),council({locate,readText,denied,secretsIn:devTools.secretsIn,git:devTools.git}),workTools({locate,readText}),hermesTools({locate,readText,denied}),craftTools({locate,readText,denied,masked}),fileUndo.tools({locate,denied,globRegex}))
const todoText=rows=>rows.length?rows.map((row,i)=>(i+1)+'. '+(row.done?'[selesai] ':'[ ] ')+row.text).join('\n'):'Belum ada todo di proyek ini.'

// One entry point for chat, practice and MCP. The result of each run is recorded, never its arguments or output.
async function call(id,args,ctx){
  const tool=tools.get(id)
  // “Meter persegi” is longer than the schema allows, its short name is not.
  if(id==='ukur.ubah'&&args&&typeof args.dari==='string'&&typeof args.ke==='string'&&!validArgs(id,args))args={...args,dari:workTools.unitName(args.dari),ke:workTools.unitName(args.ke)}
  if(!tool||!validArgs(id,args))throw Error('Argumen tool tidak valid.')
  ctx.signal.throwIfAborted()
  if(ctx.off?.includes(id))throw Error('Tool '+tool.title+' sedang dinonaktifkan dari katalog.')
  if(tool.risk!=='read'&&!ctx.agent)throw Error('Pilih mode Agent untuk memakai tool '+tool.title+'.')
  ctx.activity?.(tool.title,id==='shell.run'?'terminal':tool.risk==='web'?'browser':'agent')
  const started=Date.now()
  let ok=false,skipped=false
  try{
    const result=await run[id](args,{valid:()=>true,...ctx})
    skipped=result?.denied===true
    ok=true
    if(tool.risk==='web')await council.observe(id,args,String(result),ctx.learning).catch(()=>{})
    return String(result)
  }finally{
    if(!ctx.signal.aborted&&!skipped)await ctx.learning?.recordStep?.(id,ok,Date.now()-started,ctx.source||'chat').catch(()=>{})
  }
}
const unquote=text=>text.trim().replace(/^(["'“`])([\s\S]*)["'”`]$/,'$2')
// Exact sentences only. Anything else continues to the model as before.
function parse(value){
  const text=String(value||'').trim().replace(/^(?:(?:tolong|coba)\s+)+/i,'')
  if(!text||text.length>200000)return
  let m
  const line=text.replace(/[.!?]+$/,'')
  if(/^(?:daftar tool|tool bawaan|tool apa saja|lihat tool bawaan)$/i.test(line))return {id:'list'}
  if(/^(?:daftar|lihat|liat(?:in)?|cek) todo(?:(?: proyek)?| ?list)$/i.test(line))return {id:'todo.list',args:{}}
  if((m=/^(?:(?:tambah|masuk)(?:in|kan)?|catat|buat) (?:ke )?(?:todo|daftar tugas(?: proyek)?):? (\S[\s\S]{1,199})$/i.exec(text))&&!m[1].includes('\n'))return {id:'todo.add',args:{text:m[1]}}
  if((m=/^(?:todo (?:nomor )?(\d{1,3}) (?:(?:sudah|udah) )?(?:selesai|beres|kelar)|(?:selesai(?:kan)?|tandai) (?:todo|tugas) (\d{1,3})(?: selesai)?)$/i.exec(line)))return {id:'todo.done',args:{number:Number(m[1]||m[2])}}
  if((m=/^(?:baca|tampilkan isi|buka isi|lihat isi|liat isi|cek isi) file ("[^"\n]+"|\S+)(?: baris (\d{1,6})(?:\s*(?:-|–|sampai)\s*(\d{1,6}))?)?$/i.exec(line)))return {id:'file.read',args:{path:unquote(m[1]),...(m[2]?{from:Number(m[2]),to:Number(m[3]||m[2])}:{})}}
  if((m=/^cari file (?:bernama )?("[^"\n]+"|[\w.*?/\\-]+)$/i.exec(text)))return {id:'file.find',args:{pattern:unquote(m[1])}}
  if((m=/^(?:cari (?:teks|kode)|grep) (["“][^"”\n]{2,200}["”]|\S{2,200})(?: di (?:folder )?([\w./\\-]+))?$/i.exec(text))){
    if(!/^(?:layar|chrome|browser|halaman|tab|web)$/i.test(m[2]||''))return {id:'text.search',args:{text:unquote(m[1]),...(m[2]&&!/^(?:proyek|project)$/i.test(m[2])?{folder:m[2]}:{})}}
  }
  if((m=/^(?:tulis|buat) file ("[^"\n]+"|(?:[a-z]:[\\/])?[^\s:]+)(?::| dengan isi:?| isi:?)\s?([\s\S]+)$/i.exec(text)))return {id:'file.write',args:{path:unquote(m[1]),content:m[2].endsWith('\n')?m[2]:m[2]+'\n'}}
  if((m=/^ganti (["“])([\s\S]+?)["”] (?:jadi|menjadi|dengan) ["“]([\s\S]*?)["”] di (?:file )?("[^"\n]+"|\S+)$/i.exec(text)))return {id:'file.edit',args:{path:unquote(m[4]),old:m[2],new:m[3]}}
  if((m=/^(?:jalankan|run) (?:perintah|command):? ([^\r\n]+)$/i.exec(text)))return {id:'shell.run',args:{command:m[1].replace(/^`(.*)`$/,'$1')}}
  if((m=/^(?:(?:daftar |lihat )?isi folder|lihat folder) ("[^"\n]+"|[\w./\\-]+)$/i.exec(line))&&!/^ini$/i.test(m[1]))return {id:'file.list',args:{folder:unquote(m[1])}}
  if((m=/^(?:pindah(?:kan)?|ganti nama) file ("[^"\n]+"|\S+) (?:ke|jadi|menjadi) ("[^"\n]+"|\S+)$/i.exec(text)))return {id:'file.move',args:{from:unquote(m[1]),to:unquote(m[2])}}
  if((m=/^(?:lihat )?kerangka (?:file|kode) ("[^"\n]+"|\S+)$/i.exec(text)))return {id:'code.outline',args:{path:unquote(m[1])}}
  if((m=/^(?:lihat |tampilkan |buat |bikin )?(?:peta|map) (?:kode|dependensi|impor|import)(?: (?:proyek|project)(?: ini)?)?(?: (?:untuk |file )?("[^"\n]+"|\S+\.[a-z0-9]{1,5}))?$/i.exec(text)))return {id:'code.map',args:m[1]?{path:unquote(m[1])}:{}}
  if((m=/^(?:file )?(?:apa saja|siapa(?: saja)?|mana saja) yang (?:memakai|pakai|mengimpor|import|bergantung (?:pada|ke)) ("[^"\n]+"|\S+\.[a-z0-9]{1,5})$/i.exec(text)))return {id:'code.map',args:{path:unquote(m[1])}}
  if(/^(?:cek|cari|scan|pindai) (?:rahasia|api key|kunci akses)(?: yang bocor)?(?: di (?:proyek|project|kode|repo)(?: ini)?)?$/i.test(line))return {id:'code.secrets',args:{}}
  if((m=/^(?:lihat|tampilkan|cek) (?:git )?diff(?: (?:file )?("[^"\n]+"|\S+))?$/i.exec(text)))return {id:'git.changes',args:m[1]?{path:unquote(m[1])}:{}}
  if((m=/^(?:lihat|tampilkan) commit ([0-9a-f]{4,40})$/i.exec(line)))return {id:'git.show',args:{commit:m[1]}}
  if((m=/^commit(?: semua)? perubahan(?: dengan pesan)?:? (\S[\s\S]{2,1999})$/i.exec(text)))return {id:'git.commit',args:{message:unquote(m[1])}}
  if(/^(?:git push|push (?:branch(?: ini)?|ke (?:github|origin)))$/i.test(line))return {id:'git.push',args:{}}
  if((m=/^(?:jalankan|run) (?:skrip|script) ([\w:.-]{1,80})$/i.exec(text)))return {id:'script.run',args:{name:m[1]}}
  if((m=/^cek (?:situs|website|web) (https:\/\/\S+)$/i.exec(text)))return {id:'site.check',args:{url:m[1]}}
  if(/^(?:(?:cek|lihat|daftar) port(?: lokal| yang (?:lagi |sedang )?(?:dipakai|dipake|kepake|kebuka|terbuka|aktif|jalan))?|port apa (?:saja |aja )?yang (?:lagi |sedang )?(?:dipakai|dipake|kepake|kebuka|terbuka|aktif|jalan))$/i.test(line))return {id:'port.list',args:{}}
  if((m=/^(?:cari|search) (?:di|lewat) (?:web|internet|google):? ([^\r\n]{2,200})$/i.exec(text)))return {id:'web.search',args:{query:m[1]}}
  if((m=/^(?:ambil|fetch) (?:halaman|teks|isi)?(?: dari)? ?(https:\/\/\S+)$/i.exec(text)))return {id:'web.fetch',args:{url:m[1]}}
  return fileUndo.parse(text,line)||council.parse(text,line)||workTools.parse(text,line)||hermesTools.parse(text,line)||craftTools.parse(text,line)
}
const describe=()=>'Tool bawaan. Ketik contohnya di chat.\n\n'+catalog.map(tool=>'- **'+tool.title+'** · `'+tool.example+'`'+(['write','run'].includes(tool.risk)?' · minta izin dulu':'')).join('\n')
function render(id,text){
  const tool=tools.get(id)
  if(id.startsWith('council.')&&!/^Dibatalkan/.test(text))return '**'+tool.title+'**\n\n'+council.render(id,text)
  if(/^(?:File \*\*|Isi \*\*|Commit \*\*|Branch |Catatan |Keputusan |Dibatalkan)/.test(text))return text
  const fence='`'.repeat(Math.max(3,...[...text.matchAll(/`+/g)].map(m=>m[0].length+1)))
  return '**'+tool.title+'**\n\n'+fence+'\n'+text+'\n'+fence
}

// The same tools, run on a throwaway project. Web tools are left out because they need the network.
async function practice(signal,activity=()=>{},learning){
  const {fixture}=require('./agent-lab.cjs')
  let todos=[],ledger=council.empty()
  const results=[]
  await fixture(signal,async({folder})=>{
    // Cold PowerShell startup alone can exceed 20s on a Windows VM. Only the fixture uses this limit.
    const ctx={folder,skillHome:path.join(folder,'skill-uji'),signal,agent:true,valid:()=>true,ask:async()=>true,timeout:60000,trash:full=>fs.rm(full),backups:fileUndo.createBackups({root:folder+'-cadangan'}),
      learning:{todos:async()=>todos,editTodos:async fn=>{fn(todos);return todos},council:async fn=>fn(ledger)},chats:async()=>[{title:'Chat uji',updatedAt:Date.now(),messages:[{role:'user',text:'Simpan kunci latihan di catatan.'}]}]}
    const data=text=>JSON.parse(text)
    const cases=[
      ['file.write',{path:'catatan/uji.md',content:'satu\ndua\n'},async()=>await fs.readFile(path.join(folder,'catatan','uji.md'),'utf8')==='satu\ndua\n'],
      ['file.edit',{path:'catatan/uji.md',old:'dua',new:'tiga'},async()=>await fs.readFile(path.join(folder,'catatan','uji.md'),'utf8')==='satu\ntiga\n'],
      ['file.read',{path:'catatan/uji.md'},text=>/ 2 {2}tiga/.test(text)],
      ['file.find',{pattern:'*.md'},text=>text==='1 file cocok\ncatatan/uji.md'],
      ['file.move',{from:'catatan/uji.md',to:'catatan/pindah.md'},async()=>await fs.readFile(path.join(folder,'catatan','pindah.md'),'utf8')==='satu\ntiga\n'],
      ['file.list',{folder:'catatan'},text=>text==='catatan · 0 folder, 1 file\npindah.md'],
      ['file.write',{path:'catatan/kode.js',content:'function satu() {\n}\nconst kunci = "AKIA'+'ABCDEFGHIJKLMNOP"\n'}],
      ['code.outline',{path:'catatan/kode.js'},text=>text.includes('    1  function satu')],
      ['code.secrets',{},text=>text.includes('catatan/kode.js:3')&&!text.includes('AKIA')],
      ['text.search',{text:'RAHASIA_CONTOH'},text=>text.startsWith('0 baris')],
      ['todo.add',{text:'periksa hasil'},text=>text==='1. [ ] periksa hasil'],
      ['todo.done',{number:1},text=>text.includes('[selesai]')],
      ['todo.list',{},text=>text.includes('periksa hasil')],
      ['council.run',{action:'start',question:'Berapa angka tidak hadir?',tier:'quick'},text=>data(text).run_id==='R1'],
      ['council.source',{title:'Buletin',url:'https://example.org/data',tier:'T1',role:'origin',opened:true},text=>data(text).source_id==='S1'],
      ['council.claim',{claim:'Turun dari 20% ke 15%',rq:'RQ1',source_ids:['S1'],locator:'Tabel 2',confidence:'High'},text=>data(text).claim_id==='C1'],
      ['council.audit',{report:'Lihat https://example.net/lain'},text=>data(text).verdict==='fail'&&data(text).blocking===1],
      ['council.ach',{hypotheses:['A','B'],evidence:[{item:'x',ratings:['I','C']}]},text=>data(text).least_inconsistent.join()==='B'],
      ['council.merge',{packets:['satu','dua'].map(producer=>({producer,findings:[{rq:'RQ1',claim:'Naik 2,5%',confidence:'High',source_ids:['S1']}],sources:[{id:'S1',url:'https://example.org/data'}]}))},text=>data(text).claim_groups[0].signal.startsWith('same origin')],
      ['council.checkpoint',{action:'save',name:'uji',goal:'Selesai',next:'Lanjut'},text=>data(text).saved==='uji'],
      ['council.note',{action:'remember',key:'uji',path:'catatan/pindah.md',note:'Baris kedua berisi tiga.'}],
      ['council.note',{action:'recall',key:'uji'},text=>data(text).status==='anchor-unchanged'],
      ['council.reference',{action:'search',query:'stopping rules research'},text=>data(text).matches[0].heading==='A2. Stopping Rules'],
      ['council.skill',{path:'catatan'},text=>data(text).ship===false&&!text.includes('AKIA')],
      ['council.prose',{text:'Di era digital, aplikasi ini sangat cepat.',language:'id'},text=>data(text).hit_count===2],
      ['council.contrast',{pairs:[{foreground:'#777777',background:'#FFFFFF'}]},text=>data(text).pairs[0].ratio===4.478],
      ['council.rate',{a_events:200,a_total:1000,a_unit:'janji',b_events:150,b_total:1000,b_unit:'janji'},text=>data(text).difference_b_minus_a_pct_points===-5],
      ['file.write',{path:'data/nilai.csv',content:'Nama;Jawaban 1;Jawaban 2;Nilai\nAni;1;1;90\nBudi;1;0;70\nCici;1;0;80\nDedi;0;0;60\n'}],
      ['file.write',{path:'data/server.log',content:'10:01 ERROR db 12 gagal\n10:02 ERROR db 13 gagal\n10:03 INFO siap\n'}],
      ['guru.nilai',{path:'data/nilai.csv',kkm:75,kolom:'Nilai'},text=>text.includes('Rata-rata 75 ')&&text.includes('remedial (2): Dedi 60, Budi 70')],
      ['guru.soal',{path:'data/nilai.csv'},text=>text.includes('Jawaban 1 · kesukaran 0,75 (mudah)')],
      ['guru.kelompok',{jumlah:2,nama:['A','B','C','D']},text=>text.includes('Kelompok 2: ')],
      ['data.ringkas',{path:'data/nilai.csv'},text=>text.includes('Nilai: jumlah 300')],
      ['it.subnet',{cidr:'192.168.1.70/26'},text=>text.includes('Broadcast: 192.168.1.127')],
      ['it.cron',{jadwal:'30 7 * * 1-5'},text=>(text.match(/07[.:]30/g)||[]).length===5],
      ['it.regex',{pola:'\\d+',teks:'12 dan 30'},text=>text.startsWith('2 cocok')],
      ['it.ubah',{aksi:'base64',teks:'halo'},text=>text==='aGFsbw=='],
      ['it.log',{path:'data/server.log'},text=>text.includes('Error 2x (baris 1 sampai 2)')],
      ['uang.cicilan',{pokok:100000000,bunga:12,bulan:24},text=>text.includes('Rp4.707.347')],
      ['uang.harga',{modal:10000,margin:20},text=>text.includes('harga jual Rp12.500')],
      ['uang.terbilang',{angka:1250000},text=>text.endsWith('Satu juta dua ratus lima puluh ribu rupiah')],
      ['kantor.tanggal',{dari:'2026-12-01',sampai:'2026-12-31'},text=>text.includes('Hari kerja: 23')],
      ['ukur.ubah',{nilai:100,dari:'c',ke:'f'},text=>text.endsWith('= 212 f')],
      ['riset.sampel',{populasi:1000},text=>text.includes('278 responden')&&text.includes('Slovin: 286')],
      ['tulis.statistik',{teks:'Satu dua tiga. Empat lima.'},text=>text.startsWith('5 kata')],
      ['file.write',{path:'skills/uji/SKILL.md',content:'---\nname: uji\ndescription: Skill latihan.\n---\n# Uji\nLangkah satu.\n'}],
      ['skill.daftar',{},text=>text.includes('- uji: Skill latihan.')],
      ['skill.lihat',{nama:'uji'},text=>text.includes('Langkah satu.')],
      ['file.write',{path:'data/nilai-baru.csv',content:'Nama;Jawaban 1;Jawaban 2;Nilai\nAni;1;1;95\nBudi;1;0;70\nCici;1;0;80\nEka;1;1;88\n'}],
      ['data.banding',{lama:'data/nilai.csv',baru:'data/nilai-baru.csv'},text=>text.includes('1 baru, 1 hilang, 1 berubah')&&text.includes('Nilai: 90 → 95')],
      ['kode.fungsi',{nama:'satu'},text=>text.startsWith('satu · 1 definisi, 0 pemakaian')&&text.includes('catatan/kode.js:1')],
      ['skill.buat',{nama:'Rekap Mingguan',deskripsi:'Rekap penjualan mingguan toko.',isi:'1. Baca tabel.\n2. Tulis totalnya.'},async()=>(await fs.readFile(path.join(folder,'skill-uji','rekap-mingguan','SKILL.md'),'utf8')).includes('2. Tulis totalnya.')],
      ['skill.hapus',{nama:'Rekap Mingguan'},async()=>!await fs.stat(path.join(folder,'skill-uji','rekap-mingguan')).catch(()=>false)],
      ['chat.cari',{kata:'kunci latihan'},text=>text.startsWith('1 pesan cocok')&&text.includes('Chat uji')],
      ...(process.platform==='win32'?[
        ['proses.daftar',{jumlah:5},text=>/proses berjalan · RAM bebas/.test(text)&&(text.match(/^- /gm)||[]).length===5],
        ['kode.jalankan',{kode:"require('fs').writeFileSync('hasil.txt','ok');console.log(6*7)"},async text=>text==='42'&&await fs.readFile(path.join(folder,'hasil.txt'),'utf8')==='ok'],
        ['suara.buat',{teks:'Halo, ini uji suara.',path:'suara/uji.wav'},async text=>text.startsWith('File suara suara/uji.wav')&&(await fs.stat(path.join(folder,'suara','uji.wav'))).size>1000],
      ]:[]),
      ...(process.platform==='win32'?[['shell.run',{command:'Write-Output siap'},text=>text==='Kode 0\nsiap']]:[])
    ]
    for(const [id,args,check] of cases){
      signal.throwIfAborted()
      activity(tools.get(id).title)
      const started=Date.now()
      let ok=false
      try{const text=await call(id,args,ctx);if(!check)continue;ok=await check(text)===true}catch{signal.throwIfAborted()}
      results.push({id,ok,ms:Date.now()-started})
    }
  })
  signal.throwIfAborted()
  for(const row of results)await learning?.recordStep?.(row.id,row.ok,row.ms,'practice').catch(()=>{})
  const passed=results.filter(row=>row.ok).length
  return {results,passed,total:results.length,text:'Latihan tool · '+passed+'/'+results.length+' lulus\n\n'+results.map(row=>'- '+tools.get(row.id).title+' · '+(row.ok?'Lulus':'Gagal')).join('\n')}
}
module.exports={catalog,tools,call,parse,describe,render,practice,validArgs,fetchPage,pageText,globRegex,privateAddress,blocked}
