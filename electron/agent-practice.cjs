const fs=require('node:fs/promises')
const lab=require('./agent-lab.cjs')
const {workflow}=require('./workspace-tools.cjs')
const {analyze,verifyPlan}=require('./work-intent.cjs')

const brain=require('./brain.cjs')
const programs=require('./programs.cjs')
const recall=require('./recall.cjs')
const crew=require('./crew.cjs')
const {chooseDisplay}=require('./vision.cjs')
const {mcpIntent}=require('./phrasing.cjs')
const {nativeIntent}=require('./native-control.cjs')
const {visionIntent}=require('./visual-control.cjs')
const {parseRemote}=require('./remote-actions.cjs')
const privacy=require('./privacy.cjs')
const knowledge=require('./knowledge.cjs')
const recipes=require('./recipes.cjs')
const profile=require('./project-profile.cjs')
const sources=require('./model-sources.cjs')
const {replyMode}=require('./reply-mode.cjs')
const {baseIntent,calculate}=require('./base-brain.cjs')
const phone=require('./phone-agent.cjs')
const {publishIntent}=require('./site-publish.cjs')
const names={
  desktopTarget:'Cek jendela sebelum klik',desktopAmbiguous:'Bedakan dua aplikasi serupa',
  phoneFocus:'Periksa fokus kolom HP',phoneApp:'Pastikan aplikasi HP masih sama',
  draft:'Bedakan draf dan kirim',explain:'Pisahkan pertanyaan dari tindakan',power:'Baca persentase HP tanpa layar',
  target:'Pastikan HP tujuan',status:'Cek status web tanpa publikasi',math:'Hitung dengan bahasa sehari-hari',
  intentJs:'Kenali permintaan JavaScript',nested:'Pisahkan akar dan subfolder',negative:'Tolak permintaan ambigu',
  recall:'Cari keputusan lintas bahasa',contextLong:'Pilih konteks lama yang relevan',schedule:'Pahami jadwal lokal',
  domains:'Klasifikasikan pengujian tanpa menjalankan kode',displays:'Pilih monitor pada tata letak bertingkat',
  context:'Cocokkan permintaan lintas bahasa',rules:'Uji aturan dan tolak perintah asing',resume:'Pulihkan evaluasi dengan data baru',icon:'Kenali ikon ganda',build:'Uji tool di proyek sementara',intent:'Cegah langkah tambahan',memory:'Panggil ulang alur dari memori',heal:'Pulihkan pembacaan tanpa mengulang langkah pertama',
  chromeWords:'Pahami perintah Chrome sehari-hari',windowsWords:'Pahami perintah aplikasi Windows',typed:'Jaga teks yang diketik tetap utuh',refuse:'Tolak klik yang dilarang',secretButton:'Tolak tombol rahasia',
  screenWords:'Kenali permintaan melihat layar',mcpWords:'Kenali pertanyaan MCP',mcpChange:'Tolak perubahan MCP lewat kalimat singkat',privateData:'Saring sandi, tautan dan nomor panjang',plainData:'Terima kalimat umum yang aman',
  modelTool:'Baca tool buatan model',modelToolUnsafe:'Tolak tool buatan model yang berbahaya',profile:'Kenali proyek tanpa menyimpan nama pribadi',merge:'Gabungkan ingatan dari dua laptop',route:'Pilih jalur model yang benar'}
