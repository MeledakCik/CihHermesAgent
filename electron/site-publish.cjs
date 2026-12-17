// Puts a static website from the project on a public link through the person's own Depup account.
// The app picks and checks the files itself, and every upload or removal shows a card first. A model can ask for it,
// but never sees the sign-in and cannot skip the card.
const fs=require('node:fs/promises')
const path=require('node:path')
const zlib=require('node:zlib')
const {plain}=require('./depup-account.cjs')
const {secretsIn}=require('./dev-tools.cjs')

const MB=1024*1024
const limits={files:500,bytes:10*MB,piece:2.5*MB,batch:2.9*MB,encoded:3.8*MB,entries:20000}
const hours=[1,6,24,72,168]
const output=['dist','build','out','.output/public','dist/client','www','_site']
const places=['public','docs','dist','site','www','web','website','build','out']
// Only what a browser can use. Source code, databases and archives never go along.
const kinds=/\.(?:html?|css|m?js|json|webmanifest|txt|md|xml|csv|svg|png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|mp4|webm|mp3|ogg|wav|pdf|wasm)$/i
const texts=/\.(?:html?|css|m?js|json|webmanifest|txt|md|xml|csv|svg)$/i
// Outside a build folder these only go along when a page mentions them, so a stray list of names or a server script stays home.
const asked=/\.(?:m?js|json|txt|md|xml|csv|pdf)$/i
const standard=/^(?:robots\.txt|sitemap[\w-]*\.xml|llms(?:-full)?\.txt|ads\.txt|\.well-known\/[\w./-]+|(?:site|manifest)\.(?:webmanifest|json))$/i
const closed=/^(?:node_modules|vendor|coverage|__pycache__|venv|bower_components)$/i
const secret=/(?:^\.env|\.(?:pem|key|pfx|p12|secure)$|^(?:credentials?|secrets?|service-?account|client_secret)\b.*\.(?:json|txt|md|csv|xml)$)/i

