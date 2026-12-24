// The development tools Claude used most while building this app: folder lists, code outlines, Git, npm scripts,
// local servers and notes. They share the rules of toolkit.cjs, and everything that changes something asks first.
const fs=require('node:fs/promises')
const path=require('node:path')
const {execFile}=require('node:child_process')
const {protectedFile}=require('./workspace-tools.cjs')
const {scan}=require('./project-scan.cjs')
const {cleanLine,execute,describeScript}=require('./agent-terminal.cjs')
const recall=require('./recall.cjs')

const system=name=>path.join(process.env.SystemRoot||'C:\\Windows','System32',name)
const exec=(command,args,options)=>new Promise((done,fail)=>execFile(command,args,{windowsHide:true,encoding:'utf8',maxBuffer:8_000_000,...options},
  (error,stdout,stderr)=>error?fail(Object.assign(error,{stdout,stderr})):done(stdout)))
function gitPath(){return process.platform==='win32'?path.join(process.env.ProgramFiles||'C:\\Program Files','Git','cmd','git.exe'):'git'}
// Reading never runs a hook, pager, external diff or file watcher. Names are literal, never patterns.
async function git(folder,args,{signal,write=false,timeout=15000}={}){
  const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_LITERAL_PATHSPECS:'1',...(write?{}:{GIT_OPTIONAL_LOCKS:'0'})}
  for(const key of ['GIT_DIR','GIT_WORK_TREE','GIT_COMMON_DIR','GIT_INDEX_FILE'])delete env[key]
  try{
    return await exec(gitPath(),['--no-pager','-c','core.fsmonitor=false','-c','color.ui=false','-c','core.quotepath=false',...(write?[]:['-c','core.hooksPath=NUL']),...args],{cwd:folder,env,signal,timeout})
  }catch(error){
    signal?.throwIfAborted()
    const text=String(error.stderr||'')
    if(error.code==='ENOENT')throw Error('Git tidak ditemukan di perangkat.')
    if(/not a git repository/i.test(text))throw Error('Folder ini belum menjadi repositori Git.')
    throw Error('Git gagal. '+(text+'\n'+String(error.stdout||'')).split(/\r?\n/).filter(line=>line.trim()).slice(-12).map(cleanLine).join('\n').slice(-1500))
  }
}
const hidden=name=>name.split('/').some(part=>protectedFile(part))
const plain=['--no-ext-diff','--no-textconv','--ignore-submodules=all']
async function changes(folder,signal){
  const rows=(await git(folder,['status','--porcelain=v1','-z','--untracked-files=all','--ignore-submodules=all','--no-renames'],{signal})).split('\0').filter(Boolean)
  return rows.map(row=>({state:row.slice(0,2),name:row.slice(3)}))
}
const key=/\b(?:AKIA[0-9A-Z]{16}|gh[pousr]_\w{30,}|github_pat_\w{30,}|gsk_\w{30,}|sk-(?:ant-|proj-)?[\w-]{24,}|AIza[\w-]{30,}|xox[abprs]-[\w-]{12,}|eyJ[\w-]{12,}\.eyJ[\w-]{12,}\.[\w-]{12,})|-----BEGIN [A-Z ]*PRIVATE KEY-----/
const assigned=/(?:password|passwd|secret|api[_-]?key|auth[_-]?token|access[_-]?token)["']?\s*[:=]\s*["'][^"'\s${}<>]{12,}["']/i
// Line numbers only. The value itself never reaches the result.
const secretsIn=(text,all=true)=>text.split(/\r?\n/).flatMap((line,i)=>key.test(line.slice(0,12000))?[{line:i+1,kind:'kunci'}]:all&&assigned.test(line.slice(0,12000))?[{line:i+1,kind:'mungkin sandi'}]:[])
const binary=/\.(?:png|jpe?g|gif|ico|webp|pdf|zip|exe|dll|onnx|wav|mp[34]|woff2?|ttf|docx|xlsx|pptx|sqlite)$/i
const outlines=[
  [/\.(?:[cm]?[jt]sx?|vue|svelte)$/i,/^(?:(?:export\s+(?:default\s+)?)?(?:async\s+)?(?:function\*?|class|interface|type|enum)\s+[\w$]+|(?:export\s+)?(?:const|let|var)\s+[\w$]+\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>|(?:module\.exports|exports\.\w+)\s*=|export\s*[{*])/],
  [/\.py$/i,/^\s*(?:async\s+)?(?:def|class)\s+\w+/],
  [/\.(?:md|markdown)$/i,/^#{1,4}\s/],
  [/\.(?:css|scss|less)$/i,/^[^\s{}/*][^{}]*\{/],
  [/\.(?:rs|go|java|kt|cs|swift|php|rb|c|h|cpp)$/i,/^\s*(?:(?:pub|public|private|protected|internal|static|final|abstract|async|export|open|data|sealed|override)\s+)*(?:fn|func|fun|function|def|class|struct|enum|trait|impl|interface|type|module|object|record)\s+\S+/],
  [/\.sql$/i,/^\s*(?:create|alter|drop)\s+/i]
]

// Which project files use which. Only relative imports count, so packages and private names outside the project stay out.
const codeFile=/\.(?:[cm]?[jt]sx?|py)$/i
const specs=[/\brequire\(\s*['"](\.{1,2}\/[^'"\n]+)['"]\s*\)/g,/\bfrom\s+['"](\.{1,2}\/[^'"\n]+)['"]/g,/\bimport\s*\(\s*['"](\.{1,2}\/[^'"\n]+)['"]\s*\)/g,/^\s*import\s+['"](\.{1,2}\/[^'"\n]+)['"]/gm,/^\s*export\s+(?:\*|\{[^}]*\})\s+from\s+['"](\.{1,2}\/[^'"\n]+)['"]/gm]
function importsOf(file,text,known){
  const found=new Set(),dir=path.posix.dirname(file)
  const add=base=>{
    const stem=base.replace(/\.(?:[cm]?js|jsx)$/i,'')
    for(const name of [base,...['.js','.ts','.tsx','.jsx','.cjs','.mjs','.mts','.cts','.py'].map(e=>stem+e),...['js','ts','tsx','jsx'].map(e=>base+'/index.'+e)])
      if(known.has(name)){if(name!==file)found.add(name);return}
  }
  if(/\.py$/i.test(file)){
    for(const [,dots,mod] of text.matchAll(/^\s*from\s+(\.*)([\w.]*)\s+import\b/gm)){
      const up=dots.length?path.posix.join(dir,...Array(Math.max(0,dots.length-1)).fill('..')):''
      const rel=(up?up+'/':'')+mod.replace(/\./g,'/')
      if(rel&&!rel.startsWith('..'))add(rel.replace(/^\.\//,'')+'.py')||add(rel+'/__init__.py')
    }
    for(const [,mod] of text.matchAll(/^\s*import\s+([\w.]+)/gm))add(mod.replace(/\./g,'/')+'.py')
  }else for(const rule of specs)for(const m of text.matchAll(rule)){
    const rel=path.posix.normalize(path.posix.join(dir,m[1].split(/[?#]/)[0]))
    if(!rel.startsWith('..'))add(rel)
  }
  return found
}
function cyclesOf(graph,max=5){
  const state=new Map(),stack=[],found=[]
  const visit=node=>{
    if(found.length>=max)return
    state.set(node,1);stack.push(node)
    for(const next of graph.get(node)||[]){
      if(state.get(next)===1){const loop=stack.slice(stack.indexOf(next));if(loop.length>1&&found.length<max)found.push([...loop,next])}
      else if(!state.has(next))visit(next)
    }
    stack.pop();state.set(node,2)
  }
  for(const node of graph.keys())if(!state.has(node))visit(node)
  return found
}

module.exports=({locate,readText,denied,masked,publicUrl})=>{
  const cut=(text,max=14000)=>text.length>max?text.slice(0,max)+'\n… dipotong':text
  return {
    async 'file.list'({folder:part},ctx){
      const base=part?part.trim().replace(/\\/g,'/').replace(/^\.?\/|\/$/g,''):''
      // A closed folder is never listed, and the answer must not read as "empty" (an eval once took it that way).
      if(base&&hidden(base))throw Error('Folder “'+base+'” tertutup untuk tool demi keamanan (bisa berisi kunci, kata sandi, atau file buatan mesin), jadi isinya TIDAK dilihat dan TIDAK ikut dicari. Sampaikan ke pengguna bahwa folder ini tidak diperiksa.')
      const {names,partial}=await scan(ctx)
      const shut=await fs.readdir(path.join(ctx.folder,base),{withFileTypes:true}).then(rows=>rows.filter(row=>row.isDirectory()&&protectedFile(row.name)).map(row=>row.name).sort(),()=>[])
      const inside=names.filter(name=>!base||name.startsWith(base+'/')).map(name=>base?name.slice(base.length+1):name)
      if(base&&!inside.length)throw Error('Folder “'+base+'” tidak ditemukan di proyek atau kosong.')
      const dirs=new Map(),files=[]
      for(const name of inside){
        const at=name.indexOf('/')
        if(at<0)files.push(name)
        else dirs.set(name.slice(0,at),(dirs.get(name.slice(0,at))||0)+1)
      }
      const rows=[...[...dirs].sort().map(([name,n])=>name+'/  ('+n+' file)'),...files.sort()]
      return (base||'Akar proyek')+' · '+dirs.size+' folder, '+files.length+' file'+(partial?' (pemindaian sebagian)':'')+'\n'+rows.slice(0,200).join('\n')+(rows.length>200?'\n…':'')
        +(shut.length?'\nFolder tertutup, tidak dilihat dan tidak dicari: '+shut.slice(0,12).join(', ')+(shut.length>12?' …':''):'')
    },
    async 'file.move'({from,to},ctx){
      const source=await locate(ctx.folder,from),target=await locate(ctx.folder,to,true)
      const taken=()=>fs.lstat(target.full).then(()=>true,error=>{if(error.code!=='ENOENT')throw error;return false})
      if(await taken())throw Error('Sudah ada file di '+target.rel+'.')
      if(!await ctx.ask({kind:'terminal',title:'Pindahkan file '+source.rel+'?',info:'Hanya file ini yang dipindahkan di '+ctx.folder,detail:source.rel+'\n→ '+target.rel,button:'Pindahkan'}))return denied('Dibatalkan. File tidak dipindahkan.')
      ctx.signal.throwIfAborted()
      // Both places are checked again, because something may have changed during the wait.
      const again=await locate(ctx.folder,from)
      await locate(ctx.folder,to,true).catch(()=>{throw Error('Lokasi tujuan berubah saat menunggu persetujuan.')})
      if(await taken())throw Error('Sudah ada file di '+target.rel+'.')
      await fs.mkdir(path.dirname(target.full),{recursive:true})
      await fs.rename(again.full,target.full)
      return 'File **'+source.rel+'** dipindahkan ke **'+target.rel+'**.'
    },
    async 'code.outline'({path:name},ctx){
      const file=await locate(ctx.folder,name)
      const rule=outlines.find(([type])=>type.test(file.rel))?.[1]
      if(!rule)throw Error('Kerangka belum tersedia untuk jenis file ini. Pakai Baca file.')
      const lines=(await readText(file.full)).split(/\r?\n/)
      const rows=lines.flatMap((line,i)=>rule.test(line.slice(0,400))?[String(i+1).padStart(5)+'  '+cleanLine(line.trimEnd().slice(0,140))]:[])
      return file.rel+' · '+rows.length+' bagian dari '+lines.length+' baris\n'+rows.slice(0,200).join('\n')+(rows.length>200?'\n…':'')
    },
    async 'code.map'({path:name},ctx){
      const {names,partial}=await scan(ctx)
      const files=names.filter(n=>codeFile.test(n)&&!hidden(n)&&!/(?:^|\/)(?:dist|build|node_modules|\.next|vendor)\//.test(n)).slice(0,4000)
      const known=new Set(files),uses=new Map(),usedBy=new Map(files.map(f=>[f,new Set()]))
      let bytes=0
      for(const file of files){
        ctx.signal.throwIfAborted()
        let text=''
        try{text=bytes<60_000_000?await readText((await locate(ctx.folder,file)).full):''}catch{}
        bytes+=text.length
        const deps=importsOf(file,text.slice(0,600_000),known)
        uses.set(file,deps)
        for(const dep of deps)usedBy.get(dep).add(file)
      }
      const note=(partial||bytes>=60_000_000?' (pemindaian sebagian)':'')
      if(name){
        const want=name.trim().replace(/\\/g,'/').replace(/^\.\//,'')
        const file=known.has(want)?want:files.find(f=>f.endsWith('/'+want))
        if(!file)throw Error('File kode “'+want+'” tidak ditemukan di proyek.')
        // Everything that may break when this file changes, also through other files.
        const reach=new Set(),queue=[...usedBy.get(file)]
        while(queue.length&&reach.size<500){const next=queue.shift();if(next===file||reach.has(next))continue;reach.add(next);queue.push(...usedBy.get(next))}
        const list=set=>[...set].sort().slice(0,40).join('\n  ')||'-'
        return file+note+'\nMemakai '+uses.get(file).size+' file:\n  '+list(uses.get(file))+'\nDipakai langsung oleh '+usedBy.get(file).size+' file:\n  '+list(usedBy.get(file))+
          '\nIkut terdampak kalau diubah: '+reach.size+' file'+(reach.size>usedBy.get(file).size?' (termasuk tidak langsung)':'')
      }
      const edges=[...uses.values()].reduce((n,set)=>n+set.size,0)
      const top=files.filter(f=>usedBy.get(f).size).sort((a,b)=>usedBy.get(b).size-usedBy.get(a).size||a.localeCompare(b)).slice(0,10)
      const entry=files.filter(f=>!usedBy.get(f).size&&uses.get(f).size).sort((a,b)=>uses.get(b).size-uses.get(a).size).slice(0,10)
      const loops=cyclesOf(uses)
      return 'Peta kode · '+files.length+' file, '+edges+' hubungan impor'+note+
        (top.length?'\n\nPaling banyak dipakai:\n'+top.map(f=>'  '+f+' · '+usedBy.get(f).size+' file').join('\n'):'')+
        (entry.length?'\n\nTitik awal (tidak diimpor file lain):\n'+entry.map(f=>'  '+f).join('\n'):'')+
        (loops.length?'\n\nImpor melingkar:\n'+loops.map(l=>'  '+l.join(' → ')).join('\n'):'\n\nTidak ada impor melingkar.')+
        '\n\nUntuk satu file: peta kode <nama file>.'
    },
    async 'code.secrets'(_,ctx){
      const {names,partial}=await scan(ctx)
      const rows=[]
      let checked=0,bytes=0
      for(const name of names){
        ctx.signal.throwIfAborted()
        if(binary.test(name))continue
        let text
        try{text=await readText((await locate(ctx.folder,name)).full)}catch{continue}
        checked++
        bytes+=text.length
        for(const hit of secretsIn(text))rows.push(name+':'+hit.line+'  '+hit.kind)
        if(bytes>40_000_000)break
      }
      return checked+' file diperiksa'+(partial||bytes>40_000_000?' (sebagian)':'')+' · '+rows.length+' temuan'+(rows.length?'\n'+rows.slice(0,100).join('\n')+(rows.length>100?'\n…':'')+'\nNilainya tidak ditampilkan.':'')+'\nFile .env dan file rahasia tidak dibuka.'
    },
    async 'git.changes'({path:name},ctx){
      const rows=(await changes(ctx.folder,ctx.signal)).filter(row=>!hidden(row.name))
      const wanted=name?name.trim().replace(/\\/g,'/').replace(/^\.\//,''):''
      const picked=wanted?rows.filter(row=>row.name===wanted):rows
      if(!picked.length)return wanted?'Tidak ada perubahan di '+wanted+'.':'Tidak ada perubahan.'
      const tracked=picked.filter(row=>row.state!=='??').slice(0,60).map(row=>row.name),fresh=picked.filter(row=>row.state==='??').map(row=>row.name)
      const head=await git(ctx.folder,['rev-parse','--verify','--quiet','HEAD'],{signal:ctx.signal}).then(()=>['HEAD'],()=>['--cached'])
      const text=tracked.length?await git(ctx.folder,['diff',...plain,...head,'--',...tracked],{signal:ctx.signal}):''
      return picked.length+' file berubah'+(fresh.length?'\nFile baru: '+fresh.slice(0,40).join(', '):'')+(text?'\n\n'+masked(cut(text.trimEnd())):'')
    },
    async 'git.show'({commit},ctx){
      const at=commit+'^{commit}'
      const names=(await git(ctx.folder,['show','--name-only','-z','--format=',at],{signal:ctx.signal})).split('\0').map(name=>name.trim()).filter(name=>name&&!hidden(name)).slice(0,60)
      const title=await git(ctx.folder,['show','-s','--format=%h · %ad%n%B','--date=short',at],{signal:ctx.signal})
      const text=names.length?await git(ctx.folder,['show','--format=',...plain,at,'--',...names],{signal:ctx.signal}):''
      return masked(title.trim())+'\n\n'+names.length+' file\n'+names.join('\n')+(text?'\n\n'+masked(cut(text.trim(),10000)):'')
    },
    async 'git.commit'({message,files},ctx){
      const text=message.replace(/\r/g,'').trim()
      if(text.length<3||text.split('\n').some(line=>cleanLine(line)!==line))throw Error('Pesan commit terlalu pendek atau memuat data sensitif.')
      const rows=await changes(ctx.folder,ctx.signal)
      const wanted=files?files.split(/[,\n]/).map(name=>name.trim().replace(/\\/g,'/').replace(/^\.\//,'')).filter(Boolean):null
      const missing=wanted?.filter(name=>!rows.some(row=>row.name===name))
      if(missing?.length)throw Error('Tidak ada perubahan di '+missing.slice(0,5).join(', ')+'.')
      const all=wanted?rows.filter(row=>wanted.includes(row.name)):rows
      const picked=all.filter(row=>!hidden(row.name)),left=all.length-picked.length
      if(!picked.length)throw Error(left?'Hanya file tersembunyi atau rahasia yang berubah. Commit lewat Terminal bila memang perlu.':'Tidak ada perubahan untuk di-commit.')
      if(picked.length>200)throw Error('Lebih dari 200 file berubah. Sebutkan file yang mau di-commit.')
      const check=async()=>{
        for(const row of picked){
          if(binary.test(row.name))continue
          const body=await locate(ctx.folder,row.name).then(file=>readText(file.full)).catch(()=>'')
          const hit=secretsIn(body,false)[0]
          if(hit)throw Error('Commit dihentikan. '+row.name+' baris '+hit.line+' terlihat memuat kunci akses.')
        }
      }
      const current=async()=>(await git(ctx.folder,['branch','--show-current'],{signal:ctx.signal})).trim()
      await check()
      const branch=await current()
      if(!branch)throw Error('Pilih sebuah branch lebih dulu.')
      if(!await ctx.ask({kind:'terminal',title:'Commit '+picked.length+' file?',info:'Branch '+branch+' di '+ctx.folder+'\nHook Git milik proyek ikut berjalan. Commit belum dikirim ke mana pun.'+(left?'\n'+left+' file tersembunyi atau rahasia tidak ikut.':''),
        detail:text+'\n\n'+picked.map(row=>row.state.trim()+'  '+row.name).join('\n'),button:'Commit'}))return denied('Dibatalkan. Tidak ada commit.')
      ctx.signal.throwIfAborted()
      // The approval covers these files on this branch, checked again after the wait.
      if(await current()!==branch)throw Error('Branch berubah saat menunggu persetujuan.')
      await check()
      const names=picked.map(row=>row.name)
      await git(ctx.folder,['add','-A','--',...names],{signal:ctx.signal,write:true,timeout:60000})
      await git(ctx.folder,['commit','-m',text,'--',...names],{signal:ctx.signal,write:true,timeout:180000})
      return 'Commit **'+(await git(ctx.folder,['rev-parse','--short','HEAD'],{signal:ctx.signal})).trim()+'** tersimpan di branch '+branch+' · '+names.length+' file.'
    },
    async 'git.push'(_,ctx){
      const at=async()=>[(await git(ctx.folder,['branch','--show-current'],{signal:ctx.signal})).trim(),(await git(ctx.folder,['rev-parse','HEAD'],{signal:ctx.signal})).trim(),
        (await git(ctx.folder,['remote','get-url','--push','origin'],{signal:ctx.signal}).catch(()=>{ctx.signal.throwIfAborted();throw Error('Remote origin belum diatur.')})).trim()]
      const [branch,commit,url]=await at()
      if(!branch||branch.startsWith('-'))throw Error('Pilih sebuah branch lebih dulu.')
      const known=await git(ctx.folder,['rev-parse','--verify','--quiet','refs/remotes/origin/'+branch],{signal:ctx.signal}).then(()=>true,()=>{ctx.signal.throwIfAborted();return false})
      const list=(await git(ctx.folder,['log','--oneline','-30',...(known?['refs/remotes/origin/'+branch+'..HEAD']:['HEAD','--not','--remotes=origin']),'--'],{signal:ctx.signal})).trim()
      if(known&&!list)return 'Branch '+branch+' sudah sama dengan origin.'
      const where=url.replace(/^(\w+:\/\/)[^/@]*@/,'$1')
      if(!await ctx.ask({kind:'terminal',title:'Kirim branch '+branch+'?',info:'Tujuan: '+where+'\nPush biasa, tanpa force. Siapa pun yang bisa membuka repositori itu akan melihat commit ini.',detail:masked(list)||'Branch baru tanpa commit tambahan.',button:'Push sekali'}))return denied('Dibatalkan. Tidak ada yang dikirim.')
      ctx.signal.throwIfAborted()
      if((await at()).join('\n')!==[branch,commit,url].join('\n'))throw Error('Branch atau tujuan berubah saat menunggu persetujuan.')
      await git(ctx.folder,['push','-u','origin',commit+':refs/heads/'+branch],{signal:ctx.signal,write:true,timeout:180000})
      return 'Branch **'+branch+'** terkirim ke origin.'
    },
    async 'script.run'({name},ctx){
      const read=async()=>readText((await locate(ctx.folder,'package.json')).full)
      const manifest=await read()
      let scripts
      try{scripts=JSON.parse(manifest.replace(/^\uFEFF/,'')).scripts}catch{throw Error('package.json tidak dapat dibaca.')}
      if(!scripts||!Object.hasOwn(scripts,name)||typeof scripts[name]!=='string')throw Error('Skrip '+name+' tidak ada. Pilihan: '+Object.keys(scripts||{}).slice(0,40).join(', '))
      if(!await ctx.ask({kind:'terminal',title:'npm run '+name,info:'Windows lokal · '+ctx.folder+'\nSkrip proyek bisa mengubah file dan mengakses jaringan.',detail:describeScript(scripts,name),button:'Jalankan sekali'}))return denied('Dibatalkan. Skrip tidak dijalankan.')
      ctx.signal.throwIfAborted()
      if(await read()!==manifest)throw Error('Skrip proyek berubah saat menunggu persetujuan.')
      const finish=ctx.trace?.start('terminal','npm run '+name)
      let log=''
      try{
        const {code,advice}=await execute({folder:ctx.folder,key:name,signal:ctx.signal,timeout:Math.min(ctx.timeout||300000,600000),emit:text=>{log=(log+text).slice(-16000);finish?.('running',{log})}})
        finish?.(code===0?'ok':'failed',{log,code})
        if(code!==0)throw Object.assign(Error('npm run '+name+' selesai dengan kode '+code+'. '+advice+'\n\n'+log.trim().slice(-3000)),{code:'CH_EXIT'})
        return 'npm run '+name+' · kode 0\n'+(log.trim().slice(-8000)||'Tidak ada keluaran.')
      }catch(error){if(error.code!=='CH_EXIT')finish?.(ctx.signal.aborted?'stopped':'failed',{log});throw error}
    },
    async 'site.check'({url},{signal,request=fetch,lookup=require('node:dns/promises').lookup}){
      const target=await publicUrl(url,lookup)
      const started=Date.now()
      const response=await request(target.href,{redirect:'manual',credentials:'omit',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),headers:{'user-agent':'CikHarmesAgent'}})
        .catch(()=>{signal.throwIfAborted();throw Error('Situs tidak menjawab dalam 15 detik atau koneksinya gagal.')})
      const ms=Date.now()-started
      await response.body?.cancel()
      const next=response.headers.get('location'),type=response.headers.get('content-type')
      return target.host+' · kode '+response.status+(response.ok?' (normal)':response.status<400?' (dialihkan)':[401,403,429].includes(response.status)?' (situsnya hidup, tapi menolak pengecekan otomatis)':' (bermasalah)')+' · '+ms+' ms'+(type?'\nJenis: '+type.slice(0,80):'')+(next?'\nKe: '+new URL(next,target).host:'')
    },
    async 'port.list'(_,{signal,exec:run=exec}){
      if(process.platform!=='win32')throw Error('Tool ini hanya tersedia di Windows.')
      const [rows,tasks]=await Promise.all([run(system('netstat.exe'),['-ano','-p','TCP'],{signal,timeout:10000}),run(system('tasklist.exe'),['/fo','csv','/nh'],{signal,timeout:10000})])
      const names=new Map(tasks.split(/\r?\n/).map(line=>/^"([^"]+)","(\d+)"/.exec(line)).filter(Boolean).map(m=>[m[2],m[1]]))
      const found=new Map()
      for(const line of rows.split(/\r?\n/)){
        const m=/^\s*TCP\s+(\S+):(\d+)\s+(?:0\.0\.0\.0|\[::\]):0\s+\S+\s+(\d+)/.exec(line)
        // Below 1024 and above 49151 are Windows services and short-lived ports, not development servers.
        if(m&&Number(m[2])>=1024&&Number(m[2])<=49151)found.set(Number(m[2]),(names.get(m[3])||'proses '+m[3])+(m[1]==='0.0.0.0'?' · terbuka ke jaringan':''))
      }
      return found.size+' port lokal dipakai\n'+[...found].sort((a,b)=>a[0]-b[0]).slice(0,80).map(([port,name])=>port+'  '+name).join('\n')
    },
    async 'note.find'({query},{learning,folder}){
      const rows=(await learning.notes?.())?.filter(row=>row.use!==false)
      if(!rows)throw Error('Aktifkan Training dan memori proyek terlebih dahulu.')
      const hits=await recall.staleness((query?recall.rank(rows,query):rows).slice(0,8),folder)
      return hits.length?hits.map(row=>'- '+recall.shown(row)).join('\n'):'Tidak ada catatan yang cocok.'
    },
    async 'note.save'({text},ctx){
      const result=await recall.handle({kind:'write',text:text.trim()},ctx)
      if(result==='Catatan tidak disimpan.')return denied('Dibatalkan. Catatan tidak disimpan.')
      if(/^(?:Aktifkan|Gunakan)/.test(result))throw Error(result)
      return result
    }
  }
}
Object.assign(module.exports,{secretsIn,git,importsOf,outlines})
