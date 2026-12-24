// Helpers Claude kept rebuilding while working on this app, now permanent: compare screenshots, trace a function,
// check a page at three widths, check a release, and keep a procedure as a skill of your own.
const fs=require('node:fs/promises'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {createTwoFilesPatch}=require('diff')
const {scan}=require('./project-scan.cjs')
const {protectedFile}=require('./workspace-tools.cjs')
const {cleanLine}=require('./agent-terminal.cjs')
const {git,secretsIn,outlines}=require('./dev-tools.cjs')
const images=require('./image-compare.cjs')
const pages=require('./page-check.cjs')
const fmt=(n,d=2)=>Number(n).toLocaleString('id-ID',{maximumFractionDigits:d})
const code=/\.(?:[cm]?[jt]sx?|vue|svelte|py|rs|go|java|kt|cs|swift|php|rb|c|h|cpp)$/i
const generated=/(?:^|\/)(?:dist|build|node_modules|\.next|vendor|release)\/|\.min\.[cm]?js$/
const slug=text=>String(text).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,50).replace(/-+$/,'')
const escape=text=>text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const versionIn=[
  ['package.json',text=>JSON.parse(text).version],
  ['Cargo.toml',text=>/^\[package\][^[]*?^version\s*=\s*"([^"]+)"/ms.exec(text)?.[1]],
  ['pyproject.toml',text=>/^version\s*=\s*"([^"]+)"/m.exec(text)?.[1]],
]
const secretFile=/(?:^|\/)(?:\.env(?!\.(?:example|sample|template|dist)$)(?:\.[^/]*)?|[^/]*\.(?:pem|key|pfx|p12|jks|keystore)|id_(?:rsa|ed25519)|credentials\.json)$/i

