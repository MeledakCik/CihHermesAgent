// Scheduled tasks (“tugas terjadwal”): a prompt Cik Hermes runs by itself on a schedule, with the answer shown as a
// notification and kept in the task's history. The design follows the cron of NousResearch Hermes Agent
// (MIT License, © 2025 Nous Research): the next run is booked before a run starts so a crash never runs a slot
// twice, missed runs are caught up once, a run with nothing new stays silent, the last answer is given back for
// continuity, a stuck run is stopped, and a run never creates new schedules. Written for Cik Hermes; the list stays
// encrypted on this laptop and never reaches the server.
const {randomUUID}=require('node:crypto')
const {scheduleInput,parseSchedule,scheduleIntent,nextRun,period,describe,validSchedule,whenText,lengthText}=require('./schedule-parse.cjs')

const LIMIT=50,RUNS=20,OUTPUT=8000,PROMPT=2000
const IDLE=10*60000,LONGEST=30*60000
const SILENT=/^\s*\[(?:DIAM|SILENT)\]\s*$/i
const plain=(text,max=80)=>String(text||'').replace(/[*_`[\]<>|\r\n]/g,' ').replace(/\s+/g,' ').trim().slice(0,max)
// A run has nobody to answer the “switch model?” card, so a used-up quota needs automatic switching turned on.
const failure=error=>{const text=plain(error||'Tidak ada jawaban.',400);return /jatah|kuota|quota|model kedua|pindah ke/i.test(text)?text+' Untuk tugas terjadwal, nyalakan Pengaturan → Akun & model → Pindah model otomatis supaya pindah sendiri ke model lain.':text}
const nameFor=prompt=>{let p=plain(prompt,48);if(p.length<plain(prompt,49).length)p=p.replace(/\s+\S*$/,'')+'…';return p&&p[0].toUpperCase()+p.slice(1)}

const validJob=j=>j&&typeof j.id==='string'&&typeof j.prompt==='string'&&j.prompt.length<=PROMPT&&typeof j.name==='string'&&validSchedule(j.schedule)
const validRun=r=>r&&Number.isFinite(r.at)&&typeof r.status==='string'

// The note in front of every run. It tells the model nobody is watching and how to stay silent.
function framing(job,{now,last,from}){
  const parts=['[Tugas terjadwal Cik Hermes · '+plain(job.name,80)+' · dijalankan '+whenText(now,now)+']',
    'Kamu sedang menjalankan tugas terjadwal yang sudah ada, tanpa ada orang yang menunggu di layar. Kerjakan sekarang dan tulis hasil akhirnya saja; jawabanmu otomatis muncul sebagai notifikasi.',
    'Jangan bertanya balik. Kalau ada yang kurang jelas, pakai pilihan yang paling wajar dan sebutkan.',
    'Jangan membuat, mengubah, atau menghapus tugas terjadwal maupun pengingat. Kata seperti “tiap senin” di bawah adalah konteks tugas ini, bukan permintaan jadwal baru.',
    'Kalau benar-benar tidak ada hal baru untuk dilaporkan, jawab persis [DIAM] dan tidak ada yang lain.']
  if(from)parts.push('Hasil terakhir dari tugas “'+plain(from.name,60)+'” (pakai sebagai bahan):\n"""\n'+from.text.slice(-4000)+'\n"""')
  if(last)parts.push('Laporan terakhir dari tugas ini, '+whenText(last.at,now)+' (jangan diulang, lanjutkan dari situ):\n"""\n'+last.text.slice(-3000)+'\n"""')
  parts.push('Tugas:\n'+job.prompt)
  return parts.join('\n\n')
}

// run(job,{prompt,signal,onActivity}) → {text,provider,error}. notify(job,run) shows one answer.
function createScheduledJobs({read,write,run,notify=()=>{},changed=()=>{},now=Date.now,report=()=>{},startsWithWindows=()=>true,idle=IDLE,longest=LONGEST}){
  let store,ready,timer,stopped=false,queue=Promise.resolve(),waiting=[],current=null
  const load=()=>ready??=read().then(value=>{
    const jobs=(Array.isArray(value?.jobs)?value.jobs:[]).filter(validJob).slice(0,LIMIT)
    const runs={}
    for(const job of jobs)runs[job.id]=(Array.isArray(value?.runs?.[job.id])?value.runs[job.id]:[]).filter(validRun).slice(0,RUNS)
    // A run that was going when the app closed is written down, never run again by itself.
    for(const job of jobs)if(job.pending){runs[job.id]=[{at:job.pending.started,status:'interrupted',text:'Terputus karena Cik Hermes ditutup.'},...runs[job.id]].slice(0,RUNS);delete job.pending}
    store={jobs,runs}
  }).catch(error=>{ready=null;throw error})
  let saving=Promise.resolve()
  const save=()=>{const value={version:1,jobs:store.jobs,runs:store.runs};saving=saving.then(()=>write(value));return saving}
  // One change at a time. A change that cannot be saved is undone.
  const edit=change=>{
    const result=queue.then(async()=>{
      await load()
      const before=JSON.stringify(store)
      const value=change()
      try{await save()}catch(error){store=JSON.parse(before);throw error}
      arm();changed()
      return value
    })
    queue=result.catch(()=>{})
    return result
  }
  const sorted=()=>store.jobs.slice().sort((a,b)=>(a.enabled===b.enabled?0:a.enabled?-1:1)||(a.next||Infinity)-(b.next||Infinity)||a.made-b.made)
  const busy=()=>!!current

  function arm(){
    clearTimeout(timer)
    if(stopped||!store)return
    const due=store.jobs.filter(j=>j.enabled&&Number.isFinite(j.next)).map(j=>j.next)
    if(!due.length)return
    // Timers stand still while the laptop sleeps, so the clock is looked at again at least every 20 seconds.
    timer=setTimeout(()=>void tick(),Math.max(0,Math.min(20000,Math.min(...due)-now())))
    timer.unref?.()
  }
  // How far behind a run may start before it counts as missed. Half the period, 2 minutes to 2 hours.
  const grace=job=>job.schedule.kind==='once'?12*3600000:Math.min(2*3600000,Math.max(120000,period(job.schedule,now())/2))
  async function tick(){
    if(stopped)return
    try{
      const fire=await edit(()=>{
        const time=now(),out=[]
        for(const job of store.jobs){
          if(!job.enabled||!Number.isFinite(job.next)||job.next>time)continue
          if(current?.job.id===job.id||waiting.some(w=>w.job.id===job.id))continue
          const slot=job.next,late=time-slot
          let missed=0
          for(let t=slot,i=0;i<1000&&Number.isFinite(t=nextRun(job.schedule,t))&&t<=time;i++)missed++
          // The next run is booked before this one starts, so a crash cannot run the same slot twice.
          const next=nextRun(job.schedule,time)
          job.next=Number.isFinite(next)?next:null
          if(job.next===null&&job.schedule.kind==='once')job.enabled=false
          const catchUp=job.catchUp!==false
          if(late>grace(job)&&!catchUp){
            record(job,{at:time,status:'missed',text:'Terlewat'+(missed+1>1?' ×'+(missed+1):'')+' karena laptop mati atau Cik Hermes tidak menyala.'})
            continue
          }
          if(missed)record(job,{at:time,status:'missed',text:'Terlewat ×'+missed+'. Dijalankan sekali untuk semuanya.'})
          out.push({job,slot,manual:false})
        }
        return out
      })
      for(const item of fire)enqueue(item)
    }catch(error){
      report(error)
      clearTimeout(timer)
      if(!stopped){timer=setTimeout(()=>void tick(),60000);timer.unref?.()}
    }
  }
  function record(job,row){
    const list=store.runs[job.id]||[]
    store.runs[job.id]=[{...row,text:row.text?String(row.text).slice(0,OUTPUT):''},...list].slice(0,RUNS)
    job.last={at:row.at,status:row.status}
  }
  // Runs go one after another, so two tasks never fight over the model or the screen.
  function enqueue(item){
    waiting.push(item)
    changed()
    if(!current)void drain()
  }
  async function drain(){
    while(!stopped&&!current&&waiting.length){
      const item=waiting.shift()
      const job=store.jobs.find(j=>j.id===item.job.id)
      if(!job)continue
      current={job,controller:new AbortController(),started:now()}
      changed()
      try{await perform(job,item)}catch(error){report(error)}
      current=null
      changed()
    }
  }
  async function perform(job,{manual,note}){
    const started=now(),controller=current.controller
    await edit(()=>{job.pending={started}})
    const list=store.runs[job.id]||[]
    const last=job.useLast===false?null:list.find(r=>r.status==='ok'&&r.text)
    const source=job.from&&store.jobs.find(j=>j.id===job.from)
    const fromRun=source&&(store.runs[source.id]||[]).find(r=>r.status==='ok'&&r.text)
    const prompt=framing(job,{now:started,last,from:fromRun&&{name:source.name,text:fromRun.text}})+(note?'\n\nCatatan untuk kali ini saja: '+plain(note,400):'')
    // A run that shows no sign of life for a while is stopped. A long run that keeps working is left alone.
    let idleTimer,stopReason=''
    const wake=()=>{clearTimeout(idleTimer);idleTimer=setTimeout(()=>{stopReason='Dihentikan karena tidak ada kemajuan selama '+lengthText(idle)+'.';controller.abort()},idle);idleTimer.unref?.()}
    const hard=setTimeout(()=>{stopReason='Dihentikan karena lebih dari '+lengthText(longest)+'.';controller.abort()},longest)
    hard.unref?.()
    wake()
    let result
    try{result=await run(job,{prompt,signal:controller.signal,onActivity:wake})}
    catch(error){result={error:error?.message||'Gagal.'}}
    finally{clearTimeout(idleTimer);clearTimeout(hard)}
    const text=String(result?.text||'').trim()
    const status=controller.signal.aborted?'stopped':result?.error&&!text?'failed':SILENT.test(text)?'silent':text?'ok':'failed'
    const row={at:started,status,ms:now()-started,manual:!!manual,...(result?.provider?{provider:plain(result.provider,40)}:{}),
      text:status==='stopped'?(stopReason||current?.reason||'Dihentikan.'):status==='failed'?failure(result?.error):status==='silent'?'Tidak ada hal baru.':text}
    await edit(()=>{
      delete job.pending
      record(job,row)
      if(!manual&&['ok','silent'].includes(status)){
        job.done=(job.done||0)+1
        if(job.times&&job.done>=job.times){job.enabled=false;job.next=null}
      }
    })
    if(status!=='silent')try{notify(job,row)}catch(error){report(error)}
    return row
  }

  // ---- changes ----
  function add({prompt,schedule,name,times,catchUp=true,useLast=true,from=null}){
    prompt=String(prompt||'').trim().replace(/[ \t]+/g,' ')
    if(prompt.length<4)throw Error('Tulis apa yang harus dikerjakan.')
    if(prompt.length>PROMPT)throw Error('Perintahnya terlalu panjang. Paling banyak '+PROMPT+' huruf.')
    if(!validSchedule(schedule))throw Error('Jadwalnya tidak valid.')
    const next=nextRun(schedule,now()-1)
    if(!Number.isFinite(next)||next<=now()-60000)throw Error('Waktu itu sudah lewat.')
    if(times!==undefined&&times!==null&&!(Number.isInteger(times)&&times>0&&times<=999))throw Error('Jumlah kali tidak valid.')
    return edit(()=>{
      if(store.jobs.length>=LIMIT)throw Error('Sudah ada '+LIMIT+' tugas terjadwal. Hapus beberapa dulu.')
      if(from&&!store.jobs.some(j=>j.id===from))throw Error('Tugas sumber tidak ada.')
      const job={id:randomUUID(),name:plain(name,60)||nameFor(prompt),prompt,schedule,enabled:true,next,made:now(),done:0,
        ...(times?{times}:{}),...(catchUp===false?{catchUp:false}:{}),...(useLast===false?{useLast:false}:{}),...(from?{from}:{})}
      store.jobs=[...store.jobs,job];store.runs[job.id]=[]
      return job
    })
  }
  const byId=id=>{const job=store.jobs.find(j=>j.id===id);if(!job)throw Error('Tugas terjadwal tidak ada.');return job}
  const update=(id,fields)=>edit(()=>{
    const job=byId(id)
    if(fields.prompt!==undefined){const p=String(fields.prompt).trim();if(p.length<4||p.length>PROMPT)throw Error('Perintah tidak valid.');job.prompt=p}
    if(fields.name!==undefined)job.name=plain(fields.name,60)||nameFor(job.prompt)
    if(fields.schedule!==undefined){
      if(!validSchedule(fields.schedule))throw Error('Jadwalnya tidak valid.')
      const next=nextRun(fields.schedule,now())
      if(!Number.isFinite(next))throw Error('Waktu itu sudah lewat.')
      job.schedule=fields.schedule;job.next=job.enabled?next:null
    }
    if(fields.catchUp!==undefined){if(fields.catchUp===false)job.catchUp=false;else delete job.catchUp}
    if(fields.useLast!==undefined){if(fields.useLast===false)job.useLast=false;else delete job.useLast}
    if(fields.times!==undefined){if(fields.times)job.times=Math.max(1,Math.min(999,Math.trunc(fields.times)));else delete job.times}
    if(fields.from!==undefined){if(fields.from&&fields.from!==id&&store.jobs.some(j=>j.id===fields.from))job.from=fields.from;else delete job.from}
    return job
  })
  const pause=id=>edit(()=>{const job=byId(id);job.enabled=false;job.next=null;return job})
  const resume=id=>edit(()=>{
    const job=byId(id),next=nextRun(job.schedule,now())
    if(!Number.isFinite(next))throw Error('Jadwal sekali jalan ini sudah lewat. Ubah waktunya dulu.')
    if(job.times&&job.done>=job.times)job.done=0
    job.enabled=true;job.next=next;return job
  })
  const remove=ids=>edit(()=>{
    const gone=store.jobs.filter(j=>ids.includes(j.id))
    store.jobs=store.jobs.filter(j=>!ids.includes(j.id))
    for(const j of gone){delete store.runs[j.id];waiting=waiting.filter(w=>w.job.id!==j.id);if(current?.job.id===j.id)current.controller.abort()}
    for(const j of store.jobs)if(ids.includes(j.from))delete j.from
    return gone
  })
  // Runs now, outside the schedule. The schedule itself is not moved.
  async function runNow(id,note=''){
    await load()
    const job=byId(id)
    if(current?.job.id===id||waiting.some(w=>w.job.id===id))return false
    enqueue({job,manual:true,note})
    return true
  }
  const cancel=id=>{
    if(current&&(!id||current.job.id===id)){current.reason='Dihentikan olehmu.';current.controller.abort();return true}
    const before=waiting.length;waiting=waiting.filter(w=>w.job.id!==id);changed();return waiting.length<before
  }

  // ---- words ----
  const line=(job,i)=>(i+1)+'. **'+plain(job.name,60)+'** · '+describe(job.schedule,now())+
    (job.enabled?job.next?' (berikutnya '+whenText(job.next,now())+')':'':' · dijeda')+(job.times?' · '+(job.done||0)+'/'+job.times+' kali':'')
  const listText=()=>{
    const list=sorted()
    return list.length?'**Tugas terjadwal**\n\n'+list.map(line).join('\n')+'\n\nBilang **jalankan tugas terjadwal 1**, **jeda tugas terjadwal 1**, atau **hapus tugas terjadwal 1**. Semuanya ada juga di Pengaturan → Tugas terjadwal.':
      'Belum ada tugas terjadwal. Coba **jadwalkan tiap hari jam 7 pagi: rangkum berita teknologi hari ini**.'
  }
  function find(ref){
    const list=sorted()
    if(/^\d{1,2}$/.test(ref)){const job=list[Number(ref)-1];return job?[job]:[]}
    const q=ref.toLowerCase()
    return list.filter(j=>j.name.toLowerCase().includes(q)||j.prompt.toLowerCase().includes(q))
  }
  const away=()=>startsWithWindows()?'':'\n\nTugas terjadwal jalan selama Cik Hermes menyala, termasuk saat di tray. Nyalakan **Mulai saat Windows masuk** di Pengaturan → Komputer supaya tetap jalan setelah laptop direstart.'
  function confirm(job,sure=true){
    let reply='Siap, tugas terjadwal **'+plain(job.name,60)+'** aktif '+describe(job.schedule,now())+'.'
    if(job.schedule.kind!=='once'&&job.next)reply+=' Pertama kali '+whenText(job.next,now())+'.'
    if(job.times)reply+=' Berhenti sendiri setelah '+job.times+' kali.'
    if(!sure)reply+=' Kalau maksudmu jam lain, bilang **hapus tugas terjadwal** lalu buat lagi dengan **pagi** atau **malam**.'
    reply+='\n\nHasilnya muncul sebagai notifikasi. Kalau tidak ada yang baru, Cik Hermes diam saja.'
    return reply+away()
  }
  // Returns the reply for a chat message about scheduled tasks, or null when the text is something else.
  async function handle(text){
    const intent=scheduleIntent(text,{now:new Date(now())})
    if(!intent)return null
    if(intent.op==='ask')return intent.text
    await load()
    if(intent.op==='list')return listText()
    if(intent.op==='add')return confirm(await add(intent),intent.sure!==false)
    const found=intent.all?sorted():find(intent.ref)
    if(!found.length)return store.jobs.length?'Tidak ada yang cocok.\n\n'+listText():'Belum ada tugas terjadwal.'
    if(found.length>1&&!intent.all)return 'Yang mana? Sebut nomornya.\n\n'+sorted().map(line).join('\n')
    const job=found[0]
    if(intent.op==='remove'){const gone=await remove(found.map(j=>j.id));return gone.length===1?'Dihapus: '+plain(gone[0].name,60)+'.':gone.length+' tugas terjadwal dihapus.'}
    if(intent.op==='pause'){await pause(job.id);return 'Dijeda: **'+plain(job.name,60)+'**. Bilang **lanjutkan tugas terjadwal '+(sorted().findIndex(j=>j.id===job.id)+1)+'** untuk menyalakan lagi.'}
    if(intent.op==='resume'){await resume(job.id);return 'Aktif lagi: **'+plain(job.name,60)+'**, berikutnya '+whenText(job.next,now())+'.'}
    if(intent.op==='run')return await runNow(job.id)?'Menjalankan **'+plain(job.name,60)+'** sekarang di latar. Hasilnya muncul sebagai notifikasi.':'**'+plain(job.name,60)+'** sedang berjalan atau sudah antre.'
    const runs=(store.runs[job.id]||[]).slice(0,3)
    return runs.length?'**'+plain(job.name,60)+'** · terakhir\n\n'+runs.map(r=>'- '+whenText(r.at,now())+' · '+statusText[r.status]+(r.text&&r.status!=='ok'?' · '+plain(r.text,160):'')).join('\n')+(runs[0].status==='ok'?'\n\n'+runs[0].text:''):'**'+plain(job.name,60)+'** belum pernah jalan.'
  }
  // For models, when the sentence is too free for the rules above.
  async function tool(id,args={}){
    await load()
    if(id==='jadwal.daftar')return sorted().map(line).join('\n')||'Belum ada tugas terjadwal.'
    if(busy())throw Error('Tugas terjadwal tidak bisa mengubah jadwal dari dalam tugas terjadwal.')
    const pick=()=>{const job=sorted()[args.nomor-1];if(!job)throw Error('Nomor tugas terjadwal tidak ada. Lihat jadwal.daftar.');return job}
    if(id==='jadwal.hapus'){const job=pick();await remove([job.id]);return 'Dihapus: '+job.name}
    if(id==='jadwal.jalankan'){const job=pick();return await runNow(job.id)?'Menjalankan '+job.name+' di latar.':job.name+' sedang berjalan.'}
    if(id!=='jadwal.buat')throw Error('Tool tidak dikenal.')
    if(typeof args.perintah!=='string'||typeof args.jadwal!=='string')throw Error('Isi perintah dan jadwal.')
    const found=parseSchedule(args.jadwal,{now:new Date(now())})
    if(found?.problem)throw Error(found.problem)
    if(!found?.schedule)throw Error('Jadwal tidak terbaca. Pakai misalnya "tiap hari jam 07.00", "tiap 2 jam", "dalam 30 menit", "tiap senin jam 9", atau cron "0 9 * * 1-5".')
    return confirm(await add({prompt:args.perintah,schedule:found.schedule,name:args.nama,times:args.kali||undefined}))
  }
  const statusText={ok:'selesai',silent:'tidak ada yang baru',failed:'gagal',stopped:'dihentikan',missed:'terlewat',interrupted:'terputus'}
  async function view(){
    await load()
    return {
      jobs:sorted().map(job=>({id:job.id,name:job.name,prompt:job.prompt,when:describe(job.schedule,now()),whenInput:scheduleInput(job.schedule),schedule:job.schedule,enabled:job.enabled,
        next:job.next||null,nextText:job.next?whenText(job.next,now()):'',times:job.times||null,done:job.done||0,catchUp:job.catchUp!==false,useLast:job.useLast!==false,from:job.from||null,
        running:current?.job.id===job.id,queued:waiting.some(w=>w.job.id===job.id),last:job.last||null})),
      runs:Object.fromEntries(Object.entries(store.runs).map(([id,list])=>[id,list.map(r=>({...r,label:statusText[r.status]||r.status,when:whenText(r.at,now())}))])),
    }
  }
  // Parses a schedule typed in the settings page, for a preview before saving.
  function preview(text){
    const found=parseSchedule(String(text||''),{now:new Date(now())})
    if(!found)return {ok:false,text:'Belum terbaca. Contoh: tiap hari jam 07.00, tiap 2 jam, tiap senin jam 9, dalam 30 menit, 0 9 * * 1-5.'}
    if(found.problem)return {ok:false,text:found.problem}
    const next=nextRun(found.schedule,now()-1)
    return {ok:true,schedule:found.schedule,text:describe(found.schedule,now())+(Number.isFinite(next)?' · pertama '+whenText(next,now()):''),rest:found.rest}
  }
  return {
    handle,tool,view,preview,add,update,pause,resume,remove,runNow,cancel,busy,tick,
    start:()=>load().then(async()=>{await edit(()=>{});await tick()}).catch(report),
    stop(){stopped=true;clearTimeout(timer);current?.controller.abort()},
  }
}

const tools=[
  {id:'jadwal.buat',title:'Buat tugas terjadwal',risk:'read',description:'Jadwalkan perintah yang nanti dikerjakan Cik Hermes sendiri dan hasilnya dikirim sebagai notifikasi, misalnya rangkuman berita tiap pagi atau cek harga tiap 2 jam. Untuk pengingat biasa pakai pengingat.buat.',
    schema:{type:'object',properties:{perintah:{type:'string',maxLength:2000,description:'Perintah lengkap yang berdiri sendiri, seperti ditulis ke asisten.'},jadwal:{type:'string',maxLength:60,description:'Contoh: "tiap hari jam 07.00", "tiap 2 jam", "dalam 30 menit", "tiap senin jam 9", "hari kerja jam 8", "tiap tanggal 1 jam 8", "2026-12-20 09:00", atau cron "0 9 * * 1-5".'},nama:{type:'string',maxLength:60},kali:{type:'integer',minimum:1,maximum:999,description:'Berhenti setelah sekian kali. Kosongkan untuk terus.'}},required:['perintah','jadwal'],additionalProperties:false}},
  {id:'jadwal.daftar',title:'Lihat tugas terjadwal',risk:'read',description:'Daftar tugas terjadwal di laptop pengguna, dengan nomornya.',schema:{type:'object',properties:{},additionalProperties:false}},
  {id:'jadwal.hapus',title:'Hapus tugas terjadwal',risk:'read',description:'Hapus satu tugas terjadwal memakai nomornya dari jadwal.daftar.',schema:{type:'object',properties:{nomor:{type:'integer',minimum:1,maximum:50}},required:['nomor'],additionalProperties:false}},
  {id:'jadwal.jalankan',title:'Jalankan tugas terjadwal',risk:'read',description:'Jalankan satu tugas terjadwal sekarang di latar, memakai nomornya dari jadwal.daftar.',schema:{type:'object',properties:{nomor:{type:'integer',minimum:1,maximum:50}},required:['nomor'],additionalProperties:false}},
]

// Ready-made tasks for the settings page. {slot} parts are filled in there.
const templates=[
  {id:'berita',title:'Rangkuman berita topik',schedule:'tiap hari jam 07.00',prompt:'Cari 5 berita terpenting tentang {topik} dari 24 jam terakhir. Rangkum masing-masing dalam satu kalimat dan sertakan sumbernya.',slot:{name:'topik',label:'Topik',example:'teknologi AI'}},
  {id:'harga',title:'Pantau harga',schedule:'tiap 3 jam',prompt:'Cek harga {barang} terbaru dari sumber terpercaya. Laporkan harga dan perubahannya. Kalau tidak berubah dibanding laporan sebelumnya, jawab [DIAM].',slot:{name:'barang',label:'Barang',example:'emas Antam per gram'}},
  {id:'review',title:'Review mingguan',schedule:'tiap jumat jam 16.00',prompt:'Bantu aku menutup minggu ini: tulis 5 pertanyaan refleksi singkat, lalu kerangka rencana minggu depan yang bisa kuisi.'},
  {id:'belajar',title:'Satu ilmu tiap hari',schedule:'tiap hari jam 08.00',prompt:'Ajari aku satu hal baru tentang {topik} dalam paling banyak 5 kalimat dan satu contoh. Pilih hal yang berbeda dari laporan sebelumnya.',slot:{name:'topik',label:'Topik',example:'bahasa Inggris'}},
  {id:'rencana',title:'Rencana hari kerja',schedule:'hari kerja jam 08.00',prompt:'Buat rencana kerja hari ini yang singkat: 3 prioritas utama, satu tips fokus, dan pengingat istirahat.'},
]

module.exports={createScheduledJobs,tools,templates,framing}
