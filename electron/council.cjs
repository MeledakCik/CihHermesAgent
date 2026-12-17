// Research and quality tools from the Hermes Council plugin (MIT), rewritten so the app needs no Python.
// Plugin tools: Copyright (c) 2026 Ival Ramzi Haikal. Guides, checkpoint and note design: Copyright (c) kasyaf-anugrah
// (deep-research-domain-council). Full license: council/LICENSE.
// Results keep the plugin's names and wording, so the same examples and prompts work in both places.
const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const {protectedFile}=require('./workspace-tools.cjs')

const empty=()=>({next:1,active:null,runs:{},checkpoints:{},notes:{}})
const today=()=>new Date().toLocaleDateString('sv-SE')
const list=value=>(value||[]).map(v=>String(v).trim()).filter(Boolean)
const need=(args,key)=>{const value=String(args[key]??'').trim();if(!value)throw Error("'"+key+"' wajib diisi.");return value}
const opt=(args,key)=>String(args[key]??'').trim()
// Keep the newest entries. Objects keep insertion order.
const cap=(rows,max)=>{for(const key of Object.keys(rows).slice(0,Math.max(0,Object.keys(rows).length-max)))delete rows[key]}

// ---- addresses --------------------------------------------------------------------------------
// Same page, same key: scheme, www, fragment, tracking parameters and a trailing slash do not matter.
function normUrl(value){
  const raw=String(value).trim()
  if(!/^https?:\/\//i.test(raw))return raw
  let url
  try{url=new URL(raw)}catch{return raw}
  const query=new URLSearchParams([...url.searchParams].filter(([key])=>!/^(?:utm_.*|fbclid|gclid|mc_cid|mc_eid|igshid)$/i.test(key))).toString()
  return 'https://'+url.host.replace(/^www\./,'')+url.pathname.replace(/\/+$/,'')+(query?'?'+query:'')
}
const searchPage=url=>/^https:\/\/(?:[a-z.]*google\.[a-z.]+\/(?:search|url)|[a-z.]*bing\.com\/search|duckduckgo\.com\/(?:html\/?)?\?|search\.(?:yahoo|brave)\.com\/search|[a-z.]*yandex\.[a-z]+\/search)/i.test(normUrl(url))

// ---- research run -----------------------------------------------------------------------------
const webCap=(tier,questions)=>({quick:4,standard:2+3*questions,deep:4+6*questions})[tier]
const budget=run=>{const used=run.searches+run.extracts;return {web_calls_used:used,web_calls_cap:run.cap,remaining:Math.max(0,run.cap-used)}}
const access=(run,source)=>run.opened[normUrl(source.url)]?'observed':source.opened?'self-reported':'lead'
function origin(sources,id){
  const seen=new Set()
  while(sources[id]?.origin_of&&!seen.has(id)){seen.add(id);id=sources[id].origin_of}
  return seen.has(id)?[...seen].sort()[0]:id
}
function active(state,id){
  const key=id?String(id).trim().toUpperCase():state.active
  if(id&&!/^R\d+$/.test(key))throw Error("run_id '"+id+"' tidak valid. Contohnya R1.")
  if(!key||!state.runs[key])throw Error(id?'Riset '+key+' tidak ada.':"Belum ada riset aktif. Panggil council.run dengan action 'start' dulu.")
  return [key,state.runs[key]]
}
function claimIssues(run,id,c){
  const {sources}=run,out=[]
  const unopened=c.source_ids.filter(i=>access(run,sources[i])==='lead')
  const origins=new Set(c.source_ids.map(i=>origin(sources,i)))
  const add=(level,text)=>out.push({level,message:id+': '+text})
  if(unopened.length===c.source_ids.length)add(c.pivotal?'blocking':'warning','no opened source supports this claim')
  else if(unopened.length)add('warning',unopened.join(', ')+' cited but not opened')
  if(c.confidence==='Very high'&&origins.size<2)add('blocking',"'Very high' needs more than one independent origin, found "+origins.size)
  if(['Very high','High'].includes(c.confidence)&&c.source_ids.every(i=>['T3','T4'].includes(sources[i].tier)))add('warning',"'"+c.confidence+"' rests only on T3/T4 sources")
  if(origins.size<c.source_ids.length)add('info',c.source_ids.length+' sources share '+origins.size+' origin(s); count origins, not links')
  if(c.pivotal&&run.tier!=='quick'&&!c.counter_check)add('warning','pivotal claim has no counter_check recorded')
  if(c.contradicted_by&&c.confidence==='Very high')add('blocking',"'Very high' while contradicting evidence is recorded")
  return out
}
function reportUrls(report){
  const found=new Set()
  for(let [raw] of report.matchAll(/https?:\/\/[^\s<>"'`\]|]+/g)){
    const trim=text=>text.replace(/[.,;:!?*_]+$/,'')
    raw=trim(raw)
    while(raw.endsWith(')')&&raw.split(')').length>raw.split('(').length)raw=trim(raw.slice(0,-1))
    found.add(raw)
  }
  return [...found]
}

// ---- packets from several AIs -----------------------------------------------------------------
const claimKey=text=>text.toLowerCase().replace(/(?<=\d)[.,](?=\d)/g,'\0').replace(/[^\p{L}\p{N}\p{M}_%\0]+/gu,' ').replaceAll('\0','.').trim()
function checkPacket(packet,name='packet'){
  if(!packet||typeof packet!=='object'||Array.isArray(packet))throw Error(name+' harus berupa satu objek JSON.')
  for(const key of ['producer','findings','sources'])if(!packet[key]||key!=='producer'&&!(Array.isArray(packet[key])&&packet[key].length))throw Error((packet.producer||name)+": '"+key+"' belum ada.")
  for(const [kind,keys] of [['sources',['id','url']],['findings',['rq','claim','confidence','source_ids']]])
    for(const [i,row] of packet[kind].entries()){
      const lacking=keys.filter(key=>!row||typeof row!=='object'||!row[key]||Array.isArray(row[key])&&!row[key].length)
      if(lacking.length)throw Error(packet.producer+': '+kind+' #'+(i+1)+' belum punya '+lacking.join(', ')+'.')
      if(kind==='findings'&&typeof row.claim!=='string')throw Error(packet.producer+': klaim #'+(i+1)+' harus berupa teks.')
    }
  return packet
}
const many=value=>value===undefined||value===null?[]:Array.isArray(value)?value:[value]

// ---- prose ------------------------------------------------------------------------------------
const prose={
  en:[
    ['throat-clearing opener',/^\s*(?:great question|certainly|absolutely|of course)\b[!,.]|in this article,? we will|in today's [\w\s-]{0,40}(?:world|landscape|era)/gi],
    ['inflated vocabulary',/\b(?:delv(?:e|es|ing)|tapestry|realm|landscape|testament|pivotal|intricate|multifaceted|foster(?:s|ing)?|underscor(?:e|es|ing)|showcas(?:e|es|ing)|seamless(?:ly)?|cutting-edge|leverag(?:e|es|ing))\b/gi],
    ["not X, it's Y contrast",/\b(?:isn't|is not|it's not|not) (?:just|only|merely)\b[^.\n]{1,80}(?:it's|it is|but)\b/gi],
    ['empty summary',/\b(?:in conclusion|to sum up|in summary|overall,)/gi],
    ['hedging stack',/\b(?:may|might|could) (?:potentially|possibly|perhaps)\b/gi],
    ['unmeasured adjective',/\b(?:blazing(?:ly)? fast|highly scalable|robust|significant(?:ly)?)\b/gi]
  ],
  id:[
    ['pembuka basa-basi',/^\s*(?:pertanyaan (?:yang )?bagus|tentu saja|tentu)\s*[!,.]|(?:pada|dalam) artikel ini,? kita akan|di era (?:digital|modern|globalisasi)/gi],
    ['kosakata berlebihan',/\b(?:lanskap|memainkan peran (?:penting|krusial)|solusi inovatif|tak terbantahkan|menyelami|revolusioner|mulus dan efisien)\b/gi],
    ['kontras bukan sekadar X',/\bbukan (?:hanya|sekadar|cuma)\b[^.\n]{1,80}\b(?:tetapi|tapi|melainkan|namun)\b|\btidak hanya\b[^.\n]{1,80}\b(?:tetapi|tapi) juga\b/gi],
    ['penutup kosong',/\b(?:sebagai kesimpulan|kesimpulannya|secara keseluruhan),/gi],
    ['ragu bertumpuk',/\b(?:mungkin|barangkali) (?:berpotensi|bisa jadi|saja dapat)\b/gi],
    ['sifat tanpa ukuran',/\b(?:sangat cepat|sangat signifikan|secara signifikan|super canggih)\b/gi]
  ]
}
const emoji=/[\u{1F300}-\u{1FAFF}☀-➿]/u
const word=/[\p{L}\p{N}\p{M}_]+/gu

// ---- contrast and rates -----------------------------------------------------------------------
function hex(value){
  let raw=String(value??'').trim().replace(/^#+/,'')
  if(!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(raw))throw Error("'"+value+"' bukan warna hex seperti #1A2B3C.")
  if(raw.length<6)raw=[...raw].map(c=>c+c).join('')
  const parts=raw.match(/../g).map(part=>parseInt(part,16))
  return [parts.slice(0,3),parts.length===4?parts[3]/255:1]
}
const luminance=rgb=>{const [r,g,b]=rgb.map(c=>c/255<=0.04045?c/255/12.92:((c/255+0.055)/1.055)**2.4);return 0.2126*r+0.7152*g+0.0722*b}
const Z=1.959963984540054
function wilson(events,total){
  const p=events/total,d=1+Z*Z/total,centre=(p+Z*Z/(2*total))/d
  const half=Z*Math.sqrt(p*(1-p)/total+Z*Z/(4*total*total))/d
  return [Math.max(0,centre-half),Math.min(1,centre+half)]
}
const pct=value=>Number((100*value).toFixed(3))

// ---- plugin and skill audit -------------------------------------------------------------------
const points={CRITICAL:40,HIGH:25,MEDIUM:15,LOW:5}
const secret=/(?:sk-[\w-]{20,}|gsk_\w{20,}|ghp_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|AIza[\w-]{35}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/gi
const rules=[
  ['CRITICAL','pipe-to-shell',/\b(?:curl|wget|iwr|invoke-webrequest)\b[^\n|]*\|\s*(?:sudo\s+)?(?:(?:ba|z|da)?sh|python3?|node|iex)\b/i,'Download, verify a SHA-256, then run.'],
  ['CRITICAL','credential-file-read',/(?:\/etc\/(?:passwd|shadow)\b|~?\/\.ssh\/(?:id_|authorized|config)|\.aws\/credentials|(?:cat|open|read\w*|source|get-content)\b[^\n]{0,40}['"\s/(]\.env\b(?!\.example))/i,'Remove the read, or ask the user for the one value needed.'],
  ['CRITICAL','fork-bomb',/:\(\)\s*\{\s*:\|:&\s*\}\s*;:/,'Remove it.'],
  ['HIGH','shell-true',/\bshell\s*=\s*True\b|\bos\.system\s*\(|\bchild_process\b[^\n]*\bexec\b|\bexecSync\s*\(/i,'Pass an argument list without a shell.'],
  ['HIGH','sudo',/(?:^|[\s;&|("'])sudo\s+\w/i,'Run without elevated rights.'],
  ['HIGH','hardcoded-secret',new RegExp(secret.source,'i'),'Revoke the key and load it from the environment.'],
  ['MEDIUM','chmod-777',/\bchmod\s+(?:-R\s+)?0?777\b|0o777\b/i,'Grant only the rights needed.'],
  ['MEDIUM','unverified-download',/\b(?:curl|wget)\b[^\n|]*\s(?:-o|-O|--output)\b/i,'Check a published SHA-256 after the download.'],
  ['LOW','secret-in-output',/\b(?:echo|print|console\.log)\b[^\n]*\b(?:api_?key|secret|password|token)\b/i,'Mask the value.']
]
const codeFile=/\.(?:py|sh|bash|[cm]?js|ts|ps1|rb|php|pl)$/i,dataFile=/\.(?:md|mdc|json|ya?ml|toml|txt)$/i
// Python text with string contents (and optionally comments) blanked, so a pattern inside a literal can be told apart.
function maskPython(source,comments=false){
  let out='',i=0
  const blank=text=>text.replace(/[^\n]/g,' ')
  while(i<source.length){
    const open=/^([a-z]{0,2})('''|"""|'|")/i.exec(source.slice(i,i+5))
    if(open&&!/\w/.test(source[i-1]||'')&&/^(?:[rbuft]|rb|br|rf|fr|rt|tr)?$/i.test(open[1])){
      const quote=open[2],formatted=/[ft]/i.test(open[1])
      let end=i+open[0].length,depth=0,text=blank(open[0])
      while(end<source.length&&(depth||!source.startsWith(quote,end))){
        const c=source[end]
        if(c==='\\'&&!depth){text+=blank(source.slice(end,end+2));end+=2;continue}
        if(c==='\n'&&quote.length===1)break
        if(formatted&&!depth&&(source.startsWith('{{',end)||source.startsWith('}}',end))){text+='  ';end+=2;continue}
        if(formatted&&c==='{')depth++
        // The expression inside an f-string is code and stays visible.
        text+=depth?c:c==='\n'?'\n':' '
        if(depth&&c==='}')depth--
        end++
      }
      const close=source.startsWith(quote,end)?quote.length:0
      out+=text+' '.repeat(close)
      i=end+close
    }else if(source[i]==='#'){
      const end=source.indexOf('\n',i),part=source.slice(i,end<0?undefined:end)
      out+=comments?blank(part):part
      i+=part.length
    }else out+=source[i++]
  }
  return out
}
const runsCode=/\b(?:open|read_text|system|popen|run|call|check_call|check_output|exec)\s*\(/i
function scanFile(source,rel){
  source=source.replace(/\r\n?/g,'\n')
  const lines=source.split('\n')
  if(lines.at(-1)==='')lines.pop()
  const type=path.extname(rel).toLowerCase()
  const python=type==='.py',shell=['.sh','.bash'].includes(type),notes=['.md','.mdc'].includes(type)
  const masked=python?maskPython(source).split('\n'):lines
  const found=[]
  let fenced=false
  for(const [i,line] of lines.entries()){
    if(line.length>20000)continue
    if(notes&&/^\s*(?:```|~~~)/.test(line)){fenced=!fenced;continue}
    for(const [severity,rule,pattern,fix] of rules)if(pattern.test(line)){
      // Prose, or a Python literal that nothing on its line runs, goes to a person and not into the score.
      const quoted=!fenced&&(notes||type==='.txt'),literal=!pattern.test(masked[i]||'')&&!runsCode.test(line)
      found.push({severity,rule,line:i+1,text:line,fix,scored:rule==='hardcoded-secret'||!(quoted||literal)})
    }
    if(['.js','.mjs','.cjs','.ts','.php'].includes(type)&&/(?<![\w.])eval\s*\(|new\s+Function\s*\(/.test(line)||shell&&/^\s*eval\s/.test(line))
      found.push({severity:'CRITICAL',rule:'eval',line:i+1,text:line,fix:'Parse the data instead of running it.',scored:true})
  }
  if(python)for(const [i,line] of maskPython(source,true).split('\n').entries())if(/(?<![\w.])(?<!\bdef\s)(?:eval|exec)\s*\(/.test(line))
    found.push({severity:'CRITICAL',rule:'eval',line:i+1,text:lines[i],fix:'Parse the data instead of running it.',scored:true})
  if(shell&&!/set -\w*e/.test(source))found.push({severity:'LOW',rule:'no-strict-mode',line:1,text:lines[0]||'',fix:'Add set -euo pipefail.',scored:true})
  return found.map(row=>({...row,file:rel,text:row.text.trim().replace(secret,'[REDACTED]').slice(0,160)}))
}

// ---- guides -----------------------------------------------------------------------------------
let guides
async function documents(){
  return guides??=(async()=>{
    const folder=path.join(__dirname,'council'),rows=new Map()
    for(const name of (await fs.readdir(folder)).filter(name=>name.endsWith('.md')).sort())
      rows.set(name.slice(0,-3),(await fs.readFile(path.join(folder,name),'utf8')).replace(/\r\n/g,'\n'))
    return rows
  })().catch(error=>{guides=undefined;throw error})
}
function sections(body){
  const marks=[]
  let fenced=false,at=0
  for(const line of body.split(/(?<=\n)/)){
    if(/^\s*```/.test(line))fenced=!fenced
    const m=fenced?null:/^(#{1,6})\s+(.+)/.exec(line)
    if(m)marks.push({level:m[1].length,heading:m[2].trim(),start:at})
    at+=line.length
  }
  return marks.map((row,i)=>({...row,end:marks.slice(i+1).find(next=>next.level<=row.level)?.start??body.length,own:marks[i+1]?.start??body.length}))
}

const format='usage-limit-recovery/1'
const reading={
  prose:'Patterns are prompts to reread, not errors. Keep a word when it is the accurate one. This does not detect AI authorship.',
  ach:'Fewest inconsistencies wins, not most consistencies. Verify each linchpin before concluding.'
}
module.exports=({locate,readText,denied,secretsIn,git})=>{
  const ledger=({learning},fn)=>{
    if(!learning?.council)throw Error('Aktifkan Training dan memori proyek terlebih dahulu.')
    return learning.council(fn)
  }
  // Keys never belong in a ledger, a checkpoint or a fact.
  const clean=args=>{if(secretsIn(JSON.stringify(args),false).length)throw Error('Catatan ini terlihat memuat kunci akses, jadi tidak disimpan.')}
  async function folderIn(folder,name){
    const root=await fs.realpath(folder),full=path.resolve(root,String(name||'.').trim().replace(/^["']|["']$/g,'')),rel=path.relative(root,full)
    if(rel.startsWith('..')||path.isAbsolute(rel)||rel.split(path.sep).some(part=>part&&protectedFile(part)))throw Error('Folder harus berada di dalam proyek.')
    const stat=await fs.lstat(full).catch(()=>null)
    if(!stat?.isDirectory()||(await fs.realpath(full)).toLowerCase()!==full.toLowerCase())throw Error('Folder plugin tidak ditemukan di proyek.')
    return full
  }
  const fingerprint=async(folder,name)=>{
    const file=await locate(folder,name)
    if((await fs.stat(file.full)).size>50_000_000)throw Error('File acuan terlalu besar.')
    return {rel:file.rel,checksum:createHash('sha256').update(await fs.readFile(file.full)).digest('hex')}
  }
  const tools={
    async 'council.run'(args,ctx){
      const {action}=args
      if(action==='start'){
        clean(args)
        const question=need(args,'question'),tier=args.tier||'standard',subs=list(args.sub_questions)
        if(!subs.length)subs.push(question)
        return ledger(ctx,state=>{
          const id='R'+state.next++
          const run=state.runs[id]={question,decision:opt(args,'decision'),tier,requirements:list(args.requirements),rqs:Object.fromEntries(subs.map((text,i)=>['RQ'+(i+1),text])),
            created:today(),cap:args.web_call_cap||webCap(tier,subs.length),searches:0,extracts:0,extensions:[],opened:{},sources:{},claims:{}}
          state.active=id
          cap(state.runs,20)
          return {run_id:id,tier,rqs:run.rqs,budget:budget(run),next:'Search for the primary source, open it, then log it with council_source.'}
        })
      }
      return ledger(ctx,state=>{
        if(action==='list')return {runs:Object.entries(state.runs).reverse().map(([id,r])=>({run_id:id,question:r.question,tier:r.tier,created:r.created,sources:Object.keys(r.sources).length,claims:Object.keys(r.claims).length}))}
        if(action==='switch')need(args,'run_id')
        const [id,run]=active(state,args.run_id)
        if(action==='switch')state.active=id
        if(action==='extend'){
          const reason=need(args,'reason')
          if(!args.web_call_cap||args.web_call_cap<=run.cap)throw Error('web_call_cap harus di atas batas sekarang, yaitu '+run.cap+'.')
          run.extensions.push({from:run.cap,to:args.web_call_cap,reason})
          run.cap=args.web_call_cap
        }
        return {run_id:id,question:run.question,decision:run.decision,tier:run.tier,requirements:run.requirements,rqs:run.rqs,budget:budget(run),extensions:run.extensions,
          sources:Object.entries(run.sources).map(([key,s])=>({id:key,title:s.title,url:s.url,tier:s.tier,access:access(run,s)})),claims:Object.entries(run.claims).map(([key,c])=>({id:key,...c}))}
      })
    },
    async 'council.source'(args,ctx){
      clean(args)
      const url=need(args,'url'),title=need(args,'title'),role=args.role||'unknown',parent=opt(args,'origin_of').toUpperCase()
      if(searchPage(url))throw Error('Halaman hasil pencarian bukan sumber. Buka halaman tujuannya lalu catat alamat itu.')
      return ledger(ctx,state=>{
        const [,run]=active(state,args.run_id),{sources}=run
        const old=Object.keys(sources).find(id=>normUrl(sources[id].url)===normUrl(url)),id=old||'S'+(Object.keys(sources).length+1)
        if(!old&&Object.keys(sources).length>=200)throw Error('Daftar sumber riset ini penuh.')
        if(parent&&(!Object.hasOwn(sources,parent)||parent===id))throw Error('origin_of harus menyebut sumber lain yang sudah dicatat: '+(Object.keys(sources).join(', ')||'belum ada')+'.')
        if(parent&&role==='origin')throw Error("Sumber yang mengulang sumber lain tidak bisa berperan 'origin'.")
        sources[id]={title,url,tier:args.tier,role,publisher:opt(args,'publisher'),date:opt(args,'date'),origin_of:parent||null,opened:args.opened===true,accessed:today()}
        const how=access(run,sources[id])
        return {source_id:id,updated:!!old,access:how,origin:origin(sources,id),budget:budget(run),
          ...(how==='lead'?{warning:'Not opened yet. Open the page before any claim cites it.'}:how==='self-reported'&&/^http/i.test(url)?{warning:'No successful web_extract of this URL was observed in this run.'}:{})}
      })
    },
    async 'council.claim'(args,ctx){
      clean(args)
      return ledger(ctx,state=>{
        const [,run]=active(state,args.run_id)
        let id=opt(args,'claim_id').toUpperCase()
        if(id&&!Object.hasOwn(run.claims,id))throw Error('Klaim '+id+' tidak ada.')
        if(args.drop){
          if(!id)throw Error("'claim_id' wajib diisi untuk membatalkan klaim.")
          run.claims[id].status='dropped'
          return {claim_id:id,status:'dropped'}
        }
        const merged={...run.claims[id],...args},rq=need(merged,'rq').toUpperCase()
        if(!Object.hasOwn(run.rqs,rq))throw Error('rq harus salah satu dari: '+Object.keys(run.rqs).join(', ')+'.')
        const ids=list(merged.source_ids).map(key=>key.toUpperCase()),unknown=ids.filter(key=>!Object.hasOwn(run.sources,key))
        if(!ids.length)throw Error("'source_ids' perlu minimal satu sumber.")
        if(unknown.length)throw Error('Sumber '+unknown.join(', ')+' belum dicatat. Catat dulu dengan council.source.')
        if(!merged.confidence)throw Error("'confidence' wajib diisi.")
        if(!id&&Object.keys(run.claims).length>=200)throw Error('Daftar klaim riset ini penuh.')
        const claim={claim:need(merged,'claim'),rq,source_ids:ids,locator:need(merged,'locator'),confidence:merged.confidence,reason:opt(merged,'reason'),pivotal:merged.pivotal===true,
          counter_check:opt(merged,'counter_check'),contradicted_by:opt(merged,'contradicted_by'),status:'kept'}
        id||='C'+(Object.keys(run.claims).length+1)
        run.claims[id]=claim
        return {claim_id:id,independent_origins:new Set(ids.map(key=>origin(run.sources,key))).size,issues:claimIssues(run,id,claim)}
      })
    },
    async 'council.ach'({hypotheses,evidence}){
      const names=list(hypotheses)
      if(names.length<2)throw Error('Berikan minimal dua dugaan yang bersaing.')
      const rows=evidence.map(({item,ratings},i)=>{
        if(!item.trim()||ratings.length!==names.length)throw Error('Bukti '+(i+1)+' perlu '+names.length+' nilai, masing-masing C, I, atau N.')
        return [item.trim(),ratings]
      })
      if(!rows.length)throw Error('Berikan minimal satu bukti.')
      const leaders=part=>{
        const scores=names.map((_,h)=>part.filter(([,r])=>r[h]==='I').length),low=Math.min(...scores)
        return [scores,[...new Set(names.filter((_,h)=>scores[h]===low))].sort()]
      }
      const [scores,best]=leaders(rows)
      const linchpins=rows.flatMap(([item],i)=>{const [,without]=leaders(rows.filter((_,n)=>n!==i));return without.join('\0')===best.join('\0')?[]:[{item,leaders_without_it:without}]})
      return {ranking:names.map((hypothesis,h)=>({hypothesis,inconsistencies:scores[h]})).sort((a,b)=>a.inconsistencies-b.inconsistencies),least_inconsistent:best,tie:best.length>1,linchpins,
        not_diagnostic:rows.filter(([,r])=>new Set(r).size===1).map(([item])=>item),reading:reading.ach}
    },
    async 'council.audit'(args,ctx){
      let report=opt(args,'report')
      if(!report&&args.report_path){
        const file=await locate(ctx.folder,args.report_path)
        if(!/\.(?:md|txt|html|tex)$/i.test(file.rel))throw Error('Draf harus berupa file .md, .txt, .html, atau .tex.')
        report=await readText(file.full)
      }
      return ledger(ctx,state=>{
        const [id,run]=active(state,args.run_id)
        const kept=Object.entries(run.claims).filter(([,c])=>c.status==='kept')
        const issues=kept.flatMap(([key,c])=>claimIssues(run,key,c)),add=(level,message)=>issues.push({level,message})
        const open=list(args.unresolved_rqs).map(key=>key.toUpperCase())
        for(const [rq,question] of Object.entries(run.rqs)){
          if(open.includes(rq))add('info',rq+' declared unresolved; say so in the report')
          else if(!kept.some(([,c])=>c.rq===rq))add('blocking',rq+' has no claim: '+question)
        }
        const spent=budget(run)
        if(spent.web_calls_used>spent.web_calls_cap)add('warning','web calls '+spent.web_calls_used+' exceed the cap of '+spent.web_calls_cap)
        if(report){
          const known=new Map(Object.entries(run.sources).map(([key,s])=>[normUrl(s.url),key])),cited=new Set(kept.flatMap(([,c])=>c.source_ids))
          for(const url of reportUrls(report)){
            const key=known.get(normUrl(url))
            if(searchPage(url))add('blocking','report cites a search-results page: '+url)
            else if(!key)add('blocking','report cites a URL that is not in the source log: '+url)
            else if(access(run,run.sources[key])==='lead')add('blocking','report cites '+key+', which was never opened: '+url)
            else if(!cited.has(key))add('warning','report cites '+key+', but no kept claim uses it: '+url)
          }
        }
        const states=Object.values(run.sources).map(s=>access(run,s)),blocking=issues.filter(row=>row.level==='blocking').length
        return {run_id:id,verdict:blocking?'fail':'pass',blocking,issues,budget:spent,claims_kept:kept.length,
          sources:Object.fromEntries(['observed','self-reported','lead'].map(key=>[key,states.filter(value=>value===key).length])),
          independent_origins:new Set(Object.keys(run.sources).map(key=>origin(run.sources,key))).size,report_checked:!!report,
          not_checked:'Whether each passage really says what the claim says. Re-read pivotal passages.'}
      })
    },
    async 'council.merge'(args,{folder}){
      const packets=(args.packets||[]).map(packet=>checkPacket(packet))
      for(const name of list(args.paths)){
        const file=await locate(folder,name)
        if(!/\.json$/i.test(file.rel))throw Error(file.rel+' harus berupa file .json.')
        let packet
        try{packet=JSON.parse((await readText(file.full)).replace(/^﻿/,''))}catch(error){throw Error(error instanceof SyntaxError?file.rel+' bukan JSON yang valid.':error.message)}
        packets.push(checkPacket(packet,file.rel))
      }
      if(packets.length<2)throw Error('Berikan minimal dua paket riset.')
      const groups=new Map(),gaps=[],contradictions=[],problems=[]
      for(const packet of packets){
        const sources=Object.fromEntries(packet.sources.map(s=>[s.id,s]))
        for(const f of packet.findings){
          const key=claimKey(f.claim),g=groups.get(key)||{claim:f.claim,runs:new Set(),origins:new Set(),confidence:[],rqs:new Set()}
          groups.set(key,g)
          g.runs.add(packet.producer);g.confidence.push(f.confidence);g.rqs.add(f.rq)
          for(const id of list(many(f.source_ids))){
            if(!Object.hasOwn(sources,id)){problems.push(packet.producer+': finding cites unknown source '+id);continue}
            g.origins.add(normUrl((sources[origin(sources,id)]||sources[id]).url))
          }
        }
        gaps.push(...list(many(packet.gaps)).map(gap=>packet.producer+': '+gap))
        contradictions.push(...many(packet.contradictions).filter(c=>c&&typeof c==='object').map(c=>({producer:packet.producer,...c})))
      }
      return {packets:packets.length,claim_groups:[...groups.values()].sort((a,b)=>b.origins.size-a.origins.size||b.runs.size-a.runs.size).map(g=>({claim:g.claim,rqs:[...g.rqs].sort(),runs:[...g.runs].sort(),independent_origins:[...g.origins].sort(),confidence:g.confidence,
        signal:g.runs.size>1?g.origins.size>1?'corroborated: verify, then reassess confidence':'same origin repeated: no extra confidence':'single run: verify if pivotal'})),
      contradictions,gaps,problems,not_checked:'Claims are grouped by wording only. Match paraphrases yourself and open pivotal sources.'}
    },
    async 'council.checkpoint'(args,ctx){
      if(args.action==='list')return ledger(ctx,state=>({checkpoints:Object.keys(state.checkpoints).sort()}))
      const name=need(args,'name').toLowerCase()
      if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(name))throw Error("Nama progres hanya boleh memakai huruf, angka, '-' dan '_'.")
      if(args.action==='read')return ledger(ctx,state=>{
        if(!Object.hasOwn(state.checkpoints,name))throw Error("Belum ada progres bernama '"+name+"'.")
        return state.checkpoints[name]
      })
      clean(args)
      const complete=args.complete===true
      if(complete&&opt(args,'next'))throw Error("Pakai 'next' atau 'complete', jangan keduanya.")
      const note={format,goal:need(args,'goal'),next:complete?null:need(args,'next'),verified:list(args.verified),pending:list(args.pending),unverified:list(args.unverified)}
      if(complete&&(note.pending.length||note.unverified.length||!note.verified.length))throw Error('Progres selesai perlu hasil yang sudah dicek, tanpa sisa atau hal yang belum pasti.')
      return ledger(ctx,state=>{
        delete state.checkpoints[name]
        state.checkpoints[name]=note
        cap(state.checkpoints,40)
        return {saved:name,complete,next:note.next}
      })
    },
    async 'council.note'(args,ctx){
      const key=opt(args,'key')
      if(args.action==='recall'){
        if(!key)return ledger(ctx,state=>{const keys=Object.keys(state.notes).sort().filter(name=>name>opt(args,'after'));return {keys:keys.slice(0,20),more:keys.length>20}})
        const row=await ledger(ctx,state=>Object.hasOwn(state.notes,key)?state.notes[key]:null)
        if(!row)return {key,status:'unknown'}
        const status=await fingerprint(ctx.folder,row.path).then(now=>now.checksum===row.checksum?'anchor-unchanged':'anchor-changed',error=>/tidak ditemukan/.test(error.message)?'anchor-missing':'anchor-unavailable')
        return {key,note:row.note,path:row.path,recorded_head:row.head,status}
      }
      need(args,'key')
      if(args.action==='forget'){
        if(!await ledger(ctx,state=>Object.hasOwn(state.notes,key)))return {key,removed:false}
        if(!await ctx.ask({kind:'terminal',title:'Hapus fakta '+key+'?',info:'Fakta proyek di laptop ini',detail:key,button:'Hapus'}))return denied('Dibatalkan. Fakta tidak dihapus.')
        return ledger(ctx,state=>({key,removed:delete state.notes[key]}))
      }
      clean(args)
      const note=need(args,'note'),anchor=await fingerprint(ctx.folder,need(args,'path'))
      if(!await ctx.ask({kind:'terminal',title:'Simpan fakta '+key+'?',info:'Disimpan terenkripsi di laptop ini dan terikat ke '+anchor.rel,detail:note,button:'Simpan'}))return denied('Dibatalkan. Fakta tidak disimpan.')
      ctx.signal.throwIfAborted()
      if((await fingerprint(ctx.folder,anchor.rel)).checksum!==anchor.checksum)throw Error('File acuan berubah saat menunggu persetujuan.')
      const head=await git(ctx.folder,['rev-parse','--verify','--quiet','HEAD'],{signal:ctx.signal}).then(text=>text.trim()||null,()=>null)
      return ledger(ctx,state=>{
        if(!Object.hasOwn(state.notes,key)&&Object.keys(state.notes).length>=200)throw Error('Daftar fakta proyek penuh.')
        state.notes[key]={note,path:anchor.rel,checksum:anchor.checksum,head}
        return {saved:key}
      })
    },
    async 'council.reference'(args){
      // The recorded plugin calls (scripts/test-v15.cjs) were made before the agent-*.md training pack was added.
      const docs=process.env.CIK_COUNCIL_PLUGIN_GUIDES_ONLY==='1'?new Map([...await documents()].filter(([name])=>!name.startsWith('agent-'))):await documents(),action=args.action
      if(action==='search'){
        const words=(need(args,'query').toLowerCase().match(word)||[]).filter(w=>w.length>2||/^\d+$/.test(w))
        if(!words.length)throw Error("'query' perlu kata dengan tiga huruf atau lebih.")
        const chunks=[...docs].flatMap(([document,body])=>sections(body).map(s=>({document,heading:s.heading,text:body.slice(s.start,s.own).toLowerCase()})))
        // Rare words decide the match, so "matrix" does not outrank "hypotheses".
        const weight=new Map(words.map(w=>[w,Math.log(1+chunks.length/(1+chunks.filter(c=>c.text.includes(w)).length))]))
        const scored=chunks.map(c=>({c,score:words.reduce((n,w)=>c.text.includes(w)?n+weight.get(w)*(1+0.2*Math.min(c.text.split(w).length-1,5)+c.heading.toLowerCase().includes(w)):n,0)})).filter(row=>row.score).sort((a,b)=>b.score-a.score)
        return {matches:scored.slice(0,8).map(({c})=>({document:c.document,heading:c.heading,chars:[...c.text].length})),next:"Use action 'read' with document and heading."}
      }
      let name=need(args,'document').replace(/\.md$/,'')
      if(!docs.has(name)){
        const part=name.toLowerCase().replace(/^part[- ]/,''),names=[...docs.keys()]
        let close=names.filter(d=>d.startsWith('part-'+part+'-'))
        if(!close.length)close=names.filter(d=>d.includes(name.toLowerCase()))
        if(close.length!==1)throw Error("Dokumen '"+name+"' tidak jelas. Pilihan: "+(close.length?close:names.sort()).join(', ')+'.')
        name=close[0]
      }
      let body=docs.get(name),heading=null
      const found=sections(body)
      if(action==='outline')return {document:name,chars:[...body].length,headings:found.map(s=>({heading:s.heading,chars:[...body.slice(s.start,s.end)].length}))}
      const wanted=opt(args,'heading').toLowerCase()
      if(wanted){
        const hit=found.find(s=>s.heading.toLowerCase()===wanted)||found.find(s=>s.heading.toLowerCase().includes(wanted))
        if(!hit)throw Error('Judul itu tidak ada di '+name+". Pakai action 'outline'.")
        heading=hit.heading
        body=body.slice(hit.start,hit.end)
      }
      const offset=args.offset||0,content=body.slice(offset,offset+Math.min(args.max_chars||6000,20000)),next=offset+content.length
      return {document:name,heading,content,next_offset:next<body.length?next:null}
    },
    async 'council.skill'({path:name},ctx){
      const root=await folderIn(ctx.folder,name),files=[]
      let skipped=0
      const walk=async(folder,prefix)=>{
        for(const entry of (await fs.readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:1)){
          ctx.signal.throwIfAborted()
          if(entry.isSymbolicLink()||['.git','node_modules','__pycache__','.venv'].includes(entry.name))continue
          const rel=prefix+entry.name,full=path.join(folder,entry.name)
          if(entry.isDirectory())await walk(full,rel+'/')
          else if(!entry.isFile())continue
          // Secret files stay closed, as in every other tool.
          else if(protectedFile(entry.name)||!codeFile.test(rel)&&!dataFile.test(rel)||(await fs.stat(full)).size>1_000_000)skipped++
          else if(files.push({rel,text:(await fs.readFile(full)).toString('utf8')})>2000)throw Error('Lebih dari 2000 file. Pilih satu folder plugin atau skill.')
        }
      }
      await walk(root,'')
      const findings=files.flatMap(file=>scanFile(file.text,file.rel)),order=Object.keys(points)
      const scored=findings.filter(f=>f.scored).sort((a,b)=>order.indexOf(a.severity)-order.indexOf(b.severity)),review=findings.filter(f=>!f.scored)
      const security=Math.max(0,100-[...new Set(scored.map(f=>f.severity+' '+f.rule))].reduce((n,key)=>n+points[key.split(' ')[0]],0))
      const skills=files.filter(file=>/(?:^|\/)SKILL\.md$/.test(file.rel)),top=await fs.readdir(root),checks={}
      if(skills.length){
        checks['frontmatter has name and description']=skills.every(file=>{const head=/^---\s*\n([\s\S]*?)\n---/.exec(file.text.replace(/\r\n/g,'\n'))?.[1]||'';return /^name:/m.test(head)&&/^description:/m.test(head)})
        const links=skills.flatMap(file=>[...file.text.matchAll(/`((?:references|scripts)\/[\w./-]+\.\w+)`/g)].map(m=>path.resolve(root,path.dirname(file.rel),m[1])))
        checks['referenced files exist']=(await Promise.all(links.map(full=>full.startsWith(root+path.sep)&&fs.stat(full).then(s=>s.isFile(),()=>false)))).every(Boolean)
      }
      const pins=files.filter(file=>/(?:^|\/)requirements[^/]*\.txt$/.test(file.rel))
      if(pins.length)checks['dependencies pinned']=pins.flatMap(file=>file.text.split(/\r?\n/)).filter(line=>line.trim()&&!/^\s*[#-]/.test(line)).every(line=>line.includes('=='))
      checks['license stated']=top.some(item=>/^license/i.test(item))||skills.some(file=>/^license:/im.test(file.text))
      checks['readme or instructions present']=skills.length>0||top.some(item=>/^readme/i.test(item))
      const quality=Math.round(100*Object.values(checks).filter(Boolean).length/Object.keys(checks).length),overall=Math.round(0.6*security+0.4*quality)
      return {security,quality,overall,ship:overall>=80&&!scored.some(f=>['CRITICAL','HIGH'].includes(f.severity)),
        findings:scored.slice(0,40).map(({severity,rule,file,line,text,fix})=>({severity,rule,file,line,text,fix})),finding_count:scored.length,quality_checks:checks,
        mentions_to_review:review.slice(0,15).map(({rule,file,line,text})=>({rule,file,line,text})),mention_count:review.length,files_scanned:files.length,files_skipped:skipped,
        not_checked:'Pattern scan only: each rule is deducted once, and obfuscated code, hidden instructions and binary files are not analysed. Read the scripts and hooks before installing.'}
    },
    async 'council.prose'(args,ctx){
      const body=args.path?await readText((await locate(ctx.folder,args.path)).full):need(args,'text')
      const language=args.language||'id',hits=[]
      for(const [i,line] of body.split(/\r?\n/).entries()){
        for(const [issue,pattern] of prose[language])for(const m of line.matchAll(pattern))hits.push({line:i+1,issue,text:m[0].trim()})
        const face=emoji.exec(line)
        if(face)hits.push({line:i+1,issue:'emoji',text:face[0]})
      }
      const plain=body.replace(/```[\s\S]*?```/g,'')
      const lengths=plain.split(/(?<=[.!?])\s+/).map(s=>(s.match(word)||[]).length).filter(Boolean),words=lengths.reduce((a,b)=>a+b,0)
      const notes=[],dashes=plain.split('—').length-1,bolds=(plain.match(/\*\*[^*\n]+\*\*/g)||[]).length
      if(words&&dashes>=3&&dashes*100/words>1)notes.push(dashes+' em dashes in '+words+' words')
      if(words&&bolds>=4&&bolds*100/words>3)notes.push(bolds+' bold spans in '+words+' words')
      const mean=words/lengths.length
      if(lengths.length>=6&&Math.sqrt(lengths.reduce((n,x)=>n+(x-mean)**2,0)/lengths.length)<0.25*mean)notes.push('sentences are almost all the same length')
      return {words,sentences:lengths.length,hit_count:hits.length,hits:hits.slice(0,60),notes,reading:reading.prose}
    },
    async 'council.contrast'({pairs}){
      if(!pairs.length)throw Error('Berikan minimal satu pasang warna.')
      const required={text:4.5,large_text:3,ui:3}
      const out=pairs.map(({foreground,background,kind='text'})=>{
        const [front,alpha]=hex(foreground),[back,solid]=hex(background)
        if(solid<1)throw Error('Warna latar harus pekat. Berikan warna akhirnya.')
        const [light,dark]=[luminance(front.map((c,i)=>c*alpha+back[i]*(1-alpha))),luminance(back)].sort((a,b)=>b-a),ratio=(light+0.05)/(dark+0.05)
        return {foreground,background,kind,ratio:Math.floor(ratio*1000)/1000,required:required[kind],pass:ratio>=required[kind]}
      })
      return {standard:'WCAG 2.2 AA',pairs:out,all_pass:out.every(row=>row.pass)}
    },
    async 'council.rate'(args){
      const [a,b]=['a','b'].map(side=>{
        const events=args[side+'_events'],total=args[side+'_total']
        if(events>total)throw Error(side+'_events lebih besar dari '+side+'_total.')
        const [low,high]=wilson(events,total)
        return {events,total,rate:events/total,low,high,row:{label:opt(args,side+'_label')||side.toUpperCase(),events,total,unit:need(args,side+'_unit'),rate_pct:pct(events/total),ci95_pct:[pct(low),pct(high)]}}
      })
      const groups=[a.row,b.row]
      if(a.row.unit.toLowerCase()!==b.row.unit.toLowerCase())return {commensurate:false,groups,reading:"Denominators differ ('"+a.row.unit+"' against '"+b.row.unit+"'). Do not subtract or divide these rates."}
      const diff=b.rate-a.rate,low=diff-Math.hypot(b.rate-b.low,a.high-a.rate),high=diff+Math.hypot(b.high-b.rate,a.rate-a.low)
      const notes=['Association only. The study design decides whether a causal reading is allowed.']
      if(Math.min(a.events,b.events,a.total-a.events,b.total-b.events)<5)notes.push('A cell has fewer than 5 cases; treat the interval as rough.')
      if(!args.independent_samples)notes.push('The interval assumes two independent samples. Confirm that, or use a paired method.')
      return {commensurate:true,groups,difference_b_minus_a_pct_points:pct(diff),difference_ci95_pct_points:[pct(low),pct(high)],interval_includes_zero:low<=0&&0<=high,
        relative_change_pct:a.rate?pct(diff/a.rate):null,method:'Wilson score intervals; Newcombe hybrid interval for the difference',notes}
    }
  }
  return Object.fromEntries(Object.entries(tools).map(([id,fn])=>[id,async(args,ctx)=>{const result=await fn(args,ctx);return result instanceof String?result:JSON.stringify(result)}]))
}

// Counts web calls and remembers which pages were really opened, for the active research run only.
async function observe(id,args,result,learning){
  if(!learning?.council||!['web.search','web.fetch'].includes(id))return
  await learning.council(state=>{
    const run=state.runs[state.active]
    if(!run)return false
    if(id==='web.search'){run.searches++;return}
    run.extracts++
    const at=result.indexOf('\n\n'),final=/^https:\/\/\S+$/m.exec(result.slice(0,at<0?0:at))?.[0],size=at<0?0:result.slice(at+2).trim().length
    if(size)for(const url of [args.url,final].filter(Boolean))run.opened[normUrl(url)]=size
    cap(run.opened,300)
  })
}

const unquote=text=>text.trim().replace(/^["“]([\s\S]*)["”]$/,'$1')
// Exact sentences only, like the rest of the built-in tools.
function parse(text,line){
  let m
  if((m=/^mulai riset:\s*(\S[\s\S]{4,1999})$/i.exec(text)))return {id:'council.run',args:{action:'start',question:m[1]}}
  if(/^(?:lihat|status) riset$/i.test(line))return {id:'council.run',args:{action:'show'}}
  if(/^daftar riset$/i.test(line))return {id:'council.run',args:{action:'list'}}
  if((m=/^catat sumber (T[1-4]) (https?:\/\/\S+?):? (\S[^\n]{1,300}?)( \(sudah dibaca\))?$/i.exec(line)))return {id:'council.source',args:{tier:m[1].toUpperCase(),url:m[2],title:m[3],...(m[4]?{opened:true}:{})}}
  if((m=/^catat klaim (RQ\d{1,2}) dari (S\d{1,3}(?:\s*,\s*S\d{1,3})*) di ([^:\n]{1,200}): (\S[\s\S]{2,1999})$/i.exec(text)))return {id:'council.claim',args:{rq:m[1].toUpperCase(),source_ids:m[2].toUpperCase().split(/\s*,\s*/),locator:m[3],claim:m[4],confidence:'Moderate'}}
  if((m=/^bandingkan dugaan ([^:\n]+): ([^\n]+)$/i.exec(text))){
    const hypotheses=m[1].split('|').map(s=>s.trim()).filter(Boolean)
    const evidence=m[2].split(';').map(part=>/^(.+?)\s*=\s*([CIN](?:[\s,]+[CIN])*)$/i.exec(part.trim())).map(p=>p&&{item:p[1],ratings:p[2].toUpperCase().match(/[CIN]/g)})
    if(hypotheses.length>1&&evidence.every(Boolean))return {id:'council.ach',args:{hypotheses,evidence}}
  }
  if((m=/^audit riset(?: (?:file )?("[^"\n]+"|\S+\.(?:md|txt|html|tex)))?$/i.exec(line)))return {id:'council.audit',args:m[1]?{report_path:unquote(m[1])}:{}}
  if((m=/^gabungkan riset (\S+\.json(?:(?:,| dan) ?\S+\.json)+)$/i.exec(line)))return {id:'council.merge',args:{paths:m[1].split(/,\s*| dan /i)}}
  if((m=/^simpan progres ([\w-]{1,80}): (\S[^\n]{1,900}?); lanjut: (\S[^\n]{1,900})$/i.exec(text)))return {id:'council.checkpoint',args:{action:'save',name:m[1].toLowerCase(),goal:m[2],next:m[3]}}
  if((m=/^(?:baca|lihat) progres ([\w-]{1,80})$/i.exec(line)))return {id:'council.checkpoint',args:{action:'read',name:m[1].toLowerCase()}}
  if(/^daftar progres$/i.test(line))return {id:'council.checkpoint',args:{action:'list'}}
  if((m=/^ikat fakta ([\w-]{1,100}) ke (?:file )?("[^"\n]+"|[^\s:]+): (\S[\s\S]{1,799})$/i.exec(text)))return {id:'council.note',args:{action:'remember',key:m[1],path:unquote(m[2]),note:m[3]}}
  if((m=/^cek fakta ([\w-]{1,100})$/i.exec(line)))return {id:'council.note',args:{action:'recall',key:m[1]}}
  if(/^daftar fakta$/i.test(line))return {id:'council.note',args:{action:'recall'}}
  if((m=/^cari panduan ([^\n]{3,200})$/i.exec(line)))return {id:'council.reference',args:{action:'search',query:m[1]}}
  if((m=/^audit (?:plugin|skill) ("[^"\n]+"|[\w./\\-]+)$/i.exec(text)))return {id:'council.skill',args:{path:unquote(m[1])}}
  if((m=/^cek gaya tulisan:\s*(\S[\s\S]*)$/i.exec(text))&&m[1].length<=60000)return {id:'council.prose',args:{text:m[1],language:'id'}}
  if((m=/^cek gaya tulisan (?:file )?("[^"\n]+"|\S+\.(?:md|txt))$/i.exec(text)))return {id:'council.prose',args:{path:unquote(m[1]),language:'id'}}
  if((m=/^cek kontras (#[\da-f]{3,8}) (?:di|pada|dan) (#[\da-f]{3,8})$/i.exec(line)))return {id:'council.contrast',args:{pairs:[{foreground:m[1],background:m[2]}]}}
  if((m=/^bandingkan rasio (\d{1,9})\/(\d{1,9}) dengan (\d{1,9})\/(\d{1,9}) ([^\n]{2,80})$/i.exec(line))&&+m[2]&&+m[4])return {id:'council.rate',args:{a_events:+m[1],a_total:+m[2],a_unit:m[5],b_events:+m[3],b_total:+m[4],b_unit:m[5]}}
}

const levels={blocking:'harus dibereskan',warning:'perhatikan',info:'catatan'}
const rowsOf=issues=>issues.map(i=>'- **'+levels[i.level]+':** '+i.message).join('\n')
const n=value=>String(value).replace('.',',')
const budgetText=b=>b.web_calls_used+' dari '+b.web_calls_cap+' panggilan web terpakai'
const code=text=>'```\n'+text.replaceAll('```',"'''")+'\n```'
// Short Indonesian results for the chat. Models receive the full JSON instead.
const show={
  'council.run':r=>r.runs?r.runs.length?r.runs.map(x=>'- **'+x.run_id+'** '+x.question+' · '+x.sources+' sumber, '+x.claims+' klaim').join('\n'):'Belum ada riset di proyek ini.'
    :'Riset **'+r.run_id+'** '+(r.question?'· '+r.question:'dimulai.')+'\n\n'+Object.entries(r.rqs).map(([k,v])=>'- '+k+': '+v).join('\n')+(r.sources?.length?'\n\n**Sumber**\n'+r.sources.map(s=>'- '+s.id+' ('+s.tier+', '+({observed:'sudah dibuka','self-reported':'dibaca sendiri',lead:'belum dibuka'})[s.access]+') '+s.title+' · '+s.url).join('\n'):'')+(r.claims?.length?'\n\n**Klaim**\n'+r.claims.map(c=>'- '+c.id+' ('+c.rq+', '+c.confidence+(c.status==='dropped'?', dibatalkan':'')+') '+c.claim).join('\n'):'')+'\n\n'+budgetText(r.budget)+'.',
  'council.source':r=>'Sumber **'+r.source_id+'** '+(r.updated?'diperbarui':'dicatat')+'. '+({observed:'Halamannya sudah dibuka.','self-reported':'Statusnya dibaca sendiri.',lead:'Halaman ini belum dibuka, jadi buka dulu sebelum dipakai untuk klaim.'})[r.access],
  'council.claim':r=>'Klaim **'+r.claim_id+'** '+(r.status==='dropped'?'dibatalkan.':'dicatat dengan '+r.independent_origins+' sumber asal.'+(r.issues.length?'\n\n'+rowsOf(r.issues):'')),
  'council.ach':r=>'**Paling sedikit dibantah bukti:** '+r.least_inconsistent.join(', ')+(r.tie?' (masih seri)':'')+'\n\n'+r.ranking.map(x=>'- '+x.hypothesis+' · '+x.inconsistencies+' bukti membantah').join('\n')+(r.linchpins.length?'\n\nBukti penentu, cek ulang dulu: '+r.linchpins.map(x=>x.item).join('; ')+'.':''),
  'council.audit':r=>(r.verdict==='pass'?'**Riset '+r.run_id+' lolos audit.**':'**Riset '+r.run_id+' belum siap: '+r.blocking+' hal harus dibereskan.**')+(r.issues.length?'\n\n'+rowsOf(r.issues):'')+'\n\n'+r.claims_kept+' klaim, '+r.independent_origins+' sumber asal, '+budgetText(r.budget)+'.',
  'council.merge':r=>r.packets+' paket digabung.\n\n'+r.claim_groups.map(g=>'- '+g.claim+' · '+(g.runs.length>1?g.independent_origins.length>1?'didukung sumber berbeda':'sumbernya sama, jadi tetap satu bukti':'baru dari satu riset')).join('\n')+(r.problems.length?'\n\n'+r.problems.map(p=>'- '+p).join('\n'):''),
  'council.checkpoint':r=>r.checkpoints?r.checkpoints.length?r.checkpoints.map(x=>'- '+x).join('\n'):'Belum ada progres tersimpan.':r.saved?'Progres **'+r.saved+'** tersimpan.'+(r.next?' Lanjutannya: '+r.next:''):'**Tujuan:** '+r.goal+'\n'+[['verified','Sudah dicek'],['pending','Belum dikerjakan'],['unverified','Belum pasti']].filter(([k])=>r[k].length).map(([k,t])=>'\n**'+t+'**\n'+r[k].map(x=>'- '+x).join('\n')+'\n').join('')+(r.next?'\n**Lanjut:** '+r.next:'\nSemua selesai.'),
  'council.note':r=>r.keys?r.keys.length?r.keys.map(x=>'- '+x).join('\n'):'Belum ada fakta tersimpan.':r.saved?'Fakta **'+r.saved+'** tersimpan.':'removed' in r?r.removed?'Fakta **'+r.key+'** dihapus.':'Fakta **'+r.key+'** tidak ada.':r.status==='unknown'?'Fakta **'+r.key+'** tidak ada.':r.note+'\n\n'+r.path+' · '+({'anchor-unchanged':'filenya belum berubah sejak dicatat','anchor-changed':'filenya sudah berubah, cek lagi','anchor-missing':'filenya sudah tidak ada'}[r.status]||'filenya tidak dapat dibaca'),
  'council.reference':r=>r.matches?r.matches.length?r.matches.map(x=>'- '+x.heading+' · `'+x.document+'`').join('\n'):'Tidak ada panduan yang cocok. Coba kata kunci bahasa Inggris.':r.headings?r.headings.map(x=>'- '+x.heading).join('\n'):r.content,
  'council.skill':r=>'**'+(r.ship?'Tidak ada pola berbahaya':'Jangan dipasang dulu')+'** · keamanan '+r.security+'/100, kelengkapan '+r.quality+'/100, '+r.files_scanned+' file dipindai'+(r.findings.length?'\n\n'+r.findings.slice(0,20).map(f=>'- '+f.severity+' · '+f.rule+' · '+f.file+':'+f.line+'\n'+code(f.text)).join('\n'):'')+(r.mention_count?'\n\n'+r.mention_count+' baris lain hanya menyebut pola serupa dan perlu dibaca sendiri.':'')+'\n\nIni hanya pencarian pola. Baca skripnya sebelum dipasang.',
  'council.prose':r=>r.hit_count+r.notes.length?r.hits.map(h=>'- Baris '+h.line+' · '+h.issue+': “'+h.text+'”').concat(r.notes.map(x=>'- '+x)).join('\n'):'Tidak ada frasa yang perlu dibaca ulang.',
  'council.contrast':r=>r.pairs.map(p=>'- '+p.foreground+' di '+p.background+' · **'+n(p.ratio)+':1** · '+(p.pass?'lolos':'belum lolos')+', batasnya '+n(p.required)+':1').join('\n'),
  'council.rate':r=>r.groups.map(g=>'- '+g.label+': '+g.events+' dari '+g.total+' '+g.unit+' = **'+n(g.rate_pct)+'%** (rentang 95%: '+n(g.ci95_pct[0])+' sampai '+n(g.ci95_pct[1])+'%)').join('\n')+'\n\n'+(r.commensurate?'Selisih '+n(r.difference_b_minus_a_pct_points)+' poin persentase (rentang 95%: '+n(r.difference_ci95_pct_points[0])+' sampai '+n(r.difference_ci95_pct_points[1])+').'+(r.interval_includes_zero?' Rentangnya mencakup nol, jadi bedanya belum tentu nyata.':'')+' Ini bukan bukti sebab-akibat.':'Satuannya berbeda, jadi kedua angka ini tidak bisa dibandingkan langsung.')
}
const render=(id,text)=>{try{return show[id](JSON.parse(text))}catch{return text}}
Object.assign(module.exports,{empty,observe,parse,render,normUrl,maskPython,scanFile,sections})