module.exports=({locate,readText,denied,masked})=>{
  const home=ctx=>{if(!ctx.skillHome)throw Error('Skill sendiri hanya bisa diatur dari chat di aplikasi.');return ctx.skillHome}
  const ownFile=async(ctx,id)=>{
    const root=home(ctx),dir=path.join(root,id)
    for(const part of [root,dir]){
      const stat=await fs.lstat(part).catch(()=>null)
      if(stat&&(stat.isSymbolicLink()||!stat.isDirectory()))throw Error('Folder skill tidak valid.')
    }
    return {dir,file:path.join(dir,'SKILL.md')}
  }
  return {
    async 'gambar.banding'({sebelum,sesudah,peka=16},ctx){
      const read=async name=>{
        const file=await locate(ctx.folder,name)
        if(!/\.png$/i.test(file.rel))throw Error('Pakai dua gambar .png.')
        if((await fs.stat(file.full)).size>20_000_000)throw Error('Gambar dibatasi 20 MB.')
        return {rel:file.rel,...images.decode(await fs.readFile(file.full))}
      }
      const a=await read(sebelum);ctx.signal.throwIfAborted()
      const b=await read(sesudah);ctx.signal.throwIfAborted()
      const out=images.compare(a,b,peka),same=a.w===b.w&&a.h===b.h
      const part=out.changed/out.total*100
      return a.rel+' → '+b.rel+'\n'+(same?'Ukuran sama: '+a.w+'×'+a.h:'Ukuran berbeda: '+a.w+'×'+a.h+' → '+b.w+'×'+b.h+'. Dibandingkan bagian kiri atas '+out.w+'×'+out.h)
        +'\n'+(out.changed?'Berubah '+(part<.01?'kurang dari 0,01':fmt(part))+'% piksel di '+out.areas.length+' area':'Tidak ada perubahan yang terlihat')
        +out.areas.slice(0,8).map((r,i)=>'\n'+(i+1)+'. x '+r.x+', y '+r.y+', '+r.w+'×'+r.h+' px').join('')+(out.areas.length>8?'\n… '+(out.areas.length-8)+' area kecil lain':'')
    },
    async 'kode.fungsi'({nama},ctx){
      const {names,partial}=await scan(ctx)
      const files=names.filter(name=>code.test(name)&&!generated.test(name)&&!name.split('/').some(protectedFile))
      const mark='(?<![\\w$])'+escape(nama)+'(?![\\w$])',word=new RegExp(mark)
      const made=new RegExp('(?:\\b(?:function\\*?|class|interface|type|enum|struct|trait|def|fn|func|fun|const|let|var|val)\\s+'+mark+')|^\\s*(?:(?:public|private|protected|internal|static|async|override|final|export|get|set)\\s+)*(?:[\\w<>\\[\\]?,]+\\s+)?'+mark+'\\s*\\([^)]*\\)\\s*(?::\\s*[^={]+)?\\{|'+mark+'\\s*[:=]\\s*(?:async\\s*)?(?:function\\b|\\([^)]*\\)\\s*=>|[\\w$]+\\s*=>)')
      const defs=[],uses=[]
      let bytes=0,cut=false
      for(const name of files){
        ctx.signal.throwIfAborted()
        if(bytes>60_000_000||uses.length>=400){cut=true;break}
        let text=''
        try{text=await readText((await locate(ctx.folder,name)).full)}catch{continue}
        bytes+=text.length
        if(!text.includes(nama))continue
        const rule=outlines.find(([type])=>type.test(name))?.[1],lines=text.split(/\r?\n/)
        let inside=''
        for(const [i,full] of lines.entries()){
          const line=full.slice(0,2000),hit=word.test(line)
          if(hit&&made.test(line))defs.push({name,line:i+1,text:line})
          else if(hit)uses.push({name,line:i+1,text:line,inside,kind:/^\s*(?:\/\/|#|\*|\/\*)/.test(line)?'komentar':/\b(?:import|require|from|use|using)\b/.test(line)?'impor':''})
          if(rule?.test(line))inside=/(?:function\*?|class|interface|def|fn|func|fun|const|let|var|struct|trait|impl)\s+([\w$]+)/.exec(line)?.[1]||cleanLine(line.trim()).slice(0,50)
        }
      }
      if(!defs.length&&!uses.length)throw Error('“'+nama+'” tidak ditemukan di kode proyek'+(partial?' yang sempat dipindai':'')+'. Huruf besar dan kecil dibedakan.')
      const show=row=>row.name+':'+row.line+(row.inside?' (di '+row.inside+')':'')+(row.kind?' ['+row.kind+']':'')+'  '+cleanLine(row.text.trim()).slice(0,140)
      const where=new Set(uses.map(row=>row.name))
      return nama+' · '+defs.length+' definisi, '+uses.length+' pemakaian di '+where.size+' file\nDefinisi:\n'+(defs.length?defs.slice(0,20).map(row=>'- '+show(row)).join('\n'):'- tidak ketemu, mungkin dari paket luar')
        +'\nPemakaian:\n'+(uses.length?uses.slice(0,80).map(row=>'- '+show(row)).join('\n'):'- tidak ada')+(uses.length>80?'\n… '+(uses.length-80)+' lagi':'')
        +'\nDicocokkan dari teks, jadi pemanggilan lewat nama yang dirakit saat berjalan tidak terlihat.'+(partial||cut?' Proyek besar ini baru dipindai sebagian.':'')
    },
    async 'tampilan.cek'({halaman},ctx){
      const raw=halaman.trim(),live=pages.localPage(/^(?:localhost|127\.0\.0\.1)[:/]/i.test(raw)?'http://'+raw:raw)
      let target
      if(live)target={page:live.href,name:live.host+live.pathname}
      else{
        if(/^[a-z][a-z\d+.-]*:\/\//i.test(raw))throw Error('Tool ini untuk file HTML proyek atau halaman http://localhost. Untuk situs publik pakai Browser kerja.')
        const file=await locate(ctx.folder,raw)
        if(!/\.html?$/i.test(file.rel))throw Error('Pilih file .html di proyek atau alamat http://localhost.')
        target={page:file.full,name:file.rel}
      }
      if(!await ctx.ask({kind:'terminal',title:'Cek tampilan '+target.name+'?',info:'Halaman dibuka di jendela tersembunyi tanpa login, jadi skrip di halaman itu ikut berjalan.',detail:target.name+'\nLebar '+pages.WIDTHS.join(', ')+' px',button:'Cek'}))return denied('Dibatalkan. Halaman tidak dibuka.')
      ctx.signal.throwIfAborted()
      const visit=ctx.pageCheck||pages.visit
      return pages.report(target.name,await visit({...target,root:await fs.realpath(ctx.folder),signal:ctx.signal}))
    },
    async 'rilis.cek'(_,ctx){
      const rows=[],add=(mark,text)=>rows.push([mark,text]),read=async name=>{try{return await readText((await locate(ctx.folder,name)).full)}catch{return null}}
      const run=args=>git(ctx.folder,args,{signal:ctx.signal})
      const branch=(await run(['rev-parse','--abbrev-ref','HEAD']).catch(error=>{if(/repositori/.test(error.message))throw error;return ''})).trim()
      if(!branch)throw Error('Repositori ini belum punya commit.')
      let version,from
      for(const [name,find] of versionIn){
        const text=await read(name)
        if(text===null)continue
        try{version=find(text)}catch{add('✗',name+' tidak bisa dibaca');continue}
        if(version){from=name;break}
      }
      if(!version)add('!','Nomor versi tidak ditemukan di package.json, Cargo.toml, atau pyproject.toml')
      else add(/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)?'✓':'!','Versi '+cleanLine(version)+' di '+from)
      if(from==='package.json'){
        const lock=await fs.readFile((await locate(ctx.folder,'package-lock.json').catch(()=>({full:''}))).full||'\0','utf8').then(JSON.parse).catch(()=>null)
        if(lock){const other=lock.version||lock.packages?.['']?.version;add(other===version?'✓':'✗',other===version?'package-lock.json memakai versi yang sama':'package-lock.json masih versi '+cleanLine(String(other)))}
        const scripts=JSON.parse(await read('package.json')).scripts||{}
        const tests=Object.keys(scripts).filter(name=>/^(?:test|check|lint|typecheck)(?::|$)/.test(name))
        add(tests.length?'✓':'!',tests.length?'Skrip pemeriksaan: '+tests.slice(0,8).map(cleanLine).join(', ')+' (belum dijalankan oleh tool ini)':'Belum ada skrip tes di package.json')
      }
      const tag=(await run(['describe','--tags','--abbrev=0']).catch(()=>'')).trim()
      if(tag){
        const since=Number(await run(['rev-list','--count',tag+'..HEAD']))
        const equal=version&&tag.replace(/^v/,'')===version
        add(equal&&since?'✗':'✓','Tag terakhir '+cleanLine(tag)+', '+since+' commit setelahnya'+(equal&&since?'. Versi belum dinaikkan':''))
      }else add('!','Belum ada tag rilis')
      const dirty=(await run(['status','--porcelain=v1','-z','--ignore-submodules=all','--no-renames'])).split('\0').filter(Boolean)
      add(dirty.length?'✗':'✓',dirty.length?dirty.length+' file belum di-commit':'Semua perubahan sudah di-commit di '+cleanLine(branch))
      const away=(await run(['rev-list','--left-right','--count','@{upstream}...HEAD']).catch(()=>'')).trim().split(/\s+/).map(Number)
      if(away.length===2)add(away[0]?'✗':'✓',away[0]||away[1]?away[1]+' commit belum di-push, '+away[0]+' commit di server belum diambil':'Sama dengan server menurut data terakhir')
      const tracked=(await run(['ls-files','-z'])).split('\0').filter(Boolean),kept=tracked.filter(name=>secretFile.test(name))
      add(kept.length?'✗':'✓',kept.length?'File rahasia ikut di Git: '+kept.slice(0,8).map(cleanLine).join(', '):'Tidak ada .env atau file kunci di Git')
      const leaks=[]
      let seen=0
      for(const name of tracked){
        if(seen>=4000||leaks.length>=8)break
        if(/\.(?:png|jpe?g|gif|ico|webp|pdf|zip|exe|dll|onnx|wav|mp[34]|woff2?|ttf|docx|xlsx|pptx)$/i.test(name))continue
        ctx.signal.throwIfAborted();seen++
        const text=await read(name)
        if(text)for(const hit of secretsIn(text,false))leaks.push(cleanLine(name)+':'+hit.line)
      }
      add(leaks.length?'✗':'✓',leaks.length?'Mirip kunci rahasia di '+leaks.slice(0,8).join(', '):'Tidak ada pola kunci rahasia di '+seen+' file yang terbaca'+(tracked.length>seen&&seen>=4000?' (sebagian)':''))
      const log=await read('CHANGELOG.md')
      if(log!==null&&version)add(log.includes(version)?'✓':'!',log.includes(version)?'CHANGELOG menyebut '+cleanLine(version):'CHANGELOG belum menyebut '+cleanLine(version))
      const bad=rows.filter(([mark])=>mark==='✗').length,warn=rows.filter(([mark])=>mark==='!').length
      return (bad?'Belum siap rilis: '+bad+' masalah':'Tidak ada penghalang yang terdeteksi')+(warn?', '+warn+' catatan':'')+'\n'+rows.map(row=>row.join(' ')).join('\n')+'\nTes, isi installer, dan rencana rollback tetap perlu dicek sendiri. Tool ini tidak merilis apa pun.'
    },
    async 'skill.buat'({nama,deskripsi,isi},ctx){
      const id=slug(nama),about=cleanLine(deskripsi.replace(/\s+/g,' ').trim()),body=isi.replace(/\r\n/g,'\n').replace(/^---\n[\s\S]*?\n---\n/,'').trim()
      if(id.length<3)throw Error('Beri nama skill minimal 3 huruf atau angka.')
      if(!about||!body)throw Error('Deskripsi dan isi skill wajib diisi.')
      const pack=(await ctx.listSkills?.())?.skills||[]
      if(pack.some(row=>row.id===id&&!row.own))throw Error('Nama “'+id+'” sudah dipakai skill bawaan. Pilih nama lain.')
      const text='---\nname: '+id+'\ndescription: >-\n  '+about+'\n---\n\n'+body+'\n'
      if(secretsIn(text).length)throw Error('Skill ini memuat sesuatu yang mirip kunci atau sandi. Hapus dulu, lalu simpan lagi.')
      const place=await ownFile(ctx,id)
      const before=await fs.readFile(place.file,'utf8').catch(()=>null)
      if(before===text)return 'Skill “'+id+'” sudah sama. Tidak ada yang diubah.'
      if(before===null&&pack.filter(row=>row.own).length>=60)throw Error('Sudah ada 60 skill sendiri. Hapus yang tidak dipakai dulu.')
      const detail=before===null?text:createTwoFilesPatch(id,id,before,text,'','',{context:2}).split('\n').slice(2).join('\n')
      // The whole text is shown, because it will steer later answers.
      if(!await ctx.ask({kind:'terminal',title:(before===null?'Simpan':'Ubah')+' skill “'+id+'”?',info:'Dipakai lagi otomatis saat permintaanmu cocok. Tersimpan hanya di laptop ini.',detail:masked(detail),button:before===null?'Simpan':'Ubah'}))return denied('Dibatalkan. Skill tidak disimpan.')
      ctx.signal.throwIfAborted()
      const again=await ownFile(ctx,id)
      if(await fs.readFile(again.file,'utf8').catch(()=>null)!==before)throw Error('Skill berubah saat menunggu persetujuan. Ulangi perintahnya.')
      await fs.mkdir(again.dir,{recursive:true})
      const temp=again.file+'.'+randomUUID()+'.tmp'
      try{await fs.writeFile(temp,text,{flag:'wx'});await fs.rename(temp,again.file)}finally{await fs.rm(temp,{force:true}).catch(()=>{})}
      return 'Skill “'+id+'” tersimpan. Sebut “pakai skill '+id.replaceAll('-',' ')+'”, atau minta hal yang cocok dengan deskripsinya.'
    },
    async 'skill.hapus'({nama},ctx){
      const id=slug(nama),place=id&&await ownFile(ctx,id),text=place&&await fs.readFile(place.file,'utf8').catch(()=>null)
      if(!text)throw Error('Tidak ada skill sendiri bernama “'+cleanLine(nama)+'”. Skill bawaan tidak bisa dihapus.')
      if(!await ctx.ask({kind:'terminal',title:'Hapus skill “'+id+'”?',info:'Skill buatanmu ini dihapus dari laptop dan tidak bisa dikembalikan.',detail:masked(text.slice(0,6000)),button:'Hapus'}))return denied('Dibatalkan. Skill tidak dihapus.')
      ctx.signal.throwIfAborted()
      const again=await ownFile(ctx,id)
      await fs.rm(again.file)
      // Only the file this app wrote. Anything else in the folder stays.
      await fs.rmdir(again.dir).catch(()=>{})
      return 'Skill “'+id+'” dihapus.'
    }
  }
}
const unquote=text=>text.trim().replace(/^["“]([\s\S]*)["”]$/,'$1')
function parse(text,line){
  let m
  const png='("[^"\\n]+\\.png"|\\S+\\.png)'
  if((m=new RegExp('^(?:bandingkan|banding) gambar '+png+' (?:dan|dengan|sama|ke) '+png+'$','i').exec(line)))return {id:'gambar.banding',args:{sebelum:unquote(m[1]),sesudah:unquote(m[2])}}
  if((m=/^(?:lacak|telusuri) (?:fungsi|kelas|class) ([\w$]{2,80})$/i.exec(line.replace(/\(\)$/,''))))return {id:'kode.fungsi',args:{nama:(/([\w$]{2,80})(?:\(\))?[?!. ]*$/.exec(text.trim())||m)[1]}}
  if((m=/^cek tampilan ("[^"\n]+\.html?"|\S+\.html?|(?:http:\/\/)?(?:localhost|127\.0\.0\.1):\d{2,5}\S*)$/i.exec(line)))return {id:'tampilan.cek',args:{halaman:unquote(m[1])}}
  if(/^(?:cek|periksa) (?:kesiapan |siap )rilis$/i.test(line))return {id:'rilis.cek',args:{}}
  const table='("[^"\\n]+\\.(?:csv|tsv|xlsx)"|\\S+\\.(?:csv|tsv|xlsx))'
  if((m=new RegExp('^(?:bandingkan|banding) (?:tabel|data) '+table+' (?:dan|dengan|sama|ke) '+table+'(?: (?:kunci|berdasarkan)(?: kolom)? ([^\\n]{1,80}))?$','i').exec(line)))return {id:'data.banding',args:{lama:unquote(m[1]),baru:unquote(m[2]),...(m[3]?{kunci:unquote(m[3])}:{})}}
  if((m=/^simpan skill ([\w .-]{3,60}): ?([\s\S]{10,6000})$/i.exec(text)))return {id:'skill.buat',args:{nama:m[1].trim(),deskripsi:'Langkah kerja '+m[1].trim()+' milik pengguna.',isi:m[2].trim()}}
  if((m=/^hapus skill (?:saya |sendiri )?["“]?([\w .-]{3,60})["”]?$/i.exec(line)))return {id:'skill.hapus',args:{nama:m[1].trim()}}
}
Object.assign(module.exports,{parse,slug})