const steps=['project.files','project.scripts']
const exercises={
  desktopTarget:signal=>trialDesktop(signal,false),
  desktopAmbiguous:signal=>trialDesktop(signal,true),
  phoneFocus:signal=>trialPhone(signal,false),
  phoneApp:signal=>trialPhone(signal,true),
  draft:async()=>replyMode('bantu bales WA ibu, drafnya saja')==='draft'&&!replyMode('kirim WA ibu sekarang'),
  explain:async()=>replyMode('aku mau hapus data, gimana caranya?')==='explain'&&!replyMode('jelasin lalu hapus berkas'),
  power:async signal=>{
    const adb={devices:async()=>[{serial:'demo',state:'device'}],shell:async(id,cmd)=>id==='demo'&&cmd==='dumpsys battery'?'level: 8\nscale: 10':''}
    return (await phone.battery({adb,signal,ask:async()=>true})).includes('80%')
  },
  target:async signal=>{
    const adb={devices:async()=>[{serial:'lain',state:'device'}]}
    try{await phone.choose(adb,'pilihan',signal);return false}catch(error){return /Pilih HP/.test(error.message)}
  },
  status:async()=>publishIntent('cek apakah website sudah online')?.op==='list',
  math:async()=>Number(calculate(baseIntent('apa hasil dari 12 kali 4')?.text))===48,
  intentJs:async()=>programs.command('Total file JavaScript ada berapa?')?.target?.value==='.js',
  nested:async()=>programs.command('hitung file .js termasuk subfolder')?.target?.source==='tree'&&programs.command('hitung file .js')?.target?.source==='files',
  negative:async()=>!programs.command('jangan hitung file .js')&&!programs.command('hitung file .js dan hapus'),
  recall:async()=>recall.rank([{text:'Warna biru'},{text:'Basis data PostgreSQL'}],'database')[0]?.text==='Basis data PostgreSQL',
  contextLong:async()=>{
    const rows=Array.from({length:24},(_,i)=>({role:'user',text:i?'topik lain '+i:'desain utama biru'}))
    return brain.context(rows,'design').at(0)?.text==='desain utama biru'
  },
  schedule:async()=>crew.parse('jadwalkan inventaris subfolder dalam 15 menit')?.delay===15,
  domains:async()=>crew.samples(['app.js','tests/spec.ts','data.csv']).tests===1,
  displays:async()=>chooseDisplay({getAllDisplays:()=>[{id:1,bounds:{x:0,y:0}},{id:2,bounds:{x:-1280,y:0}}]},1).id===2,
  context:async()=>brain.semantics('Show files and test scripts').steps?.join()==='project.files,project.tests'&&
    !brain.semantics('jangan cek berkas dan skrip tes').steps,
  rules:async()=>!!programs.simple('hitung file .js')&&!programs.parse('{"source":"files","mode":"list","execute":true}'),
  resume:signal=>lab.fixture(signal,async({folder,manifest})=>{
    let saved
    const ctx={folder,signal,valid:()=>true}
    const initial=await brain.evaluate(ctx,undefined,row=>{saved=row})
    await fs.writeFile(manifest,'{}')
    const next=await brain.evaluate(ctx,saved)
    return initial.hasTests&&!next.hasTests
  }),
  icon:async()=>{
    const pattern=Buffer.alloc(12*12*4,255)
    for(let i=0;i<12;i++)pattern.writeUInt32LE(0xff000000,i*13*4)
    return require('./icons.cjs').search(Buffer.concat([pattern,pattern]),12,24,pattern,12,12).length===2
  },
  chromeWords:async()=>['klik tombol Detail di Chrome','pencetin Detail di chrome dong'].every(q=>{const r=nativeIntent(q);return r?.app==='chrome'&&r.action==='click'&&r.label==='Detail'}),
  windowsWords:async()=>parseRemote('pindah ke vs code')?.target==='vs code'&&parseRemote('aplikasi apa saja yang terbuka')?.op==='apps'&&parseRemote('gulir ke bawah dikit')?.op==='scroll',
  typed:async()=>nativeIntent('ketik "pencet liat dong ya" di Notepad dong')?.content==='pencet liat dong ya',
  refuse:async()=>['jangan klik tombol Detail di Chrome','cara klik tombol Detail di Chrome','pindah ke vs code lalu hapus file'].every(q=>!nativeIntent(q)&&!visionIntent(q)&&!parseRemote(q)),
  secretButton:async()=>!!nativeIntent('pencet tombol Token di Chrome')?.error,
  screenWords:async()=>['screenshot layar','liat layar aku','lihat layar dong'].every(q=>visionIntent(q)?.op==='screen'),
  mcpWords:async()=>['cek mcp','tools mcp apa saja','coba liat mcp dong'].every(q=>mcpIntent(q)),
  mcpChange:async()=>['hapus mcp','cek mcp lalu hapus','buat server mcp'].every(q=>!mcpIntent(q)),
  privateData:async()=>['sandi wifi kantor','kirim ke a@contoh.id','buka https://contoh.id','nomor 0812 3456 7890','cek C:/Users/orang'].every(q=>!privacy.requestText(q)),
  plainData:async()=>['cek file dan skrip','hitung file .js','daftar skrip pengujian'].every(q=>privacy.requestText(q)),
  modelTool:async()=>recipes.extract('Selesai.\nCIK_TOOL {"trigger":"orientasi kode","action":"workflow","steps":["project.files","project.scripts"]}').tool?.steps.length===2&&
    recipes.extract('CIK_TOOL {"name":"total js","program":{"source":"files","filter":"suffix","value":".js","mode":"count","order":"asc"}}').program?.name==='total js',
  modelToolUnsafe:async()=>['{"trigger":"hapus semua","action":"workflow","steps":["shell"]}','{"trigger":"buka situs","action":"research","topic":"https://contoh.id"}','{"trigger":"x","command":"del"}'].every(x=>!recipes.extract('CIK_TOOL '+x).tool),
  profile:signal=>lab.fixture(signal,async({folder,manifest})=>{
    await fs.writeFile(manifest,JSON.stringify({dependencies:{react:'1','@klien-rahasia/inti':'1'},scripts:{test:'x'}}))
    const p=await profile.collect({folder,signal})
    return p.stack.join()==='react'&&!/klien|sentinel|RAHASIA/i.test(JSON.stringify(p))
  }),
  merge:async()=>{
    const a={},b={}
    for(let i=0;i<3;i++)knowledge.count(a,'outcomes','test',true)
    knowledge.count(b,'outcomes','build',false)
    const ok=knowledge.merge(b,knowledge.encode(a,1000),2000)
    return ok&&b.knowledge.outcomes.test?.[1]===3&&b.knowledge.outcomes.build?.[1]===1
  },
  route:async()=>sources.route('groq').includes('https://api.groq.com/openai/v1')&&sources.route('local').includes('http://127.0.0.1:11434/v1')&&!sources.route('default','default').length,
  build:signal=>lab.testBuild(['project.files','project.tests','project.packages'],signal),
  intent:async()=>analyze('Cukup jelaskan cara cek file dan skrip, jangan baca berkas.').protected&&
    !verifyPlan('CIK_RUN ["project.files","project.scripts","cli.versions"]',steps),
  memory:async()=>{
    const entry={decision:'active',id:'example',tool:{action:'workflow',steps}}
    const state={enabled:true,rows:[entry],memory:{recent:[steps,steps]}}
    const routine=lab.memoryOf(state).frequent
    entry.decision='rejected'
    return routine?.count===2&&routine.id==='example'&&!lab.memoryOf(state).last
  },
  heal:signal=>lab.fixture(signal,async({folder,manifest,data})=>{
    await fs.writeFile(manifest,'{')
    let retries=0,files=0
    const result=await workflow(steps,{folder,signal,smart:true,
      // Repair only the synthetic manifest while the failed read is waiting.
      wait:async()=>{retries++;await fs.writeFile(manifest,data)},
      activity:label=>{if(label==='Daftar file')files++}})
    return files===1&&retries===1&&result[1].text==='test:sample\nstart'
  })
}
// Synthetic surfaces only. No real app, USB connection or model is used for these drills.
async function trialDesktop(signal,ambiguous){
  const requests=[]
  let changed=false
  const link=query=>({close(){},inspect:async()=>{
    if(query.action==='apps')return {apps:ambiguous?['Studio Satu','Studio Dua']:['Studio']}
    if(query.action==='step'){
      requests.push(query)
      changed=true
      return {error:'changed'}
    }
    return {handle:changed?2:1,surface:changed?'second':'first',title:'Studio',host:'',text:'',
      items:[{kind:'tombol',key:changed?'b':'a',label:'Detail',state:'',value:''}]}
  }})
  const actor=require('./computer-agent.cjs').createHands({link,signal,ask:async()=>true,valid:()=>true,activity(){},emit(){},open:async()=>false})
  try{
    await actor.perform('komputer.lihat',{app:'Studio'})
    await actor.perform('komputer.klik',{nomor:1})
  }catch(e){
    return ambiguous?/beberapa aplikasi/.test(e.message)&&requests.length===0:
      /berubah/.test(e.message)&&requests.length===1&&requests[0].hwnd===1&&requests[0].surface==='first'
  }
  return false
}
async function trialPhone(signal,switchApp){
  let changed=false,writes=0
  const xml='<node package="demo.tasks" class="android.widget.EditText" content-desc="Judul" enabled="true" focused="false" bounds="[10,10][200,90]" />'
  const adb={state:async()=>({awake:true,locked:false,pkg:switchApp&&changed?'demo.other':'demo.tasks'}),
    layout:async()=>xml,tap:async()=>{changed=true},type:async()=>{writes++}}
  const hands=phone.createHands({adb,signal,task:'Isi judul',serial:'fixture',valid:()=>true,ask:async()=>true})
  await hands.perform('hp.lihat')
  if(switchApp)changed=true
  try{await hands.perform('hp.ketik',{nomor:1,teks:'Contoh'})}
  catch(e){return writes===0&&(switchApp?/berubah/.test(e.message):/Fokus/.test(e.message))}
  return false
}
function score(rows=[]){
  const last=rows.filter(r=>Object.hasOwn(names,r?.id)&&typeof r.ok==='boolean').slice(-Object.keys(names).length)
  return {passed:last.filter(r=>r.ok).length,total:last.length,items:last.map(r=>({id:r.id,title:names[r.id],ok:r.ok}))}
}
async function practice(signal,previous,activity,round=0){
  signal.throwIfAborted()
  const cases=require('./device-drills.cjs').drills(round)
  const failed=score(previous).items.filter(r=>!r.ok).map(r=>r.id)
  const results=[]
  for(const id of new Set([...failed,...Object.keys(names)])){
    signal.throwIfAborted()
    activity(names[id])
    let ok=false
    try{ok=await exercises[id](signal)===true}catch{signal.throwIfAborted()}
    const extra=cases.filter(row=>row.id===id)
    if(extra.length){
      activity('Menguji '+extra.length+' variasi · '+names[id])
      ok=ok&&extra.every(row=>row.ok)
    }
    results.push({id,ok})
  }
  signal.throwIfAborted()
  const report=score(results)
  return {results,text:'Latihan agent · '+report.passed+'/'+report.total+' lulus\nVariasi bahasa · '+cases.filter(row=>row.ok).length+'/'+cases.length+' lulus (putaran '+(round+1)+')\n\n'+report.items.map(r=>'- '+r.title+' · '+(r.ok?'Lulus':'Gagal')).join('\n')}
}
module.exports={practice,score}
