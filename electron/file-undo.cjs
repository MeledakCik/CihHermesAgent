// Two ways back after a mistake with files. Codex, Copilot and the Hermes runtime change files with their own tools, so
// the project is copied before one of them starts and what it changed can be put back. The built-in delete tool names
// every file on its card and moves them to the Recycle Bin.
// Copies stay on this laptop, in the app's own folder, and are never sent anywhere.
const fs=require('node:fs/promises')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const {scan}=require('./project-scan.cjs')

// Generated folders can be made again, and Git keeps its own history.
const rebuilt=/^(?:\.git|node_modules|bower_components|\.venv|venv|__pycache__|\.next|\.nuxt|\.cache|\.gradle|\.turbo|coverage|target|dist|build|release|out)$/i
// Keys and passwords are not copied to a second place. Only their names are kept, to say so when one disappears.
const secret=/^\.env|secret|password|credentials?|\.(?:pem|key|pfx|p12|secure|keystore|jks)$/i
const LIMITS={files:20000,bytes:500*1024*1024,file:50*1024*1024,keep:5,all:20,days:7}
const few=(names,n=5)=>names.slice(0,n).map(name=>'`'+name.replaceAll('`',"'")+'`').join(', ')+(names.length>n?', dan '+(names.length-n)+' lagi':'')
const same=(a,b)=>!!a&&!!b&&a.size===b.size&&Math.abs(a.time-b.time)<2
const key=folder=>path.resolve(folder).toLowerCase()
async function pool(rows,work,size=16){
  let next=0
  await Promise.all(Array.from({length:Math.min(size,rows.length)},async()=>{while(next<rows.length)await work(rows[next++])}))
}
async function walk(folder,{signal,limits}){
  const root=await fs.realpath(folder),dirs=[''],files=new Map(),left=[]
  let bytes=0,partial=false
  for(let i=0;i<dirs.length;i++){
    signal?.throwIfAborted()
    const entries=await fs.readdir(path.join(root,dirs[i]),{withFileTypes:true}).catch(error=>{if(!dirs[i])throw error;partial=true;return []})
    for(const entry of entries){
      const name=dirs[i]?dirs[i]+'/'+entry.name:entry.name
      if(entry.isSymbolicLink())continue
      if(entry.isDirectory()){if(!rebuilt.test(entry.name))dirs.push(name);continue}
      if(!entry.isFile())continue
      if(secret.test(entry.name)){left.push(name);continue}
      const stat=await fs.lstat(path.join(root,name)).catch(()=>null)
      if(!stat)continue
      if(stat.size>limits.file){left.push(name);continue}
      if(files.size>=limits.files||bytes+stat.size>limits.bytes)return {root,files,left,bytes,partial:true}
      bytes+=stat.size;files.set(name,{size:stat.size,time:stat.mtimeMs})
    }
  }
  return {root,files,left,bytes,partial}
}
function createBackups({root,limits:custom={}}){
  const limits={...LIMITS,...custom},home=()=>typeof root==='function'?root():root
  const place=id=>path.join(home(),id)
  const write=async meta=>{
    const file=path.join(place(meta.id),'isi.json'),temp=file+'.tmp'
    await fs.writeFile(temp,JSON.stringify(meta));await fs.rename(temp,file)
  }
  async function list(){
    const rows=[]
    for(const id of await fs.readdir(home()).catch(()=>[])){
      if(!/^\d{13}-[0-9a-f-]{36}$/.test(id))continue
      const meta=await fs.readFile(path.join(place(id),'isi.json'),'utf8').then(JSON.parse).catch(()=>null)
      rows.push(meta?.id===id?meta:{id,broken:true})
    }
    return rows.sort((a,b)=>b.id.localeCompare(a.id))
  }
  const drop=id=>fs.rm(place(id),{recursive:true,force:true,maxRetries:3}).catch(()=>{})
  async function prune(){
    const seen=new Map();let all=0
    for(const meta of await list()){
      const age=Date.now()-Number(meta.id.slice(0,13))
      // Without its list a copy was never finished. One that is still being made is younger than an hour.
      if(meta.broken){if(age>3600000)await drop(meta.id);continue}
      const count=(seen.get(meta.folder)||0)+1;seen.set(meta.folder,count)
      if(count>limits.keep||++all>limits.all||age>limits.days*86400000)await drop(meta.id)
    }
  }
  async function take({folder,label='',signal}){
    const {root:base,files,left,bytes,partial}=await walk(folder,{signal,limits})
    const before=(await list()).find(meta=>!meta.broken&&meta.folder===key(folder)),known=new Map(before?.files.map(row=>[row.name,row])||[])
    const id=Date.now()+'-'+randomUUID(),rows=[],lost=[]
    await fs.mkdir(place(id),{recursive:true})
    try{
      await pool([...files].map(([name,stat],n)=>({name,...stat,n})),async row=>{
        signal?.throwIfAborted()
        const target=path.join(place(id),String(row.n)),old=known.get(row.name)
        // An unchanged file is shared with the previous copy, so it takes no extra room.
        if(old&&same(old,row)&&await fs.link(path.join(place(before.id),String(old.n)),target).then(()=>true,()=>false))return rows.push(row)
        try{await fs.copyFile(path.join(base,row.name),target);rows.push(row)}
        catch(error){if(error.code==='ENOSPC')throw error;await fs.rm(target,{force:true}).catch(()=>{});lost.push(row.name)}
      })
      const meta={id,folder:key(folder),label,files:rows,left:[...left,...lost].slice(0,2000),partial:partial||lost.length>0}
      await write(meta)
      await prune()
      return {id,count:rows.length,bytes,partial:meta.partial,left:meta.left.length}
    }catch(error){await drop(id);throw error}
  }
  const read=async id=>(await list()).find(meta=>meta.id===id&&!meta.broken)
  const stat=async(folder,name)=>fs.lstat(path.join(folder,name)).then(s=>s.isFile()?{size:s.size,time:s.mtimeMs}:{size:-1,time:0},()=>null)
  // What the run did. A copy that turned out not to be needed is removed.
  async function finish(id,folder){
    const meta=await read(id)
    if(!meta)return null
    const changed=[],removed=[],after={},gone=[]
    await pool(meta.files,async row=>{
      const now=await stat(folder,row.name)
      if(same(row,now))return
      after[row.name]=now;(now?changed:removed).push(row.name)
    })
    await pool(meta.left,async name=>{if(!await stat(folder,name))gone.push(name)})
    const known=new Set([...meta.files.map(row=>row.name),...meta.left])
    const added=meta.partial?[]:[...(await walk(folder,{limits}).catch(()=>({files:new Map()}))).files.keys()].filter(name=>!known.has(name))
    for(const names of [changed,removed,gone,added])names.sort()
    if(!changed.length&&!removed.length)await drop(id)
    else await write({...meta,after,added:added.slice(0,2000)})
    return {changed,removed,added,gone}
  }
  async function plan(folder,wanted){
    const meta=(await list()).find(row=>!row.broken&&row.folder===key(folder))
    if(!meta)return null
    const rows=[]
    await pool(meta.files,async row=>{
      if(wanted&&!wanted(row.name))return
      // When the app closed during the run there is no “after”, so every difference counts.
      if(meta.after&&!Object.hasOwn(meta.after,row.name))return
      const now=await stat(folder,row.name)
      if(!same(row,now))rows.push({...row,now,later:!!meta.after&&!!now&&!same(now,meta.after[row.name])})
    })
    return {meta,rows:rows.sort((a,b)=>a.name.localeCompare(b.name))}
  }
  // The versions that are about to be replaced are kept first, so putting back can itself be undone.
  async function keep(folder,meta,rows){
    const id=Date.now()+'-'+randomUUID(),files=rows.map((row,n)=>({name:row.name,...row.now,n})),after=Object.fromEntries(rows.map(row=>[row.name,{size:row.size,time:row.time}]))
    await fs.mkdir(place(id),{recursive:true})
    try{for(const row of files)await fs.copyFile(path.join(folder,row.name),path.join(place(id),String(row.n)));await write({id,folder:meta.folder,label:'sebelum dikembalikan',files,left:[],after,added:[]})}
    catch(error){await drop(id);throw error}
  }
  return {take,finish,plan,keep,stat,copy:(meta,row)=>path.join(place(meta.id),String(row.n))}
}
// Where a copied file goes back to. A folder that became a link meanwhile is never followed out of the project.
async function inside(folder,name){
  const root=await fs.realpath(folder),full=path.resolve(root,name),rel=path.relative(root,full)
  if(!rel||rel.startsWith('..')||path.isAbsolute(rel))throw Error('Di luar proyek.')
  let current=root
  for(const part of rel.split(path.sep)){
    current=path.join(current,part)
    const stat=await fs.lstat(current).catch(error=>{if(error.code!=='ENOENT')throw error;return null})
    if(!stat)break
    if(stat.isSymbolicLink()||(await fs.realpath(current)).toLowerCase()!==current.toLowerCase())throw Error('Tautan tidak diikuti.')
  }
  return full
}
// One sentence under the answer. Says what cannot be put back as well.
function note(done){
  if(!done)return ''
  const {changed,removed,gone}=done,parts=[]
  if(changed.length)parts.push(changed.length+' file diubah ('+few(changed,3)+')')
  if(removed.length)parts.push(removed.length+' file dihapus ('+few(removed,3)+')')
  return (parts.length?'Cadangan tersimpan: '+parts.join(' dan ')+'. Ketik **balikin perubahan terakhir** untuk mengembalikannya.':'')+
    (gone.length?(parts.length?'\n\n':'')+'Yang hilang dan tidak ikut dicadangkan: '+few(gone)+'.':'')
}
const size=n=>n<1024?n+' B':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1).replace('.',',')+' MB'
const LIST=200

