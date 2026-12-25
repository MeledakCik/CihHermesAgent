// Customer service on the owner's own server, without the desktop app: node cs-server.cjs
// It uses the same connections and customer rules as the app. It has no tools, so nobody can make it do anything else.
const fs=require('node:fs/promises')
const path=require('node:path')
const {createConnections,adapters}=require('./connections.cjs')
const FILES=['cs-server.cjs','connections.cjs','connect-telegram.cjs','connect-discord.cjs','connect-whatsapp.cjs','customer-service.cjs','security.cjs','redact.cjs','phrasing.cjs','model-sources.cjs']
const filled=value=>!!value&&(typeof value==='string'?!!value.trim():Object.values(value).every(v=>String(v||'').trim()))

function modelAsk({url,key,name},request=globalThis.fetch){
  let base
  try{base=new URL(url)}catch{throw Error('Alamat model di pengaturan.json tidak valid.')}
  if(base.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(base.hostname))throw Error('Alamat model harus memakai https.')
  if(!name)throw Error('Isi nama model di pengaturan.json.')
  return async(prompt,signal)=>{
    const response=await request(String(url).replace(/\/+$/,'')+'/chat/completions',{method:'POST',redirect:'error',headers:{'content-type':'application/json',...(key?{authorization:'Bearer '+key}:{})},
      body:JSON.stringify({model:name,messages:[{role:'user',content:prompt}]}),signal:signal||AbortSignal.timeout(90000)})
    if(!response.ok)throw Error('Model menjawab dengan error '+response.status+'.')
    const choice=(await response.json()).choices?.[0]
    if(choice?.finish_reason==='length')throw Error('Jawaban model terpotong.')
    return String(choice?.message?.content||'').replace(/<think>[\s\S]*?<\/think>/g,'')
  }
}
async function serve({dir,log=console.log,request,options={},list=adapters}){
  const read=async(name,missing)=>{
    let text
    try{text=await fs.readFile(path.join(dir,name),'utf8')}catch(error){if(error.code==='ENOENT'&&missing)return missing;throw error}
    try{return JSON.parse(text.replace(/^\uFEFF/,''))}catch{throw Error(name+' bukan JSON yang benar. Periksa koma dan tanda kutipnya.')}
  }
  const config=await read('pengaturan.json'),store=await read('data.json',{links:{}})
  store.links??={}
  await fs.chmod(path.join(dir,'pengaturan.json'),0o600).catch(()=>{})
  const wanted=list.filter(a=>filled(config[a.id]))
  if(!wanted.length)throw Error('Isi minimal satu sambungan di pengaturan.json.')
  // A connection that was taken out of the settings file stops, and its customer data goes with it.
  for(const id of Object.keys(store.links))if(!wanted.some(a=>a.id===id))delete store.links[id]
  let last=Promise.resolve()
  const write=value=>last=last.catch(()=>{}).then(async()=>{
    const file=path.join(dir,'data.json')
    await fs.writeFile(file+'.tmp',JSON.stringify(value),{mode:0o600});await fs.rename(file+'.tmp',file)
  })
  const seen=new Map()
  const show=async()=>{
    for(const link of (await hub.view()).links.filter(l=>l.connected)){
      const line=link.name+': '+({on:'tersambung',wait:'menyambung',retry:'mencoba lagi',refused:'perlu diperbaiki',off:'mati'})[link.state]+(link.note?'. '+link.note:'')
      if(seen.get(link.id)!==line){seen.set(link.id,line);log(line)}
    }
  }
  const problem=error=>log('Masalah: '+String(error?.message||error).slice(0,300))
  const hub=createConnections({read:async()=>store,write,ask:modelAsk(config.model||{},request),status:async()=>'Server menyala.',changed:()=>void show().catch(problem),report:problem,options,list})
  await hub.start()
  for(const adapter of wanted){
    const token=JSON.stringify(config[adapter.id]),old=store.links[adapter.id]
    // The same token is not checked again, so a restart without internet still comes back by itself.
    if(!old||old.source!==token){await hub.control('connect',adapter.id,config[adapter.id]);store.links[adapter.id].source=token}
    await hub.control('cs',adapter.id,{on:old?.cs?.on===true&&Object.values(store.links).some(l=>l.owner),name:config.usaha?.nama||'',info:config.usaha?.informasi||''})
  }
  const view=await hub.view(),own=view.links.filter(l=>l.connected&&!l.customersOnly)
  if(!own.length)log('Isi juga telegram atau discord, supaya pertanyaan yang butuh orang sampai ke HP-mu.')
  else if(!own.some(l=>l.owner))for(const link of own){
    const code=link.code?.text||(await hub.control('code',link.id)).links.find(l=>l.id===link.id).code.text
    log('Pasangkan HP-mu: kirim '+code+' sebagai pesan pribadi ke '+link.bot.name+' ('+link.name+') dalam 10 menit. Setelah itu kirim /cs on. Kalau kodenya kedaluwarsa, jalankan ulang program ini.')
  }
  const wa=view.links.find(l=>l.hook)
  if(wa)log('WhatsApp: teruskan https://domainmu'+wa.hook.path+' ke http://127.0.0.1:'+(options.whatsapp?.port||wa.hook.port)+'. Verify token: '+wa.hook.verify)
  return {hub,async stop(){hub.stop();await last}}
}
const example=({name='',info=''}={})=>JSON.stringify({model:{url:'https://api.groq.com/openai/v1',key:'',name:'openai/gpt-oss-20b'},usaha:{nama:name,informasi:info},telegram:'',discord:'',whatsapp:{token:'',phoneId:'',secret:''}},null,2)+'\n'
// Puts everything a server needs in a new folder. Tokens are left empty on purpose: they stay in the encrypted store.
async function exportServer(parent,business){
  const dir=path.join(parent,'cik-hermes-cs')
  try{await fs.mkdir(dir)}catch(error){throw error.code==='EEXIST'?Error('Folder cik-hermes-cs sudah ada di sana. Pilih tempat lain supaya isinya tidak tertimpa.'):error}
  for(const file of FILES)await fs.writeFile(path.join(dir,file),await fs.readFile(path.join(__dirname,file)))
  await fs.writeFile(path.join(dir,'BACA-DULU.md'),await fs.readFile(path.join(__dirname,'cs-server','BACA-DULU.md')))
  await fs.writeFile(path.join(dir,'pengaturan.json'),example(business),{mode:0o600})
  return dir
}
module.exports={serve,modelAsk,exportServer,FILES}
if(require.main===module)serve({dir:path.resolve(process.argv[2]||__dirname)}).then(({stop})=>{
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>void stop().finally(()=>process.exit(0)))
},error=>{console.error(error.message);process.exit(1)})