const fail=text=>{throw Error(text)}
const exists=file=>fs.lstat(file).then(stat=>stat,()=>null)
const size=n=>n<MB?Math.max(1,Math.round(n/1024))+' KB':(n/MB).toFixed(1).replace('.',',')+' MB'
const span=h=>h<24?h+' jam':h/24+' hari'
const when=at=>new Date(at).toLocaleString('id-ID',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'})
const slash=name=>name.split(path.sep).join('/')
const few=(list,n=6)=>list.slice(0,n).join(', ')+(list.length>n?', dan '+(list.length-n)+' lagi':'')

// A page that still points at source code only works after a build.
const raw=html=>/<script\b[^>]*\bsrc\s*=\s*["'](?:\.?\/)?src\/[^"']+["']/i.test(html)||/\bsrc\s*=\s*["'][^"']+\.(?:tsx?|jsx)["']/i.test(html)||html.includes('%PUBLIC_URL%')
async function indexOf(dir){
  const stat=await exists(path.join(dir,'index.html'))
  return stat?.isFile()?stat:null
}
// Finds the folder to publish inside one project folder.
async function pick(dir){
  const manifest=await fs.readFile(path.join(dir,'package.json'),'utf8').then(JSON.parse).catch(()=>null)
  const builds=typeof manifest?.scripts?.build==='string'
  const index=await indexOf(dir)
  if(builds){
    const found=[]
    for(const name of output){
      const stat=await indexOf(path.join(dir,name))
      if(stat)found.push({dir:path.join(dir,name),built:true,at:stat.mtimeMs,project:dir})
    }
    // Angular writes to dist/<name>/browser.
    if(!found.length)for(const entry of await fs.readdir(path.join(dir,'dist'),{withFileTypes:true}).catch(()=>[]))if(entry.isDirectory())for(const sub of ['','browser']){
      const full=path.join(dir,'dist',entry.name,sub),stat=await indexOf(full)
      if(stat)found.push({dir:full,built:true,at:stat.mtimeMs,project:dir})
    }
    if(found.length)return found.sort((a,b)=>b.at-a.at)[0]
  }
  if(index){
    if(!raw(await fs.readFile(path.join(dir,'index.html'),'utf8')))return {dir,built:false,at:index.mtimeMs,project:dir}
    return {build:true,project:dir}
  }
  if(builds)return {build:true,project:dir,next:!!(manifest.dependencies?.next||manifest.devDependencies?.next)}
  for(const name of places){
    const stat=await indexOf(path.join(dir,name))
    if(stat)return {dir:path.join(dir,name),built:false,at:stat.mtimeMs,project:dir}
  }
  return null
}
const unbuilt=found=>found.next?'Proyek Next.js ini belum punya hasil statis. Tambahkan `output: "export"` di next.config, jalankan build, lalu publikasikan lagi. Fitur server tidak ikut jalan di link ini.'
  :'Website ini perlu di-build dulu. Ketik **jalankan skrip build**, lalu publikasikan lagi.'
const unchanged='Belum ada file website yang berubah, jadi belum ada yang dipublikasikan. Kalau isinya sudah benar, ketik **publikasikan web ini**.'
// When a visitor's copy last changed. Looks at any file of the site, because an edit often leaves index.html alone.
async function changedAt({dir,at}){
  const dirs=[dir]
  let newest=at,seen=0
  for(let i=0;i<dirs.length&&seen<4000;i++)for(const entry of await fs.readdir(dirs[i],{withFileTypes:true}).catch(()=>[])){
    if(++seen>4000)break
    if(entry.name.startsWith('.')||closed.test(entry.name))continue
    const full=path.join(dirs[i],entry.name)
    if(entry.isDirectory())dirs.push(full)
    else if(entry.isFile())newest=Math.max(newest,(await fs.stat(full)).mtimeMs)
  }
  return newest
}
// since: only a website that changed after that moment, so an older one is never published in its place.
async function findSite(folder,part,{since=0}={}){
  const root=await fs.realpath(folder)
  if(part){
    const full=path.resolve(root,String(part).trim().replace(/^["']|["']$/g,'')),real=await fs.realpath(full).catch(()=>fail('Folder “'+plain(part,80)+'” tidak ditemukan di proyek.'))
    const rel=path.relative(root,real)
    if(rel.startsWith('..')||path.isAbsolute(rel))fail('Folder website harus berada di dalam proyek yang sedang dibuka.')
    if(rel.split(path.sep).some(name=>name==='.git'||closed.test(name)))fail('Folder ini tidak bisa dipublikasikan.')
    if(!(await fs.stat(real)).isDirectory())fail('Pilih folder yang berisi index.html, bukan satu file.')
    // A folder named as the build result is taken as it is.
    const found=output.includes(slash(rel))&&await indexOf(real)?{dir:real,built:true,at:(await indexOf(real)).mtimeMs,project:path.dirname(real)}:await pick(real)
    if(!found)fail('Belum ada index.html di folder “'+plain(part,80)+'”.')
    if(found.build||since&&await staleBuild(found))fail(unbuilt(found))
    if(since&&await changedAt(found)<since)fail(unchanged)
    return {...found,root}
  }
  const here=await pick(root)
  const others=[]
  let waiting=here?.build?here:null
  if(!since&&here&&!here.build)return {...here,root}
  for(const entry of (await fs.readdir(root,{withFileTypes:true})).slice(0,300)){
    if(!entry.isDirectory()||entry.name.startsWith('.')||closed.test(entry.name))continue
    const found=await pick(path.join(root,entry.name)).catch(()=>null)
    if(found?.build)waiting??=found
    else if(found&&since&&await staleBuild(found))waiting??=found
    else if(found&&(!since||await changedAt(found)>=since))others.push(found)
  }
  if(others.length===1&&!here?.build)return {...others[0],root}
  if(others.length>1)fail('Ada beberapa website di proyek ini: '+few(others.map(row=>'**'+slash(path.relative(root,row.project))+'**'),8)+'. Sebutkan foldernya, misalnya “publikasikan folder '+slash(path.relative(root,others[0].project))+'”.')
  if(since&&here&&!here.build){
    if(await staleBuild(here))fail(unbuilt(here))
    // A new website in its own folder also changes the project around it, so that folder was looked at first.
    if(await changedAt(here)>=since)return {...here,root}
  }
  if(waiting)fail(unbuilt(waiting))
  if(since&&here)fail(unchanged)
  fail('Belum ada website di proyek ini. Link publik butuh file index.html.')
}
async function walk(dir,signal){
  const rows=[],left=[],dirs=['']
  let seen=0
  for(let i=0;i<dirs.length;i++){
    signal?.throwIfAborted()
    for(const entry of await fs.readdir(path.join(dir,dirs[i]),{withFileTypes:true})){
      if(++seen>limits.entries)fail('Folder ini berisi terlalu banyak file untuk dipublikasikan.')
      const name=dirs[i]?dirs[i]+'/'+entry.name:entry.name
      if(entry.isSymbolicLink()){left.push(name);continue}
      if(entry.isDirectory()){if(!closed.test(entry.name)&&(!entry.name.startsWith('.')||name==='.well-known'))dirs.push(name);continue}
      if(!entry.isFile())continue
      if(name.length>300||secret.test(entry.name)||!kinds.test(entry.name)||entry.name.startsWith('.')){left.push(name);continue}
      rows.push(name)
    }
  }
  return {rows,left}
}
// Keys that are meant to be in a page, such as a Firebase web key or Supabase's anon key, only get a remark.
const open=text=>text.replace(/\bAIza[\w-]{30,}/g,'').replace(/\beyJ[\w-]{12,}\.(eyJ[\w-]{12,})\.[\w-]{12,}/g,(all,body)=>{
  try{return JSON.parse(Buffer.from(body,'base64url')).role==='anon'?'':all}catch{return all}
})
// A bundled script is often one very long line, so it is checked in overlapping pieces.
function findKeys(text,all){
  for(let at=0;at<text.length;at+=8500)if(secretsIn(text.slice(at,at+9000),all).length)return true
  return false
}
async function collect({dir,built},signal){
  const {rows,left}=await walk(dir,signal)
  const read=new Map()
  let bytes=0
  const take=async name=>{
    const full=path.join(dir,...name.split('/')),stat=await fs.lstat(full)
    if(!stat.isFile())fail('File '+name+' berubah saat dibaca. Coba lagi.')
    bytes+=stat.size
    if(bytes>limits.bytes)fail('Website ini lebih dari '+size(limits.bytes)+', batas Depup. Kecilkan gambar atau video dulu.')
    const data=await fs.readFile(full)
    read.set(name,data)
    return data
  }
  const maybe=built?[]:rows.filter(name=>asked.test(name)&&!standard.test(name))
  const sure=rows.filter(name=>!maybe.includes(name))
  if(!sure.includes('index.html'))fail('Belum ada index.html di folder ini.')
  let words=''
  const add=async name=>{const data=await take(name);if(texts.test(name)&&!/\.svg$/i.test(name))words+='\n'+data.toString('utf8')}
  for(const name of sure){signal?.throwIfAborted();await add(name)}
  for(let rest=maybe,more=true;more;){
    more=false
    for(const name of rest)if(words.includes(path.posix.basename(name))||words.includes(encodeURIComponent(path.posix.basename(name)))){await add(name);more=true}
    rest=rest.filter(name=>!read.has(name))
    if(!more)left.push(...rest)
  }
  if(read.size>limits.files)fail('Website ini berisi '+read.size+' file, batas Depup '+limits.files+'.')
  const blocked=[],doubt=[]
  for(const [name,data] of read){
    if(!texts.test(name))continue
    const text=data.toString('utf8')
    if(findKeys(open(text),false))blocked.push(name)
    else if(findKeys(text,true))doubt.push(name)
  }
  if(blocked.length)fail('Belum dipublikasikan. Ada kunci akses rahasia di '+few(blocked)+', dan siapa pun bisa membacanya di link publik. Pindahkan kuncinya ke server, lalu coba lagi.')
  return {files:read,left,doubt,bytes}
}
async function staleBuild({dir,built,at,project}){
  if(!built||path.resolve(dir)===path.resolve(project))return false
  let newest=0,seen=0
  const dirs=[path.join(project,'src'),path.join(project,'app'),path.join(project,'pages')]
  for(let i=0;i<dirs.length&&seen<4000;i++)for(const entry of await fs.readdir(dirs[i],{withFileTypes:true}).catch(()=>[])){
    if(++seen>4000)break
    const full=path.join(dirs[i],entry.name)
    if(entry.isDirectory())dirs.push(full)
    else if(entry.isFile())newest=Math.max(newest,(await fs.stat(full)).mtimeMs)
  }
  return newest>at+2000
}
// Cuts the site into calls Depup accepts. A large file is sent in pieces that Depup joins again.
function batches(files,first){
  const order=[...files.keys()].sort((a,b)=>{
    const rank=name=>name==='index.html'?(first?0:3):/\.html?$/i.test(name)?2:1
    return rank(a)-rank(b)||a.localeCompare(b)
  })
  const list=[]
  let now
  const open=()=>list.push(now={files:[],append_files:[],raw:0,encoded:0})
  open()
  for(const name of order){
    const data=files.get(name)
    for(let at=0;at===0||at<data.length;at+=limits.piece){
      const piece=data.subarray(at,at+limits.piece),zip=zlib.gzipSync(piece)
      const small=zip.length<piece.length*.9,content=(small?zip:piece).toString('base64')
      if(now.files.length+now.append_files.length&&(now.raw+piece.length>limits.batch||now.encoded+content.length>limits.encoded||now.append_files.length>=50||at&&first&&list.length===1))open()
      now[at?'append_files':'files'].push({path:name,content,encoding:small?'gzip+base64':'base64'})
      now.raw+=piece.length;now.encoded+=content.length
    }
  }
  return list.map(({files,append_files})=>({...(files.length?{files}:{}),...(append_files.length?{append_files}:{})}))
}

const tools=[
  {id:'situs.terbitkan',title:'Publikasikan website',risk:'run',description:'Tayangkan website statis dari proyek (folder berisi index.html atau hasil build) ke link HTTPS publik sementara lewat akun Depup pengguna. Aplikasi meminta izin pengguna sendiri. Folder yang sama memakai link yang sama lagi.',example:'publikasikan web ini',
    schema:{type:'object',properties:{folder:{type:'string',minLength:1,maxLength:400,description:'Folder di dalam proyek. Kosongkan untuk mencari sendiri.'},nama:{type:'string',minLength:1,maxLength:40,description:'Awalan link, misalnya warung-kopi.'},jam:{type:'integer',enum:hours,minimum:1,maximum:168,description:'Berapa jam link aktif: 1, 6, 24, 72, atau 168.'}},additionalProperties:false}},
  {id:'situs.daftar',title:'Daftar website publik',risk:'read',description:'Lihat website pengguna yang sedang tayang di Depup: link, jumlah kunjungan, dan kapan berakhir.',example:'daftar website publik',schema:{type:'object',properties:{},additionalProperties:false}},
  {id:'situs.hapus',title:'Turunkan website publik',risk:'run',description:'Matikan satu link website di Depup setelah pengguna setuju. Pakai nomor dari daftar website publik.',example:'turunkan website publik 1',schema:{type:'object',properties:{nomor:{type:'integer',minimum:1,maximum:20}},required:['nomor'],additionalProperties:false}},
]

const put='(?:publish|publis|publikasi(?:kan|in)?|publik(?:kan|in)|terbit(?:kan|in)|tayang(?:kan|in)|deploy(?:kan|in)?|online(?:kan|in)|hosting(?:kan|in)?)'
const thing='(?:web(?:site|nya|ku)?|website(?:nya|ku)|situs(?:nya|ku)?|halaman(?:nya| web)?|landing ?page(?:nya)?|portofolio(?:nya|ku)?|portfolio(?:nya|ku)?|proyek(?:nya)?|project(?:nya)?|hasil(?:nya| build)?|folder)'
const polite=/^(?:(?:tolong|coba|bantu|bisa|mohon|please|dong|sekarang|langsung|sekalian|cik) )+/
const tail=/(?: (?:dong|ya|yuk|sekarang|sekalian|aja|saja|deh|nih|langsung|please))+$/
const words=text=>String(text).normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'').replace(polite,'').replace(tail,'')
// Exact sentences only, so “publish artikel ke wordpress” or “cara deploy web” goes on to the model.
function publishIntent(text){
  if(typeof text!=='string'||text.length>300||/[\r\n]/.test(text))return null
  let q=words(text),m
  // Status requests may list existing deployments only. Never publish on a question.
  if(/^(?:(?:cek|lihat|periksa|coba cek) )?(?:apakah )?(?:web(?:site)?|situs|halaman|project|proyek)(?:ku|nya| ini| saya| aku)? (?:udah |sudah |masih )?(?:tayang|live|online|terbit|dipublish|aktif)(?: (?:apa |atau )?(?:belum|belom|nggak|gak|ga))?$/.test(q))return {op:'list',current:true}
  if(new RegExp('^(?:lihat |cek |tampilkan )?(?:daftar )?(?:web(?:site)?|situs|link)(?:ku)? (?:publik|public|online|depup|yang (?:lagi |sedang |sudah )?(?:tayang|online|aktif))$').test(q)||/^(?:lihat |cek )?daftar (?:web(?:site)?|situs) (?:di )?depup$/.test(q))return {op:'list'}
  if((m=/^(?:hapus|turun(?:kan|in)|mati(?:kan|in)|cabut) (?:web(?:site)?|situs|link) (?:publik|public|depup|online)(?: nomor)? (\d{1,2})$/.exec(q)))return {op:'remove',number:Number(m[1])}
  if(/^(?:sambung(?:kan|in)|hubung(?:kan|in))(?: ke)?(?: akun)? depup$/.test(q))return {op:'connect'}
  // “Bikin proyek ini online dong, minta linknya”, “tayangin website ini biar bisa dibuka temenku”.
  q=q.replace(/,? (?:biar|supaya|agar) (?:bisa )?(?:di(?:buka|lihat|liat|akses)|temen\w*|teman\w*|orang)\b.{0,40}$/,'').replace(/(?:,| terus| lalu| dan) ?(?:minta|kasih|kirim(?:in)?|mana) (?:link|url|alamat)(?:nya)?$/,'').replace(tail,'')
  q=q.replace(new RegExp('^(?:bikin(?:in)?|buat(?:in|kan)?|jadi(?:in|kan)) ('+thing+'(?: (?:ini|itu|tadi|ku))?) (?:jadi )?(?:online|publik|tayang)$'),'publish $1')
  let ttl,name
  q=q.replace(/ (?:selama|untuk|buat) (\d{1,3}) (jam|hari)\b/,(all,n,unit)=>{ttl=Number(n)*(unit==='hari'?24:1);return ''})
  q=q.replace(/ (?:dengan nama|namanya|nama(?:kan)?(?: link)?(?:nya)?) ([a-z0-9][a-z0-9 -]{0,38})$/,(all,value)=>{name=value.trim().replace(/ +/g,'-');return ''})
  q=q.replace(/ (?:ke|di|pake|pakai|lewat|via) (?:depup|internet|publik|public|link publik|url publik|url public|online)\b/g,'').replace(tail,'')
  let folder
  // The folder keeps the letters the person typed.
  q=q.replace(/ (?:dari |di |yang di )?folder ("[^"]+"|[\w./\\-]+)$/,(all,value)=>{
    if(/^(?:ini|itu|nya)$/.test(value))return ''
    const clean=value.replace(/^"|"$/g,''),at=text.toLowerCase().lastIndexOf(clean)
    folder=at<0?clean:text.slice(at,at+clean.length)
    return ''
  })
  const subject='(?: (?:(?:semua )?'+thing+')(?: (?:ini|itu|tadi|yang (?:tadi|barusan|baru)(?: (?:di)?(?:buat|bikin))?|barusan|saya|aku|ku|statis))*)?'
  const own=new RegExp('^'+put+subject+'$').test(q)||folder&&q===''
  const link=new RegExp('^(?:jadi(?:kan|in)|ubah|bikin(?:in|kan)?|buat(?:in|kan)?|kasih|minta|ganti)'+subject+'(?: (?:jadi|menjadi|ke|punya))? (?:link|url|alamat)(?: (?:yang )?(?:publik|public|online))(?:nya)?(?: (?:untuk|buat|dari)'+subject+')?$').test(q)
  if(!own&&!link)return null
  // “Deploy” alone can mean anything, also an app or a server.
  if(own&&!folder&&new RegExp('^'+put+'$').test(q)&&!/\b(?:depup|internet|publi[ck])\b/i.test(text))return null
  return {op:'publish',...(folder?{folder}:{}),...(name?{name}:{}),...(ttl?{hours:hours.find(h=>h>=ttl)||168}:{})}
}
// Saying where the result goes also keeps it from being answered as plain chat.
// “Buatkan website kopi lalu publikasikan”: the model builds it, and the app publishes it afterwards with its own card.
function splitPublish(text){
  if(typeof text!=='string'||text.length>20000)return null
  const m=/^([\s\S]+?)(?:[,.;]\s*|\s+)(?:(?:dan|lalu|terus|trus|kemudian|sekalian|habis itu|abis itu|setelah itu|kalau sudah(?: jadi)?|kalo udah(?: jadi)?)\s+)+([^\r\n,.;]{4,120})[.!]?\s*$/i.exec(text)
  if(!m||!/\b(?:web(?:site)?|situs|landing ?page|halaman|portofolio|portfolio|html)\b/i.test(m[1]))return null
  // “Jadwalkan …” and “ingatkan …” keep their whole sentence.
  if(!/^(?:buat|bikin|rancang|desain|ubah|perbaiki|ganti|tambah|update|perbarui|build|edit)\w*\b/.test(words(m[1])))return null
  const publish=publishIntent(m[2])||(new RegExp('^'+put+'$').test(words(m[2]))?{op:'publish'}:null)
  return publish?.op==='publish'?{build:m[1].trim().replace(/[.!]+$/,'')+'. Simpan hasilnya sebagai file di folder proyek ini.',publish}:null
}

function createPublisher({depup,read,write,request=globalThis.fetch}){
  let store,busy=false
  const load=async()=>store??=await read().catch(()=>null)||{}
  const remember=async(key,row)=>{await load();const sites={...store.sites};if(row)sites[key]=row;else delete sites[key];await write(store={...store,sites})}
  const cancelled=text=>Object.assign(new String(text),{denied:true})
  // Signs in from the chat when needed. False means the person said no.
  async function ready({ask,signal,activity}){
    const state=await depup.status()
    if(state.connected)return true
    if(!await ask({kind:'model',title:'Sambungkan akun Depup?',info:'Browser akan membuka depup.cloud. Masuk di sana, lalu tekan Izinkan. Cukup sekali.',detail:'Cik Hermes hanya dipakai untuk mengelola website publikmu. Izinnya disimpan terenkripsi di laptop ini.',button:'Buka Depup'}))return false
    activity?.('Menunggu login Depup di browser','browser')
    await depup.connect({signal})
    activity?.('Akun Depup tersambung','agent')
    return true
  }
  // A permission that ended is renewed in the same chat, once.
  async function signedIn(ctx,task){
    if(!await ready(ctx))return null
    try{return await task()}catch(error){
      if(!error.setup)throw error
      if(!await ready(ctx))return null
      return task()
    }
  }
  const notConnected=()=>cancelled('Dibatalkan. Akun Depup belum tersambung, jadi tidak ada yang dipublikasikan.')
  const sitesNow=async signal=>{
    const data=await depup.call('list_websites',{},{signal})
    return {sites:(Array.isArray(data.sites)?data.sites:[]).filter(row=>typeof row?.id==='string'&&String(row.url).startsWith('https://')),max:Number(data.maxSites)||3}
  }
  const line=(row,i)=>(i+1)+'. '+row.url+' · '+(Number(row.views)||0)+' kunjungan · sampai '+when(row.expiresAt)
  async function list(ctx,current=false){
    const data=await signedIn(ctx,()=>sitesNow(ctx.signal))
    if(!data)return notConnected()
    if(current){
      await load()
      const root=(await fs.realpath(ctx.folder)).toLowerCase()
      const ids=new Set(Object.entries(store.sites||{}).filter(([key])=>key===root||key.startsWith(root+path.sep)).map(([,v])=>v.id))
      if(!ids.size)return 'Belum ada link Depup yang tercatat untuk proyek ini di laptop ini. Ketik **daftar situs Depup** untuk mengecek akunmu.'
      const live=data.sites.filter(s=>ids.has(s.id))
      return live.length?'Depup mencatat link aktif untuk proyek ini.\n\n'+live.map(line).join('\n'):'Link proyek ini tidak ditemukan di daftar website aktif akun Depup.'
    }
    return data.sites.length?'**Website publik ('+data.sites.length+' dari '+data.max+')**\n\n'+data.sites.map(line).join('\n')+'\n\nUntuk mematikan satu link, ketik **turunkan website publik 1**.':'Belum ada website yang tayang di Depup. Buka proyeknya, lalu ketik **publikasikan web ini**.'
  }
  async function remove({number},ctx){
    const data=await signedIn(ctx,()=>sitesNow(ctx.signal))
    if(!data)return notConnected()
    const row=data.sites[number-1]||fail('Nomor website tidak ada. Ketik **daftar website publik** dulu.')
    if(!await ctx.ask({kind:'terminal',title:'Matikan link ini?',info:'Link langsung tidak bisa dibuka lagi dan tidak bisa dikembalikan. File di laptop tetap ada.',detail:row.url,button:'Matikan link'}))return cancelled('Dibatalkan. Link tetap aktif.')
    ctx.signal.throwIfAborted()
    await depup.call('delete_website',{site_id:row.id},{signal:ctx.signal})
    await load()
    for(const [key,site] of Object.entries(store.sites||{}))if(site.id===row.id)await remember(key)
    return 'Link '+row.url+' sudah dimatikan.'
  }
  async function reachable(url,signal){
    return request(url,{redirect:'follow',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])}).then(async response=>{await response.body?.cancel();return response.ok},()=>false)
  }
  async function publish({folder:part,name,hours:chosen,since},ctx){
    const site=await findSite(ctx.folder,part,{since})
    ctx.activity?.('Memeriksa file website','agent')
    const {files,left,doubt,bytes}=await collect(site,ctx.signal)
    const key=site.dir.toLowerCase()
    const online=await signedIn(ctx,()=>sitesNow(ctx.signal))
    if(!online)return notConnected()
    await load()
    const old=online.sites.find(row=>row.id===store.sites?.[key]?.id)
    if(!old&&online.sites.length>=online.max)fail('Akun Depup kamu sudah memakai '+online.sites.length+' dari '+online.max+' link. Matikan salah satu dulu, misalnya **turunkan website publik 1**.\n\n'+online.sites.map(line).join('\n'))
    const time=hours.includes(chosen)?chosen:168
    // The name becomes part of a public address, so the card shows it.
    const title=plain(name||path.basename(site.project),40).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'website'
    const spa=site.built&&!files.has('404.html')&&[...files.keys()].filter(file=>/\.html?$/i.test(file)).length===1
    const where=slash(path.relative(site.root,site.dir))||path.basename(site.root)
    const notes=[
      ...(await staleBuild(site)?['Perhatian: kode sudah berubah setelah build terakhir. Yang tayang adalah hasil build lama.']:[]),
      ...(doubt.length?['Periksa dulu, mungkin ada sandi atau kunci di: '+few(doubt)]:[]),
      ...(left.length?['Tidak ikut: '+few(left)]:[])]
    const names=[...files.keys()]
    if(!await ctx.ask({kind:'terminal',title:old?'Perbarui website publik ini?':'Publikasikan website ini?',
      info:'Siapa pun yang punya link bisa membukanya. '+(old?old.url:'Alamatnya diawali “'+title+'”')+', aktif '+span(time)+' lewat akun Depup kamu.',
      detail:['Folder: '+where+' · '+names.length+' file · '+size(bytes),...notes,'',...names.slice(0,60),...(names.length>60?['… dan '+(names.length-60)+' file lagi']:[])].join('\n'),
      button:old?'Perbarui':'Publikasikan'}))return cancelled('Dibatalkan. Tidak ada yang dipublikasikan.')
    ctx.signal.throwIfAborted()
    // The files that were read for the card are the files that are sent.
    const calls=batches(files,!old)
    let result,id=old?.id,sent=0
    const progress=()=>ctx.activity?.('Mengirim website ke Depup'+(calls.length>1?' · '+(sent+1)+'/'+calls.length:''),'agent')
    try{
      let gone=[]
      if(old){
        const before=await depup.call('inspect_website',{site_id:old.id},{signal:ctx.signal})
        const had=(Array.isArray(before.files)?before.files:[]).filter(row=>typeof row?.path==='string')
        gone=had.map(row=>row.path).filter(file=>!files.has(file))
        // Old files normally go last, so visitors never miss one. Near the size limit they make room first.
        if(gone.length&&had.reduce((n,row)=>n+(Number(row.size)||0),0)+bytes>limits.bytes||had.length+files.size>limits.files){
          const spare=gone.filter(file=>file!=='index.html')
          for(let i=0;i<spare.length;i+=100)await depup.call('update_website',{site_id:old.id,delete_paths:spare.slice(i,i+100)},{signal:ctx.signal})
          gone=[]
        }
      }
      for(const call of calls){
        progress()
        const last=sent===calls.length-1
        result=id?await depup.call('update_website',{site_id:id,...call,...(last?{ttl_hours:time,spa,...(gone.length?{delete_paths:gone.slice(0,100)}:{})}:{})},{signal:ctx.signal})
          :await depup.call('deploy_website',{name:title,ttl_hours:time,spa,...call},{signal:ctx.signal})
        if(!/^[\w-]{1,100}$/.test(result.id||'')||!String(result.url).startsWith('https://'))fail('Depup tidak mengembalikan link. Cek dengan **daftar website publik**.')
        id=result.id;sent++
        await remember(key,{id,url:result.url})
      }
      for(let i=100;i<gone.length;i+=100)result=await depup.call('update_website',{site_id:id,delete_paths:gone.slice(i,i+100)},{signal:ctx.signal})
    }catch(error){
      ctx.signal.throwIfAborted()
      if(result)throw Error('Website baru terkirim sebagian ('+sent+' dari '+calls.length+' bagian) di '+result.url+'. Publikasikan lagi untuk melengkapinya. '+error.message)
      throw error.unsure?Error(error.message+' Belum pasti apakah website sempat terkirim. Cek dengan **daftar website publik** sebelum mengulang.'):error
    }
    ctx.activity?.('Mengecek link publik','browser')
    const open=await reachable(result.url,ctx.signal)
    const warnings=(Array.isArray(result.warnings)?result.warnings:[]).slice(0,3).map(text=>'- '+plain(text,260).replace(/\s*(?:Kamu bisa menyusulkan|Perbaiki dengan|Gunakan tool)[\s\S]*$/,''))
    return 'Website '+(old?'sudah diperbarui di link yang sama':'sudah tayang')+': '+result.url+'\n\nAktif sampai **'+when(result.expiresAt)+'**. Publikasikan lagi folder ini kapan saja untuk memperbarui isinya atau memperpanjang waktunya.'+
      (open?'':'\n\nLink-nya belum bisa dibuka dari laptop ini. Biasanya perlu beberapa detik, jadi coba buka sebentar lagi.')+
      (warnings.length?'\n\nCatatan dari Depup:\n'+warnings.join('\n'):'')
  }
  async function run(intent,ctx){
    if(!ctx.agent&&intent.op!=='list')fail('Pilih mode Agent untuk mengelola website publik.')
    if(busy)fail('Masih ada langkah Depup yang berjalan. Tunggu sampai selesai.')
    busy=true
    try{
      if(intent.op==='connect')return await ready(ctx)?'Akun Depup tersambung. Buka proyek website, lalu ketik **publikasikan web ini**.':notConnected()
      return await ({list:ctx=>list(ctx,intent.current),remove:(ctx)=>remove(intent,ctx),publish:(ctx)=>publish(intent,ctx)})[intent.op](ctx)
    }finally{busy=false}
  }
  return {run:async(intent,ctx)=>String(await run(intent,ctx)),
    // For a model. The same cards are shown.
    tool:async(id,args={},ctx)=>String(await run(id==='situs.daftar'?{op:'list'}:id==='situs.hapus'?{op:'remove',number:args.nomor}:id==='situs.terbitkan'?{op:'publish',folder:args.folder,name:args.nama,hours:args.jam}:fail('Tool tidak dikenal.'),ctx))}
}
module.exports={createPublisher,publishIntent,splitPublish,findSite,collect,batches,tools,limits}
