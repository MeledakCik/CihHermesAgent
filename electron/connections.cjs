// Connections to chat apps: the owner's phone gets notifications and can give orders, and customers can be answered.
// A new app needs one file with the same shape as connect-telegram.cjs: id, name, clean, check and open.
// Tokens stay in the encrypted store on this laptop. view() never contains one.
const {createHash,randomInt,timingSafeEqual,randomUUID}=require('node:crypto')
const {createDesk,compose,LIMITS}=require('./customer-service.cjs')
const {redactCredentialText}=require('./redact.cjs')
const adapters=[require('./connect-telegram.cjs'),require('./connect-discord.cjs'),require('./connect-whatsapp.cjs')]
const LETTERS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const KINDS=['tasks','jobs','reminders']
const CODE_LIFE=10*60000,STALE=5*60000,TRIES=5
const same=(a,b)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
// Buttons carry at most 64 letters, so a customer is named by a short fingerprint there.
const handleOf=(id,customer)=>createHash('sha256').update(id+':'+customer).digest('hex').slice(0,16)
const plain=text=>redactCredentialText(String(text||'')).replace(/\*\*/g,'').replace(/\n{3,}/g,'\n\n').trim()
const HELP=['Perintah dari HP:','/status – lihat yang sedang dikerjakan','/stop – hentikan tugas yang kamu mulai dari HP','/cs on atau /cs off – balasan otomatis untuk pelanggan','/baru – mulai obrolan baru',
  '','Selain itu, tulis saja tugasnya seperti di laptop. Balas pesan pelanggan yang diteruskan untuk menjawabnya langsung.'].join('\n')