module.exports.createBackups=createBackups
module.exports.note=note
module.exports.tools=({locate,denied,globRegex})=>({
  async 'file.hapus'({files},ctx){
    const wanted=[...new Set(files.map(name=>name.trim().replace(/\\/g,'/').replace(/^\.\//,'')))],picked=new Map(),missing=[]
    let found
    const names=async()=>found||=await scan(ctx)
    for(const name of wanted){
      let hits=[]
      if(!/[*?]/.test(name)){
        const file=await locate(ctx.folder,name).catch(error=>{if(/tidak ditemukan/.test(error.message)&&!name.includes('/'))return null;throw error})
        hits=file?[file.rel]:(await names()).names.filter(row=>row.toLowerCase().endsWith('/'+name.toLowerCase()))
      }else{
        const match=globRegex(name);hits=(await names()).names.filter(row=>match.test(row))
      }
      if(!hits.length)missing.push(name)
      for(const hit of hits){
        const file=await locate(ctx.folder,hit),stat=await fs.lstat(file.full)
        picked.set(file.rel,{size:stat.size,time:stat.mtimeMs})
      }
      if(picked.size>LIST)throw Error('Yang cocok lebih dari '+LIST+' file. Sebutkan foldernya atau pola yang lebih sempit, supaya semua namanya bisa kamu periksa.')
    }
    if(!picked.size)throw Error('Tidak ada file yang cocok dengan '+missing.join(', ')+'. Tidak ada yang dihapus.')
    const rows=[...picked].sort(([a],[b])=>a.localeCompare(b))
    if(!await ctx.ask({kind:'terminal',title:rows.length===1?'Hapus file '+rows[0][0]+'?':'Hapus '+rows.length+' file ini?',info:'Dipindahkan ke Recycle Bin, dari '+ctx.folder+(found?.partial?'\nSebagian folder tidak ikut dicari.':'')+(missing.length?'\nTidak ditemukan: '+missing.join(', '):''),
      detail:rows.map(([name,stat])=>name+'  ('+size(stat.size)+')').join('\n'),button:rows.length===1?'Hapus':'Hapus '+rows.length+' file'}))return denied('Dibatalkan. Tidak ada file yang dihapus.')
    if(!ctx.trash)throw Error('Recycle Bin tidak tersedia di sini. Tidak ada file yang dihapus.')
    const done=[],kept=[]
    for(const [name,before] of rows){
      if(ctx.signal.aborted)break
      try{
        // The yes covers the file that was on the card. One that changed meanwhile stays.
        const file=await locate(ctx.folder,name),stat=await fs.lstat(file.full)
        if(!same(before,{size:stat.size,time:stat.mtimeMs})){kept.push(name+' (berubah saat menunggu izin)');continue}
        await ctx.trash(file.full)
        if(await fs.lstat(file.full).then(()=>true,()=>false))kept.push(name);else done.push(name)
      }catch{kept.push(name)}
    }
    if(!done.length)throw Error('Tidak ada file yang terhapus. Mungkin sedang dibuka aplikasi lain: '+kept.join(', '))
    return 'File **'+(done.length===1?done[0]+'**':done.length+' buah**')+' dipindahkan ke Recycle Bin.'+(done.length>1?'\n'+done.map(name=>'- '+name).join('\n'):'')+
      (kept.length?'\n\nTidak terhapus:\n'+kept.map(name=>'- '+name).join('\n'):'')+(rows.length>done.length+kept.length?'\n\nDihentikan sebelum sisanya dihapus.':'')
  },
  async 'file.pulihkan'({files},ctx){
    if(!ctx.backups)throw Error('Cadangan tidak tersedia di sini.')
    const match=files?.length?files.map(name=>name.trim().replace(/\\/g,'/').replace(/^\.\//,'')).map(name=>/[*?]/.test(name)||!name.includes('/')?globRegex(name.includes('.')||/[*?]/.test(name)?name:name+'.*'):{test:row=>row.toLowerCase()===name.toLowerCase()}):null
    const plan=await ctx.backups.plan(ctx.folder,match&&(name=>match.some(rule=>rule.test(name))))
    if(!plan)throw Error('Belum ada cadangan untuk proyek ini. Cadangan dibuat sebelum Codex, Copilot, atau Hermes mengubah file, dan disimpan paling lama 7 hari. File yang dihapus lewat tool hapus ada di Recycle Bin.')
    const {meta,rows}=plan
    if(!rows.length)throw Error(match?'File itu tidak berubah sejak cadangan terakhir, atau tidak ada di cadangan.':'Semua file sudah sama dengan cadangan terakhir. Tidak ada yang perlu dikembalikan.')
    const when=new Date(Number(meta.id.slice(0,13))).toLocaleString('id-ID',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})
    const back=rows.filter(row=>!row.now),change=rows.filter(row=>row.now)
    if(rows.length>LIST*5)throw Error('Ada '+rows.length+' file yang berbeda. Sebutkan nama atau polanya, misalnya “balikin file *.js”.')
    if(!await ctx.ask({kind:'terminal',title:'Kembalikan '+rows.length+' file?',info:'Ke cadangan '+when+(meta.label?' ('+meta.label+')':'')+', di '+ctx.folder+
      (change.length?'\nVersi yang sekarang disimpan dulu, jadi langkah ini juga bisa dibalik.':'')+(meta.added?.length?'\nFile yang dibuat setelah cadangan tidak dihapus.':''),
      detail:[...back.map(row=>'+ '+row.name+'  (terhapus, dikembalikan)'),...change.map(row=>'~ '+row.name+(row.later?'  (kamu ubah lagi setelahnya)':'  (kembali ke isi lama)'))].join('\n'),button:'Kembalikan'}))return denied('Dibatalkan. Tidak ada file yang dikembalikan.')
    ctx.signal.throwIfAborted()
    if(change.length)await ctx.backups.keep(ctx.folder,meta,change)
    const done=[],kept=[]
    for(const row of rows){
      try{
        const file={full:await inside(ctx.folder,row.name)}
        const now=await ctx.backups.stat(ctx.folder,row.name)
        if(row.now?!same(row.now,now):now){kept.push(row.name+' (berubah saat menunggu izin)');continue}
        await fs.mkdir(path.dirname(file.full),{recursive:true})
        const temp=file.full+'.'+randomUUID()+'.tmp'
        try{await fs.copyFile(ctx.backups.copy(meta,row),temp);await fs.utimes(temp,new Date(),new Date(row.time));await fs.rename(temp,file.full)}finally{await fs.rm(temp,{force:true}).catch(()=>{})}
        done.push(row.name)
      }catch{kept.push(row.name)}
    }
    if(!done.length)throw Error('Tidak ada file yang bisa dikembalikan. Mungkin sedang dibuka aplikasi lain: '+kept.slice(0,20).join(', '))
    return 'File **'+(done.length===1?done[0]+'**':done.length+' buah**')+' dikembalikan ke cadangan '+when+'.'+(done.length>1?'\n'+done.slice(0,50).map(name=>'- '+name).join('\n')+(done.length>50?'\n- dan '+(done.length-50)+' lagi':''):'')+
      (kept.length?'\n\nTidak dikembalikan:\n'+kept.slice(0,50).map(name=>'- '+name).join('\n'):'')
  }
})
const bare=text=>text.trim().replace(/^["“'`]([\s\S]*)["”'`]$/,'$1')
module.exports.parse=(text,line)=>{
  let m
  const plain=line.replace(/^approve\s+/i,'').replace(/\s+(?:sekarang|dong|ya|aja|saja)$/i,'')
  if(/^(?:balikin|kembalikan|pulihkan|batalkan|batalin|urungkan|undo) (?:semua )?(?:perubahan|file)(?: file)?(?: (?:terakhir|tadi|barusan|yang (?:tadi |barusan )?(?:terhapus|kehapus|dihapus|diubah|berubah|hilang)(?: tadi| barusan)?|(?:(?:oleh|dari|sama) )?(?:codex|copilot|hermes)(?: tadi)?)){0,2}$/i.test(plain))return {id:'file.pulihkan',args:{}}
  if((m=/^(?:balikin|kembalikan|pulihkan) file ("[^"\n]+"|[^\s"]*[.*][^\s"]*)$/i.exec(plain)))return {id:'file.pulihkan',args:{files:[bare(m[1])]}}
  const del='(?:hapus|hapuskan|hapusin|buang|buangin|delete|remove)'
  const inside='(?: (?:di|dari|dalam) (?:folder ("[^"\\n]+"|(?!ini\\b)[\\w./\\\\-]+)|(?:folder|proyek|project) ini|sini))?'
  const join=(folder,name)=>folder?bare(folder).replace(/\\/g,'/').replace(/\/$/,'')+'/**/'+name:name
  if((m=new RegExp('^'+del+' (?:semua|seluruh|all) (?:file|berkas) (?:\\*?(\\.[a-z0-9]{1,8}|(?:log|tmp|bak|txt|csv|json|js|ts|png|jpe?g|pdf|docx|xlsx|zip)(?![\\w.]))|(\\*[\\w.*-]+))(?:nya)?'+inside+'$','i').exec(plain)))return {id:'file.hapus',args:{files:[join(m[3],m[1]?'*.'+m[1].replace('.',''):m[2])]}}
  if((m=new RegExp('^'+del+' (?:file|berkas) ((?:"[^"\\n]+"|[^\\s",]+\\.[a-z0-9]{1,8})(?:(?:,| dan|, dan) (?:"[^"\\n]+"|[^\\s",]+\\.[a-z0-9]{1,8}))*)'+inside+'$','i').exec(plain))){
    const names=[...m[1].matchAll(/"([^"\n]+)"|([^\s",]+\.[a-z0-9]{1,8})/gi)].map(part=>part[1]||part[2])
    return {id:'file.hapus',args:{files:names.map(name=>m[2]?bare(m[2]).replace(/\\/g,'/').replace(/\/$/,'')+'/'+name:name)}}
  }
}
