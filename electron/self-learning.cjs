// Cik Hermes learns by itself: while the laptop is idle it reads back its own chats, finds sentences it did not
// understand and what the person meant, tests that, and uses it from then on. Lessons are encrypted on this laptop and,
// for a signed-in person, saved in their own account (lesson-sync.cjs). Only words the person typed can become a lesson, never an answer, a page, a file or a message from others.
// A lesson only says “this sentence means that sentence”. The other sentence then goes through every usual check and
// card, and it may only lead to harmless actions, so nothing learned can widen a permission.
const {randomUUID,createHash}=require('node:crypto')
const {setImmediate:yieldTurn}=require('node:timers/promises')
const {casual}=require('./casual.cjs')
const {requestText}=require('./privacy.cjs')
const {hasKey}=require('./redact.cjs')
const {mood}=require('./conversation.cjs')
const {requiresApproval,auditText,auditContent,unscopedAttack}=require('./security.cjs')
const {escape}=require('./guard.cjs')
const {sessionIntent}=require('./session-intent.cjs')
const {words}=require('./app-questions.cjs')
const {route}=require('./route-check.cjs')
const {catalog}=require('./toolkit.cjs')
const {safeRead}=require('./work-intent.cjs')
const {idOf,mine,outgoing,confirm,merge}=require('./lesson-sync.cjs')

const LIMIT=200,DAY=86400000
// Only tools that look something up. “Todo selesai” is not here, although it needs no card.
const readOnly=new Set(['file.find','file.list','file.read','text.search','todo.list','code.outline','code.map','code.secrets','git.changes','git.show','port.list','note.find','proses.daftar','skill.daftar','skill.lihat','chat.cari','kode.fungsi','rilis.cek','gambar.baca'])
const easyActions=new Set(['volume','brightness','media','open','song','desktop'])
// Sentences that no built-in part claims. Only these can get a lesson, so a lesson never replaces a working rule.
const unclaimed=new Set(['tool','obrolan','web','runtime Hermes'])
const filler=/^(?:tolong|coba|dong|donk|ya|yah|deh|nih|sih|plis|please|kak|bro|bang|cik|hermes)$/
const keyOf=text=>casual(String(text||'').trim()).toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu,' ').split(' ').filter(word=>word&&!filler.test(word)).join(' ')
const hash=text=>createHash('sha256').update(text).digest('hex').slice(0,24)
// Personal subjects never become a lesson, also when they stand in a command.
const personal=/\b(?:sakit|penyakit|obat|hamil|diagnos\w*|agama|gaji|utang|hutang|pinjaman|pacar|mantan|cerai|selingkuh|alamat|rumahku|nomor|otp|pin)\b/i
const plain=text=>requestText(text)&&!hasKey(text)&&!personal.test(text)&&!['crisis','venting'].includes(mood(text))&&
  !sessionIntent(text,[])&&!auditText(text).fatal&&!auditContent(text).suspicious&&!escape(text)&&!unscopedAttack(text)&&!requiresApproval(text)