function createConnections({read,write,chat,ask,status,saveChat=async()=>{},keepAwake=()=>{},changed=()=>{},report=()=>{},now=Date.now,list=adapters,options={}}){
  const byId=Object.fromEntries(list.map(a=>[a.id,a]))
  const live=new Map() // id -> {line,state,note,code,run,asks,relay,history}
  let store,loading,closed=false
  const load=()=>loading??=read().then(value=>{store=value&&typeof value==='object'?value:{};store.links??={};return store},error=>{loading=null;throw error})
  const save=()=>write(store)
  const adapterOf=id=>{if(!Object.hasOwn(byId,id))throw Error('Sambungan tidak dikenal.');return byId[id]}
  const linkOf=id=>{const link=store.links[id];if(!link)throw Error(adapterOf(id).name+' belum tersambung.');return link}
  const liveOf=id=>{if(!live.has(id))live.set(id,{state:'off',note:'',asks:new Map(),history:[]});return live.get(id)}
  const say=(id,text,more)=>{
    const link=store.links[id],line=live.get(id)?.line
    return link?.owner&&line?line.send(link.owner.chat,plain(text),more):Promise.resolve('')
  }

  // ---- customers ----
  const desk=createDesk({ask,now,report})
  const context=id=>{
    const link=linkOf(id)
    link.desk??={people:{},day:'',count:0}
    return {config:link.cs,desk:link.desk,save,active:()=>!closed&&store.links[id]===link&&link.enabled&&link.cs?.on===true&&!!live.get(id)?.line,
      send:(to,text)=>live.get(id).line.send(to,text),
      tell:(customer,p,text,why)=>forward(id,customer,p,text,why)}
  }
  // WhatsApp customers are passed on to the owner's Telegram or Discord. The same app goes first when it can.
  const ownerLine=id=>[id,...Object.keys(store.links)].find(key=>store.links[key]?.owner&&store.links[key].enabled&&live.get(key)?.line)
  async function forward(id,customer,p,text,why){
    const to=ownerLine(id),handle=handleOf(id,customer)
    if(to){
      const message=await say(to,'Pelanggan '+p.name+' ('+byId[id].name+'):\n'+text+(why?'\n\n'+why:'')+'\n\nBalas pesan ini untuk menjawabnya. Bot diam untuk pelanggan ini sampai kamu mengembalikannya.',
        {buttons:[{text:'Kembalikan ke bot',data:'cs:'+handle}]}).catch(error=>{report(error);return ''})
      // Kept on disk: after a restart a reply must still reach the customer and never be read as an order.
      if(message){
        const link=store.links[to]
        link.relay=Object.fromEntries([...Object.entries(link.relay||{}),['m'+message,handle]].slice(-300))
        await save()
      }
    }
    changed()
  }
  function customerOf(handle){
    for(const [id,link] of Object.entries(store.links))for(const [customer,p] of Object.entries(link.desk?.people||{}))
      if(handleOf(id,customer)===handle)return {id,customer,p}
    return null
  }
  async function release(id,customer){
    const p=linkOf(id).desk?.people[customer]
    if(!p)return false
    p.human=0;await save();changed();return true
  }

  // ---- the owner's phone ----
  function newCode(id){
    const slot=liveOf(id)
    slot.code={text:Array.from({length:8},()=>LETTERS[randomInt(LETTERS.length)]).join(''),until:now()+CODE_LIFE,tries:0}
  }
  async function pair(id,m){
    const slot=liveOf(id),code=slot.code
    if(!code||code.until<now())return false
    const typed=m.text.trim().replace(/^\/start\s+/i,'').toUpperCase()
    if(!/^[A-Z2-9]{8}$/.test(typed))return false
    if(!same(typed,code.text)){if(++code.tries>=TRIES)slot.code=null;changed();return false}
    slot.code=null
    const link=linkOf(id)
    link.owner={id:m.from,chat:m.chat,name:m.name}
    if(link.desk)delete link.desk.people[m.from]
    await save();changed()
    await say(id,'Tersambung. Pemberitahuan dari Cik Hermes sekarang masuk ke sini.\n\n'+HELP)
    return true
  }
  // One task at a time per phone. Approval cards become two buttons, and only the paired account can press them.
  async function work(id,text){
    const slot=liveOf(id)
    if(slot.run)return say(id,'Tugas sebelumnya masih jalan. Tunggu selesai atau kirim /stop.')
    await say(id,'Dikerjakan…')
    if(slot.run||!live.get(id)?.line)return
    const run=slot.run=chat({prompt:text,conversationHistory:slot.history.slice(-12)},{onAsk:data=>approve(id,data)})
    try{
      const result=await run.done
      if(slot.run!==run)return
      const answer=result.text||result.error||'Selesai tanpa jawaban.'
      await say(id,(result.error&&result.text?result.text+'\n\n'+result.error:answer))
      if(result.text&&!result.error){
        slot.history=[...slot.history,{role:'user',text},{role:'assistant',text:result.text}].slice(-12)
        await saveChat({id:slot.chat??=randomUUID(),app:byId[id].name,history:slot.history})
      }
    }catch(error){report(error);await say(id,'Tugas ini gagal dijalankan.').catch(()=>{})}
    finally{if(slot.run===run)slot.run=null;run.close();dropAsks(slot)}
  }
  function dropAsks(slot){for(const item of slot.asks.values())item.resolve(false);slot.asks.clear()}
  async function approve(id,data){
    const slot=liveOf(id),body=[data.title,data.info,data.detail].filter(v=>typeof v==='string'&&v).join('\n\n')
    // Nobody can agree to a step they cannot read in full.
    if(!data.title||body.length>3000||plain(body)!==body.replace(/\*\*/g,'').replace(/\n{3,}/g,'\n\n').trim()){
      await say(id,'Langkah berikutnya perlu dilihat lengkap di laptop, jadi tidak dijalankan dari sini:\n\n'+String(data.title||'Izin').slice(0,200))
      return false
    }
    const key=randomUUID().slice(0,18)
    const answer=new Promise(resolve=>slot.asks.set(key,{resolve}))
    const timer=setTimeout(()=>{
      slot.asks.get(key)?.resolve(false)
      if(slot.asks.delete(key))void say(id,'Tidak dijawab dalam 80 detik, jadi langkah itu dibatalkan.').catch(()=>{})
    },80000)
    try{await say(id,'Butuh izinmu (80 detik):\n\n'+body,{buttons:[{text:String(data.button||'Izinkan sekali').slice(0,40),data:'ya:'+key},{text:'Tolak',data:'no:'+key}]})}
    catch(error){clearTimeout(timer);slot.asks.delete(key);throw error}
    return answer.finally(()=>clearTimeout(timer))
  }
  const desks=()=>Object.entries(store.links).filter(([key,l])=>byId[key]&&l.cs?.info)
  async function order(id,m){
    const slot=liveOf(id),link=linkOf(id),text=m.text.trim()
    const handle=m.replyTo&&link.relay?.['m'+m.replyTo]
    if(handle){
      const found=customerOf(handle),line=found&&live.get(found.id)?.line
      if(!line||!text)return say(id,'Balasan belum terkirim. '+(!text?'Tulis balasannya sebagai teks.':'Pelanggan atau sambungannya sudah tidak ada.'))
      const {p}=found
      p.human=now()
      try{await line.send(p.chat,text)}catch(error){return say(id,'Balasan belum terkirim. '+error.message)}
      p.turns=[...p.turns,{dari:'admin',teks:text.slice(0,500)}].slice(-8)
      await save()
      return say(id,'Terkirim ke '+p.name+'.')
    }
    if(!text)return say(id,'Aku baru bisa membaca pesan teks dari sini.')
    const command=/^\/(\w+)(?:\s+(.*))?$/s.exec(text)
    if(command){
      const [,name,rest='']=command
      if(['start','bantuan','help'].includes(name))return say(id,HELP)
      if(name==='status')return say(id,await status()+(desks().map(([key,l])=>'\n\nBalasan pelanggan '+byId[key].name+(l.cs.on?' menyala, ':' mati, ')+(l.desk?.day===new Date(now()).toDateString()?l.desk.count:0)+' balasan hari ini.').join('')))
      if(name==='stop'){
        if(!slot.run)return say(id,'Tidak ada tugas dari HP yang sedang jalan.')
        const run=slot.run;slot.run=null;dropAsks(slot);run.cancel();run.close()
        return say(id,'Dihentikan.')
      }
      if(name==='baru'){slot.history=[];slot.chat=null;return say(id,'Obrolan baru dimulai.')}
      if(name==='cs'&&/^(?:on|off)$/i.test(rest.trim())){
        const on=/on/i.test(rest)
        if(on&&!desks().length)return say(id,'Isi dulu informasi usaha di laptop: Pengaturan → Sambungan.')
        for(const [,l] of desks())l.cs.on=on
        await save();changed()
        return say(id,on?'Balasan otomatis untuk pelanggan menyala.':'Balasan otomatis untuk pelanggan mati.')
      }
      return say(id,'Perintah itu belum ada.\n\n'+HELP)
    }
    if(!chat)return say(id,'Versi server hanya mengurus pelanggan. Tugas lain dikerjakan Cik Hermes di laptop.\n\n'+HELP)
    if(!link.commands)return say(id,'Perintah dari HP masih mati. Nyalakan di laptop: Pengaturan → Sambungan → '+byId[id].name+'.')
    if(now()-m.at>STALE)return say(id,'Pesan ini dikirim saat laptop tidak tersambung, jadi tidak dijalankan. Kirim lagi kalau masih perlu.')
    return work(id,text.slice(0,8000))
  }
  async function press(id,p){
    const link=store.links[id],slot=liveOf(id)
    if(!link?.owner||p.from!==link.owner.id)return
    const [,kind,key]=/^(ya|no|cs):(.{1,60})$/.exec(p.data)||[]
    if(kind==='cs'){const found=customerOf(key);if(found&&await release(found.id,found.customer))await say(id,'Pelanggan ini dijawab bot lagi.');return}
    const item=slot.asks.get(key)
    if(!item)return kind&&say(id,'Permintaan izin ini sudah tidak berlaku.')
    slot.asks.delete(key);item.resolve(kind==='ya')
    await say(id,kind==='ya'?'Diizinkan.':'Ditolak.')
  }
  async function incoming(id,m){
    const link=store.links[id]
    if(!link||closed)return
    if(!byId[id].customersOnly){
      if(link.owner&&m.from===link.owner.id)return order(id,m)
      if(await pair(id,m))return
    }
    // Everybody else is a customer: they are answered or ignored, and never reach order().
    if(link.cs?.on)await desk.take(m,context(id))
  }

  // ---- lines ----
  function openLine(id){
    const link=store.links[id],slot=liveOf(id)
    closeLine(id)
    if(closed||!link?.enabled)return
    slot.state='wait';slot.note=''
    const mine=slot.turn={}
    const current=()=>slot.turn===mine
    slot.line=byId[id].open({...options[id],token:link.token,cursor:link.cursor||0,
      saveCursor:async value=>{if(current()){link.cursor=value;await save()}},
      onState:(state,note='')=>{if(current()&&(slot.state!==state||slot.note!==note)){slot.state=state;slot.note=note;changed()}},
      onMessage:m=>{if(current())void incoming(id,m).catch(report)},
      onPress:p=>{if(current())void press(id,p).catch(report)}})
  }
  function closeLine(id){
    const slot=liveOf(id)
    slot.turn=null;slot.line?.close();slot.line=null;slot.state='off';slot.note=''
    slot.run?.cancel();slot.run=null;dropAsks(slot)
  }

  // ---- settings page ----
  async function view(){
    await load()
    return {awake:store.awake===true,limits:LIMITS,links:list.map(({id,name,customersOnly=false,hook})=>{
      const link=store.links[id],slot=liveOf(id),code=slot.code&&slot.code.until>now()?slot.code:null
      return {id,name,customersOnly,hook:link&&hook?hook(link.token):null,connected:!!link,enabled:!!link?.enabled,state:slot.state,note:slot.note,bot:link?.bot||null,owner:link?.owner?.name||'',
        code:code?{text:code.text,until:code.until}:null,commands:link?.commands===true,notify:Object.fromEntries(KINDS.map(k=>[k,link?.notify?.[k]!==false])),
        cs:{on:link?.cs?.on===true,name:link?.cs?.name||'',info:link?.cs?.info||''},
        waiting:Object.entries(link?.desk?.people||{}).filter(([,p])=>p.human&&now()-p.human<86400000).map(([key,p])=>({id:key,name:p.name}))}
    })}
  }
  const known=(value,keys)=>Object.fromEntries(keys.filter(k=>typeof value?.[k]==='boolean').map(k=>[k,value[k]]))
  const anyOwner=()=>Object.values(store.links).some(l=>l.owner)
  const actions={
    async connect(id,value){
      const adapter=adapterOf(id),old=store.links[id],token=adapter.clean(value,old?.token)
      const bot=await adapter.check(token,options[id])
      closeLine(id)
      // Another bot is another audience: the paired phone and its customers do not move along.
      const keep=old?.bot?.name===bot.name?old:{cs:{...old?.cs,on:false}}
      store.links[id]={...keep,token,bot,enabled:true}
      await save();openLine(id)
      if(!adapter.customersOnly&&!store.links[id].owner)newCode(id)
    },
    async disconnect(id){linkOf(id);closeLine(id);live.delete(id);delete store.links[id]
      if(!anyOwner())for(const l of Object.values(store.links))if(l.cs)l.cs.on=false
      await save()},
    async enable(id,value){linkOf(id).enabled=value===true;await save();openLine(id)},
    async code(id){linkOf(id);newCode(id)},
    async unpair(id){const link=linkOf(id);delete link.owner;link.commands=false
      // Without a phone nobody would see the questions that need a person.
      if(!anyOwner())for(const l of Object.values(store.links))if(l.cs)l.cs.on=false
      await save();openLine(id);newCode(id)},
    async set(id,value){const link=linkOf(id);link.notify={...link.notify,...known(value?.notify,KINDS)};Object.assign(link,known(value,['commands']));await save()},
    async cs(id,value){
      const link=linkOf(id)
      const info=String(value?.info??link.cs?.info??'').trim(),name=String(value?.name??link.cs?.name??'').trim().slice(0,60),on=value?.on===true
      if(info.length>LIMITS.info)throw Error('Informasi usaha terlalu panjang. Paling banyak '+LIMITS.info.toLocaleString('id-ID')+' huruf.')
      if(on&&info.length<20)throw Error('Tulis dulu informasi usahamu, misalnya produk, harga, jam buka, dan cara pesan.')
      if(on&&!anyOwner())throw Error('Pasangkan HP-mu lewat Telegram atau Discord dulu, supaya pesan yang butuh orang bisa diteruskan kepadamu.')
      link.cs={on,name,info};await save()
    },
    async release(id,value){await release(id,String(value))},
    async hello(id){
      if(!linkOf(id).owner)throw Error('Pasangkan HP-mu dulu.')
      if(!live.get(id)?.line)throw Error('Sambungan ini sedang mati.')
      await say(id,'Tes pemberitahuan dari Cik Hermes. Kalau ini muncul di HP, berarti sudah beres.')
    },
    async awake(_id,value){store.awake=value===true;await save();keepAwake(store.awake)},
  }
  async function control(op,id,value){
    await load()
    if(op==='try'){
      const cs=linkOf(id).cs||{},text=String(value||'').trim().slice(0,LIMITS.text)
      if(!text)throw Error('Tulis pertanyaannya dulu.')
      const result=await compose({name:cs.name,info:cs.info||'',text,ask})
      return result.human?'Diteruskan ke admin. '+result.why:result.text
    }
    if(op!=='view'){
      if(!Object.hasOwn(actions,op))throw Error('Perintah tidak dikenal.')
      await actions[op](id,value)
    }
    return view()
  }
  // Tells the owner's phone. kind is one of KINDS; each can be switched off per connection.
  function notify(kind,text){
    if(!store||closed)return
    for(const [id,link] of Object.entries(store.links))if(link.enabled&&link.owner&&link.notify?.[kind]!==false&&live.get(id)?.line)
      void say(id,plain(text).slice(0,3500)).catch(report)
  }
  const openAll=()=>{for(const id of Object.keys(store.links))if(byId[id])openLine(id)}
  return {control,notify,view,
    start:()=>load().then(()=>{if(closed)return;keepAwake(store.awake===true);openAll()}).catch(report),
    // After sleep the old connections are dead, so they are made again unless a phone task is still running.
    wake(){if(store&&!closed)for(const id of Object.keys(store.links))if(byId[id]&&!liveOf(id).run)openLine(id)},
    stop(){closed=true;for(const id of live.keys())closeLine(id)}}
}
module.exports={createConnections,adapters}
