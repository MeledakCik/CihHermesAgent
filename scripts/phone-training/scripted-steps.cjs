// Drives createHands on the real phone with fixed, harmless steps (no model). Every consent card is logged and allowed,
// only for this test. Nothing is sent, bought or submitted: searches are typed without Enter.
// Run: node scripts/phone-training/scripted-steps.cjs [adb path]
const fs=require('node:fs'),path=require('node:path')
const {createAdb,runner,locate}=require('../../electron/adb.cjs')
const {createHands,choose}=require('../../electron/phone-agent.cjs')

const file=process.argv[2]||locate()
if(!file)throw Error('adb not found')
const adb=createAdb({file,run:runner(file)})

function session(serial,model,task){
  const cards=[],seen=new Map(),log=[]
  const hands=createHands({adb,serial,name:model,task,where:'Tes lokal.',signal:AbortSignal.timeout(180000),valid:()=>true,
    ask:async c=>{cards.push(c.title+(c.detail?' — '+c.detail.split('\n')[0]:''));return true}})
  const remember=text=>{for(const m of String(text).matchAll(/^\[(\d+)\] (\S+) ?(.*)$/gm))seen.set(Number(m[1]),m[2]+' '+m[3])}
  const find=re=>[...seen].reverse().find(([,l])=>re.test(l))?.[0]
  async function step(id,args){
    const t=Date.now()
    try{const out=await hands.perform(id,args);remember(out);log.push({id,args,ms:Date.now()-t,ok:true,out:out.slice(0,600)});return out}
    catch(e){log.push({id,args,ms:Date.now()-t,ok:false,out:e.message.slice(0,400)});return 'ERROR '+e.message}
  }
  return {step,find,cards,log,close:hands.close}
}

const scenarios={
  async calculator(s){
    await s.step('hp.lihat',{app:'kalkulator'})
    const clear=s.find(/Hapus \(clr\)/)
    if(clear)await s.step('hp.klik',{nomor:clear})
    for(const key of [/^item 1$/,/^item 2$/,/tambah/,/^item 3$/,/^item 0$/,/sama dengan/]){
      const n=s.find(key);if(!n){s.log.push({ok:false,out:'missing key '+key});return}
      await s.step('hp.klik',{nomor:n})
    }
    const view=await s.step('hp.lihat',{})
    return /\b42\b/.test(view)?'result 42 seen':'result 42 NOT seen'
  },
  async settingsAbout(s){
    await s.step('hp.lihat',{app:'pengaturan'})
    const re=/Tentang (?:ponsel|telepon)|About phone|Ponsel saya/i
    for(let i=0;i<3&&!s.find(re);i++)if(/ujung/.test(await s.step('hp.gulir',{arah:'bawah'})))break
    for(let i=0;i<4&&!s.find(re);i++)if(/ujung/.test(await s.step('hp.gulir',{arah:'atas'})))break
    // Some phones keep it under Sistem.
    const system=!s.find(re)&&s.find(/^item Sistem$/)
    if(system){await s.step('hp.klik',{nomor:system});for(let i=0;i<4&&!s.find(re);i++)if(/ujung/.test(await s.step('hp.gulir',{arah:'bawah'})))break}
    const about=s.find(re)
    if(!about)return 'About phone NOT found'
    const out=await s.step('hp.klik',{nomor:about})
    await s.step('hp.tombol',{nama:'kembali'})
    return /Model|Versi Android|Android version|Nama perangkat|RAM|Prosesor/i.test(out)?'About phone opened':'About phone tapped, page not recognised'
  },
  async chromeSearch(s){
    await s.step('hp.lihat',{app:'chrome'})
    const box=s.find(/^kolom .*(?:Telusuri|Search|URL|alamat)/i)
    if(!box)return 'search box NOT found'
    const out=await s.step('hp.ketik',{nomor:box,teks:'cuaca bandung'})
    const view=await s.step('hp.lihat',{})
    await s.step('hp.tombol',{nama:'kembali'});await s.step('hp.tombol',{nama:'kembali'})
    return /cuaca bandung/i.test(out+view)?'typed text visible':'typed text NOT visible'
  },
  async clockTimer(s){
    await s.step('hp.lihat',{app:'jam'})
    const tab=s.find(/^(?:item|tombol) Timer\b/)
    if(tab)await s.step('hp.klik',{nomor:tab})
    const view=await s.step('hp.lihat',{})
    await s.step('hp.tombol',{nama:'beranda'})
    return tab?'Timer tab tapped':/Timer/.test(view)?'already on Timer (tab bar not readable)':'Timer NOT found'
  },
  async youtubeSearch(s){
    await s.step('hp.lihat',{app:'youtube'})
    const icon=s.find(/^tombol (?:Telusuri|Search)$/i)
    if(!icon)return 'search icon NOT found'
    await s.step('hp.klik',{nomor:icon})
    const box=s.find(/^kolom/)
    if(!box)return 'search field NOT found after tap'
    const out=await s.step('hp.ketik',{nomor:box,teks:'lofi hip hop'})
    await s.step('hp.tombol',{nama:'kembali'});await s.step('hp.tombol',{nama:'kembali'});await s.step('hp.tombol',{nama:'beranda'})
    return /lofi hip hop/i.test(out)?'typed text visible':'typed text NOT visible'
  },
  async settingsWifiPage(s){
    await s.step('hp.lihat',{app:'wifi'})
    const out=await s.step('hp.lihat',{})
    await s.step('hp.tombol',{nama:'beranda'})
    return /Wi-?Fi|WLAN/i.test(out)?'Wi-Fi page read (no toggle)':'Wi-Fi page NOT recognised'
  },
}

;(async()=>{
  const phone=await choose(adb,'',AbortSignal.timeout(10000))
  const only=process.argv[3]?process.argv[3].split(','):Object.keys(scenarios)
  const report=[]
  for(const name of only){
    const s=session(phone.serial,phone.model,name)
    const t=Date.now()
    let verdict
    try{verdict=await scenarios[name](s)}catch(e){verdict='CRASH '+e.message}finally{await s.close()}
    report.push({name,verdict,ms:Date.now()-t,cards:s.cards,failures:s.log.filter(l=>!l.ok).map(l=>l.id+' '+JSON.stringify(l.args||{})+': '+String(l.out).split('\n')[0].slice(0,160)),stepMs:s.log.map(l=>l.ms)})
    console.log('\n=== '+name+': '+verdict+' ('+(Date.now()-t)+' ms)')
    for(const l of s.log)console.log('  '+(l.ok?'ok ':'ERR')+' '+l.id+' '+JSON.stringify(l.args||{})+' '+l.ms+'ms\n     '+String(l.out).replace(/\n/g,'\n     ').slice(0,700))
    console.log('  cards: '+JSON.stringify(s.cards))
  }
  await adb.key(phone.serial,'beranda').catch(()=>{})
  fs.writeFileSync(path.join(__dirname,'scripted-steps.json'),JSON.stringify(report,null,1).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g,'<email>'))
})().catch(e=>{console.error(e);process.exit(1)})