const tidy=text=>String(text||'').trim().replace(/\s+/g,' ').replace(/^["“'‘]|["”'’]$/g,'').replace(/[\s?!.,]+$/,'')

// Where the meaning leads, in words for the person, or '' when a lesson may not lead there.
function target(text,options){
  const r=route(text,options)
  if(r.clarify)return ''
  if(r.got==='aksi cepat')return easyActions.has(r.op)?'aksi cepat':''
  if(r.got==='dasar')return 'jawaban bawaan'
  if(r.got==='rutinitas')return 'rutinitas'
  if(r.got==='tool lokal')return safeRead(r.steps)?'tool proyek':''
  return readOnly.has(r.got)?'tool '+r.got:''
}
// Every lesson passes this before it is kept, and again each time it is used.
function test(said,means,options){
  if(!plain(said)||!plain(means))return {ok:false,why:'isi pribadi atau berisiko'}
  if(!keyOf(said).includes(' ')||keyOf(said)===keyOf(means))return {ok:false,why:'terlalu pendek atau sama'}
  if(/\b(?:jangan|batal|ga usah|gak usah|nggak usah|tidak usah)\b/i.test(said+' '+means))return {ok:false,why:'berisi larangan'}
  if(!unclaimed.has(route(said,options).got))return {ok:false,why:'sudah dipahami'}
  const to=target(means,options)
  return to?{ok:true,to}:{ok:false,why:'tujuannya bukan aksi ringan'}
}

const wrong='(?:bukan(?: (?:itu|gitu|begitu))?|salah|eh|ngaco|ngawur)'
const complaint=new RegExp('^\\s*'+wrong+'(?:[\\s,.!]+(?:'+wrong+'|sih|dong|ah|woy|cik|yang itu))*[\\s.!?]*$|^\\s*(?:kok malah|bukan itu|maksud(?:ku|nya)|salah)\\b','i')
const meant=new RegExp('^\\s*(?:'+wrong+'[\\s,.]+)*maksud(?:ku|nya|\\s+(?:aku|saya|gue|gua|gw))(?:\\s+(?:itu|tuh|tadi|adalah))?[\\s,:]+(.{3,120})$','i')
const teaching=/^\s*(?:kalau|kalo|klo)\s+(?:aku|saya|gue|gua|gw)\s+(?:bilang|ngomong|nulis|tulis|ketik)\s+["“'‘]?(.{3,120}?)["”'’]?[\s,]+(?:itu\s+)?(?:maksudnya|artinya|berarti)\s+["“'‘]?(.{3,120}?)["”'’]?[\s.!]*$/i
// How the person wants answers. The line that reaches a model is always one of these, never the person's own words.
const styles={
  singkat:{over:'rinci',find:/\b(?:kepanjangan|singkat(?:in|kan)? (?:aja|saja)|jangan (?:terlalu )?panjang|(?:to the point|intinya) (?:aja|saja)|langsung intinya)\b/i,title:'Jawab singkat',line:'Jawab singkat dan langsung ke intinya.'},
  rinci:{over:'singkat',find:/\b(?:kurang (?:detail|rinci|lengkap)|(?:lebih|yang) (?:detail|rinci|lengkap) (?:dong|lagi|ya)|kependekan)\b/i,title:'Jawab lebih rinci',line:'Beri penjelasan yang agak rinci, dengan contoh kalau membantu.'},
  santai:{find:/\b(?:jangan (?:terlalu |kaku|formal)|bahasa(?:nya)? (?:yang )?santai|kaku banget|(?:terlalu|kelewat) formal)\b/i,title:'Pakai bahasa santai',line:'Pakai bahasa Indonesia yang santai.'},
  mudah:{find:/\b(?:(?:ga|gak|nggak|enggak|kurang) (?:ngerti|paham) (?:istilah|bahasa)\w*|bahasa(?:nya)? (?:yang )?(?:gampang|mudah|sederhana)|istilahnya (?:susah|ribet))\b/i,title:'Pakai istilah mudah',line:'Hindari istilah teknis, atau jelaskan dengan kata sehari-hari.'},
}
const stopped=/^Tugas (?:terputus|dihentikan)/i
const failed=answer=>answer?.role==='assistant'&&answer.error===true&&!stopped.test(answer.text||'')
const share=(a,b)=>{const left=words(a);return [...words(b)].some(word=>left.has(word))}

// Reads one chat: which sentence was missed, and which one after it was meant.
function read(messages){
  const pairs=[],missed=[],wishes=new Set()
  let open=null
  for(let i=0;i<messages.length;i++){
    const turn=messages[i]
    if(turn?.role!=='user'||typeof turn.text!=='string')continue
    const text=turn.text.trim(),answer=messages[i+1]?.role==='assistant'?messages[i+1]:null
    // A pasted text or an attachment is not the person's own wording.
    if(turn.hasAttachment||text.length>240||/[\r\n]/.test(text)){open=null;continue}
    if(i)for(const [name,style] of Object.entries(styles))if(text.length<=120&&style.find.test(text))wishes.add(name)
    const taught=teaching.exec(text)
    if(taught){pairs.push({said:tidy(taught[1]),means:tidy(taught[2]),why:'Kamu yang mengajarkan artinya.'});open=null;continue}
    const said=meant.exec(text)
    if(said){
      if(open)pairs.push({said:open.said,means:tidy(said[1]),why:'Kamu membetulkan dengan “maksudku”.'})
      open=null;continue
    }
    if(complaint.test(text)){if(open)open.missed=true;continue}
    if(open?.missed){
      if(answer&&!answer.error&&share(open.said,text))pairs.push({said:open.said,means:tidy(text),why:'Percobaan pertama gagal, lalu kalimat berikutnya berhasil.'})
      else missed.push(open.said)
    }
    open={said:tidy(text),missed:failed(answer)}
  }
  if(open?.missed)missed.push(open.said)
  return {pairs,missed,wishes:[...wishes]}
}

// Plain requests the laptop model may choose from. It answers with a number, so it can never write a lesson itself.
const everyday=['naikkan volume','kecilkan volume','matikan suara','putar musik','jeda musik','lagu berikutnya','terangkan layar','redupkan layar','cek kondisi laptop','jam berapa sekarang','cuaca hari ini','ringkasan pagi','proyek apa yang sedang dibuka']
function choicesFor(options){
  const rows=[...everyday,...catalog.filter(tool=>readOnly.has(tool.id)&&tool.example).map(tool=>tidy(tool.example))]
  // An example that names one file or number is not what somebody else meant.
  return [...new Set(rows)].filter(text=>!/\d|\.\w|[A-Z]/.test(text)&&plain(text)&&target(text,options)).slice(0,40)
}
function question(said,list){
  return 'Seseorang menulis perintah ke asisten laptop: "'+said+'"\nPerintah mana di daftar ini yang artinya sama? Balas hanya nomornya. Balas 0 kalau tidak ada yang benar-benar sama artinya, atau kalau itu obrolan biasa.\n\n'+
    list.map((text,i)=>(i+1)+'. '+text).join('\n')+'\n\nNomor:'
}
const pick=(answer,list)=>{const m=/^\D{0,12}(\d{1,3})\b/.exec(String(answer||'').trim());return m?list[Number(m[1])-1]||'':''}

function createSelfLearning({read:load,write,chats,apps=async()=>[],now=Date.now,changed=()=>{}}){
  let state,ready,queue=Promise.resolve(),last=null,busy=false
  const clean=store=>({enabled:store?.enabled!==false,seen:Number(store?.seen)||0,at:Number(store?.at)||0,looked:Number(store?.looked)||0,modelAt:Number(store?.modelAt)||0,
    rows:(Array.isArray(store?.rows)?store.rows:[]).filter(row=>row&&typeof row.id==='string'&&['kalimat','gaya'].includes(row.kind)&&['aktif','batal'].includes(row.state)).slice(0,LIMIT*6)
      .map(row=>({...row,owner:row.owner||'',rev:Number(row.rev)||Number(row.at)||1,sent:Number(row.sent)||0})),
    account:typeof store?.account==='string'?store.account:'',syncedAt:Number(store?.syncedAt)||0,gone:Array.isArray(store?.gone)?store.gone.slice(0,400):[],
    wishes:store?.wishes&&typeof store.wishes==='object'?store.wishes:{},waiting:Array.isArray(store?.waiting)?store.waiting.slice(0,40):[],tried:Array.isArray(store?.tried)?store.tried.slice(-400):[]})
  const open=()=>ready??=Promise.resolve(load()).then(store=>{state=clean(store)}).catch(error=>{ready=null;throw error})
  const edit=change=>{
    const result=queue.then(async()=>{
      await open()
      const before=structuredClone(state)
      try{const value=change(state);await write({version:1,...state});return value}
      catch(error){state=before;throw error}
    })
    queue=result.catch(()=>{})
    return result
  }
  const options=async()=>({apps:await Promise.resolve(apps()).catch(()=>[]),now:new Date(now())})
  const touch=(s,row)=>{
    const id=idOf(row),gone=s.gone.find(item=>item.owner===row.owner&&item.id===id)
    row.rev=Math.max(now(),(row.rev||0)+1,(gone?.at||0)+1)
    if(gone)s.gone=s.gone.filter(item=>item!==gone)
    return row
  }
  // Takes a lesson away without a trace here. The account gets a note, so its copy goes too.
  const bury=(s,row)=>{
    s.rows=s.rows.filter(other=>other!==row)
    if(row.owner)s.gone=[{id:idOf(row),owner:row.owner,at:Math.max(now(),row.rev+1)},...s.gone].slice(0,400)
  }
  const make=(s,row)=>({...row,id:row.id||randomUUID(),chat:row.chat||'',not:row.not||[],owner:s.account,state:'aktif',uses:0,sent:0})
  // A meaning that was cancelled or replaced is never learned again by itself, also when its old chat is read again.
  // Another meaning for the same sentence can be, and teaching on purpose always works.
  function keep(s,{said,means,why,to,chat='',asked=false}){
    const key=keyOf(said),old=s.rows.find(row=>mine(s,row)&&row.kind==='kalimat'&&row.key===key)
    const meaning=keyOf(means),not=(old?.not||[]).filter(item=>!asked||item!==meaning)
    if(!asked&&not.includes(meaning)||old?.state==='aktif'&&keyOf(old.means)===meaning)return null
    if(old&&keyOf(old.means)!==meaning)not.push(keyOf(old.means))
    if(!old&&s.rows.filter(row=>mine(s,row)&&row.state==='aktif').length>=LIMIT)return null
    const row=touch(s,make(s,{id:old?.id,kind:'kalimat',key,said,means,to,why,chat,not:[...new Set(not)].slice(-10),taught:asked,at:now(),rev:old?.rev}))
    s.rows=[row,...s.rows.filter(other=>other!==old)]
    s.waiting=s.waiting.filter(item=>keyOf(item.said)!==key)
    return row
  }
  const drop=(s,row,why)=>{touch(s,row);row.state='batal';row.taught=false;row.why=why;row.not=[...new Set([...(row.not||[]),keyOf(row.means)])].slice(-10)}
  // One quiet round. ask(prompt,signal) is the laptop model, or null when it may not run now.
  async function round({signal=new AbortController().signal,ask=null}={}){
    await open()
    if(!state.enabled||busy)return []
    busy=true
    const learned=[]
    try{
      const opts=await options(),list=(await chats()).filter(chat=>chat.updatedAt>state.seen&&!/^Terjadwal · /.test(chat.title||'')).sort((a,b)=>a.updatedAt-b.updatedAt)
      for(const chat of list){
        signal.throwIfAborted()
        const found=read(Array.isArray(chat.messages)?chat.messages:[])
        const good=[]
        for(const pair of found.pairs){const result=test(pair.said,pair.means,opts);if(result.ok)good.push({...pair,to:result.to,chat:chat.id})}
        const waiting=found.missed.filter(said=>plain(said)&&keyOf(said).includes(' ')&&unclaimed.has(route(said,opts).got))
        await edit(s=>{
          if(!s.enabled)return
          for(const pair of good){const row=keep(s,pair);if(row)learned.push(row)}
          for(const said of waiting)if(!s.waiting.some(item=>keyOf(item.said)===keyOf(said))&&!s.rows.some(row=>mine(s,row)&&row.key===keyOf(said))&&!s.tried.includes(hash(keyOf(said))))s.waiting=[{said,chat:chat.id},...s.waiting].slice(0,40)
          for(const name of found.wishes){
            const wish=s.wishes[name]??={chats:[],at:0}
            if(wish.chats.includes(chat.id))continue
            wish.chats=[...wish.chats,chat.id].slice(-6);wish.at=now()
            // Once can be about that one answer. The same wish in two chats is a habit.
            const old=s.rows.find(row=>mine(s,row)&&row.kind==='gaya'&&row.key===name)
            if(wish.chats.length<2||old)continue
            const style=styles[name],row=touch(s,make(s,{kind:'gaya',key:name,said:style.title,means:'',to:'cara menjawab',why:'Kamu memintanya di '+wish.chats.length+' chat berbeda.',at:now()}))
            const other=s.rows.find(item=>mine(s,item)&&item.kind==='gaya'&&item.key===style.over)
            if(other)bury(s,other)
            s.rows=[row,...s.rows];learned.push(row)
          }
          s.seen=Math.max(s.seen,chat.updatedAt);s.looked++
        })
        await yieldTurn()
      }
      if(ask&&state.waiting.length&&now()-state.modelAt>DAY/4)learned.push(...await think({signal,ask,opts}))
      await edit(s=>{s.at=now()})
      return learned
    }finally{busy=false;if(learned.length)changed()}
  }
  async function think({signal,ask,opts}){
    const learned=[],choices=choicesFor(opts)
    await edit(s=>{s.modelAt=now()})
    for(const item of state.waiting.slice(0,6)){
      signal.throwIfAborted()
      // Asked twice with the list turned around. A guess rarely lands on the same request both times.
      const back=[...choices].reverse()
      const first=pick(await ask(question(item.said,choices),signal),choices)
      const second=first&&pick(await ask(question(item.said,back),signal),back)
      signal.throwIfAborted()
      const result=first&&first===second?test(item.said,first,opts):{ok:false}
      const row=await edit(s=>{
        s.waiting=s.waiting.filter(other=>other.said!==item.said)
        s.tried=[...s.tried,hash(keyOf(item.said))].slice(-400)
        return s.enabled&&result.ok?keep(s,{said:item.said,means:first,to:result.to,chat:item.chat,why:'Dulu gagal kupahami. Otak lokal menebak artinya dua kali dan hasilnya sama.'}):null
      })
      if(row)learned.push(row)
    }
    return learned
  }
  // Who is signed in. Without a sign-in, for example offline, the last account stays. Another person on this laptop
  // starts with none of these lessons, and chats from before that moment teach that person nothing.
  const account=owner=>owner&&owner!==state.account?edit(s=>{
    if(s.account)Object.assign(s,{seen:Math.max(s.seen,now()),waiting:[],wishes:{},tried:[],syncedAt:0})
    s.account=owner
    for(const row of s.rows)row.owner||=owner
  }):null
  let syncing=null
  // post(rows) saves changed lessons and answers with every lesson of the account. all=false only sends withdrawals.
  async function exchange({owner,all,post}){
    await open()
    if(!owner)return false
    await account(owner)
    const every=all&&state.enabled
    const allowed=row=>row.kind==='gaya'?Object.hasOwn(styles,row.key):plain(row.said)&&plain(row.means)
    let fresh=false
    for(let turn=0;turn<20;turn++){
      const sent=outgoing(state,{all:every,allowed})
      if(!sent.length&&(turn||!every))break
      const back=await post(sent)
      if(!Array.isArray(back))throw Error('offline')
      if(state.account!==owner)return false
      const opts=await options()
      fresh=await edit(s=>{
        if(s.account!==owner)return false
        confirm(s,sent)
        if(!every||!s.enabled)return false
        s.syncedAt=now()
        return back.slice(0,1000).map(item=>merge(s,item,{keyOf,styles,bury,limit:LIMIT,check:(said,means)=>test(said,means,opts),make:row=>make(s,row),drop:(row,why)=>drop(s,row,why)})).some(Boolean)
      })||sent.length>0||fresh
      if(sent.length<60)break
    }
    if(fresh)changed(true)
    return true
  }
  const active=()=>state.rows.filter(row=>mine(state,row)&&row.state==='aktif')
  return {round,
    async due(){await open();return state.enabled},
    waiting:async()=>{await open();return state.enabled&&now()-state.modelAt>DAY/4?state.waiting.length:0},
    // The learned meaning of a typed sentence, or null. Tested again here, because rules and apps can change.
    async apply(text){
      await open().catch(()=>{})
      if(!state?.enabled||typeof text!=='string'||text.length>120)return null
      const key=keyOf(text),row=key&&active().find(item=>item.kind==='kalimat'&&item.key===key)
      if(!row||!test(text.trim().replace(/[\s?!.]+$/,''),row.means,await options()).ok)return null
      last={id:row.id,at:now()}
      await edit(s=>{const mine=s.rows.find(item=>item.id===row.id);if(mine)mine.uses++}).catch(()=>{})
      return {text:row.means,said:row.said}
    },
    // “Bukan itu” right after a lesson was used means that the lesson is wrong. It is dropped at once.
    async react(text){
      const used=last;last=null
      if(!used||now()-used.at>300000||typeof text!=='string'||!complaint.test(text)&&!meant.test(text))return null
      return edit(s=>{const row=s.rows.find(item=>item.id===used.id&&mine(s,item)&&item.state==='aktif');if(!row)return null;drop(s,row,'Ditarik sendiri karena kamu bilang salah.');return row.said}).then(said=>{if(said)changed();return said})
    },
    // “Kalau aku bilang X maksudnya Y” is learned right away. null means that this is not such a sentence.
    async teach(text){
      const m=typeof text==='string'&&text.length<=280&&teaching.exec(text)
      if(!m)return null
      await open()
      if(!state.enabled)return {ok:false,text:'Belajar sendiri sedang dimatikan. Nyalakan di halaman Otak Cik Hermes, lalu ulangi.'}
      const said=tidy(m[1]),means=tidy(m[2]),result=test(said,means,await options())
      if(!result.ok)return {ok:false,text:result.why==='sudah dipahami'?'Kalimat “'+said+'” sudah punya arti sendiri di Cik Hermes, jadi tidak kuubah.':'Yang ini belum bisa kupelajari ('+result.why+'). Aku hanya belajar arti kalimat untuk aksi ringan, misalnya “kalau aku bilang berisik banget maksudnya kecilkan volume”.'}
      await edit(s=>keep(s,{said,means,to:result.to,why:'Kamu yang mengajarkan artinya.',asked:true}));changed()
      return {ok:true,text:'Oke, mulai sekarang “'+said+'” kubaca sebagai “'+means+'”. Kalau salah, bilang “bukan itu” atau batalkan di halaman Otak Cik Hermes.'}
    },
    async style(){await open().catch(()=>{});return state?.enabled?active().filter(row=>row.kind==='gaya'&&Object.hasOwn(styles,row.key)).map(row=>styles[row.key].line).join(' '):''},
    async describe(){
      await open()
      const rows=active()
      if(!state.enabled)return 'Belajar sendiri sedang dimatikan. Kamu bisa menyalakannya di halaman Otak Cik Hermes.'
      if(!rows.length)return 'Belum ada pelajaran baru. Aku membaca ulang chat kita saat laptop nganggur, lalu belajar dari kalimat yang tadinya belum kupahami.'
      return '**Yang sudah kupelajari sendiri**\n\n'+rows.slice(0,15).map(row=>'- '+(row.kind==='gaya'?row.said:'“'+row.said+'” artinya “'+row.means+'”')).join('\n')+(rows.length>15?'\n\nDan '+(rows.length-15)+' lagi di halaman Otak Cik Hermes.':'\n\nSemuanya bisa dibatalkan di halaman Otak Cik Hermes.')
    },
    async remove(id){await edit(s=>{const row=s.rows.find(item=>item.id===id&&mine(s,item));if(row)drop(s,row,'Kamu yang membatalkan.')});changed()},
    async restore(id){await edit(s=>{const row=s.rows.find(item=>item.id===id&&mine(s,item));if(row){touch(s,row);row.state='aktif';row.taught=true;row.why='Kamu yang mengaktifkan lagi.'}});changed()},
    enable:value=>edit(s=>{s.enabled=value===true}),
    // A deleted chat takes along what was learned from it.
    forgetChat:id=>edit(s=>{for(const row of s.rows.filter(row=>row.chat&&row.chat===id))bury(s,row);s.waiting=s.waiting.filter(item=>item.chat!==id);for(const wish of Object.values(s.wishes))wish.chats=wish.chats.filter(chat=>chat!==id)}),
    sync:options=>syncing??=exchange(options).finally(()=>{syncing=null}),
    account:async owner=>{await open();await account(owner)},
    // Something waits for the account, or the last look there is half an hour old.
    async unsynced(all){await open();return outgoing(state,{all:all&&state.enabled,allowed:()=>true}).length>0||all&&state.enabled&&now()-state.syncedAt>1800000},
    // The account copy was deleted. If saving is switched on again, everything still here goes there again.
    wiped:owner=>edit(s=>{for(const row of s.rows)if(row.owner===owner)row.sent=0;s.gone=s.gone.filter(item=>item.owner!==owner);if(s.account===owner)s.syncedAt=0}),
    async view(){
      await open()
      return {enabled:state.enabled,at:state.at,looked:state.looked,waiting:state.waiting.length,syncedAt:state.syncedAt,unsent:outgoing(state,{all:true,allowed:()=>true}).length,
        rows:state.rows.filter(row=>mine(state,row)).map(({id,kind,said,means,to,why,state,at,uses})=>({id,kind,said,means,to,why,active:state==='aktif',at,uses}))}
    }}
}
const lessonsIntent=text=>/^\s*(?:apa (?:aja |saja )?(?:yang )?(?:(?:udah|sudah|baru) )?(?:kamu |lu |elo )?(?:udah |sudah |baru )?(?:pelajari|dipelajari)(?: sendiri)?(?: (?:hari ini|belakangan ini|dari aku))?|(?:kamu |lu )?(?:udah |sudah |baru )?belajar apa (?:aja|saja|hari ini)|(?:lihat|tampilkan) pelajaran(?:mu| baru))[\s?.!]*$/i.test(casual(String(text||'')))
module.exports={createSelfLearning,read,test,target,keyOf,lessonsIntent,choicesFor,styles}
