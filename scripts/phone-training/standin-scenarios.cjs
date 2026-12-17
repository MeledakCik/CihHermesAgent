// Scripted, harmless phone steps against the stand-in phone (standin-adb.cjs) at the real TECNO's speed, timed once the
// old way (a fresh layout dump before every tap, 700 ms settle) and once with the quick read. No model, nothing sent.
// Run: node scripts/phone-training/standin-scenarios.cjs [speed]   (speed 1 = real timings, 0.1 = ten times faster)
const fs=require('node:fs'),path=require('node:path')
const {createStandin}=require('./standin-adb.cjs')
const {createHands,chats,goal}=require('../../electron/phone-agent.cjs')
const speed=Number(process.argv[2]||1)

function session(adb,task){
  const cards=[],seen=new Map(),log=[]
  const hands=createHands({adb,serial:'10841153CT003571',name:'TECNO (tiruan)',task,where:'Tes lokal.',signal:AbortSignal.timeout(600000),valid:()=>true,
    ...(adb.glance?{}:{settle:700}),ask:async c=>{cards.push(c.title);return true}})
  const remember=text=>{for(const m of String(text).matchAll(/^\[(\d+)\] (\S+) ?(.*)$/gm))seen.set(Number(m[1]),m[2]+' '+m[3])}
  const find=re=>[...seen].reverse().find(([,l])=>re.test(l))?.[0]
  async function step(id,args){
    const t=Date.now()
    try{const out=await hands.perform(id,args);remember(out);log.push({id,args,ms:Date.now()-t,ok:true,out:out.slice(0,300)});return out}
    catch(e){log.push({id,args,ms:Date.now()-t,ok:false,out:e.message.slice(0,300)});return 'ERROR '+e.message}
  }
  return {step,find,cards,log,hands}
}

const scenarios={
  // Clock: the bottom tabs the real phone hid, tapped one after another, then the Timer tab again.
  async clockTabs(s){
    await s.step('hp.lihat',{app:'jam'})
    for(const tab of ['Alarm','Stopwatch','Timer']){const n=s.find(new RegExp('^tab '+tab));if(!n)return 'tab '+tab+' NOT found';await s.step('hp.klik',{nomor:n})}
    const view=await s.step('hp.lihat',{})
    await s.step('hp.tombol',{nama:'beranda'})
    return /Timer|tidak ada perubahan|masih sama/i.test(view)?'three tabs tapped, Timer selected again':'tabs tapped, final screen not recognised'
  },
  // The floating Driver bubble is listed and asks before a tap; it is not tapped.
  async bubbleListed(s){
    const view=await s.step('hp.lihat',{app:'jam'})
    await s.step('hp.tombol',{nama:'beranda'})
    return /gelembung melayang dari com\.shopee\.foody\.driver\.id/.test(view)?'bubble listed':'bubble NOT listed'
  },
  // WhatsApp: open one chat from the list (nothing typed), then back to the list, scroll, and Home.
  async whatsappOpenBack(s){
    await s.step('hp.lihat',{app:'whatsapp'})
    const row=s.find(/^item Budi Santoso/)
    if(!row)return 'row NOT found'
    const opened=await s.step('hp.klik',{nomor:row})
    await s.step('hp.tombol',{nama:'kembali'})
    const scrolled=await s.step('hp.gulir',{arah:'bawah'})
    await s.step('hp.tombol',{nama:'beranda'})
    return /Budi Santoso/.test(opened)&&/Tante Lina/.test(scrolled)?'chat opened, back, list scrolled':'open/back/scroll NOT as expected'
  },
  // The same calculator sum as the real-phone run (12+30), the step most comparable with the real timings.
  async calculator(s){
    await s.step('hp.lihat',{app:'kalkulator'})
    for(const key of [/^item 1$/,/^item 2$/,/tambah/,/^item 3$/,/^item 0$/,/sama dengan/]){const n=s.find(key);if(!n)return 'missing key '+key;await s.step('hp.klik',{nomor:n})}
    await s.step('hp.tombol',{nama:'beranda'})
    return 'six keys tapped'
  },
}

;(async()=>{
  const report=[]
  for(const mode of ['old','quick']){
    for(const name of Object.keys(scenarios)){
      const adb=createStandin({speed,legacy:mode==='old'})
      const s=session(adb,name)
      const t=Date.now()
      let verdict
      try{verdict=await scenarios[name](s)}catch(e){verdict='CRASH '+e.message}finally{await s.hands.close()}
      const taps=s.log.filter(l=>/klik/.test(l.id))
      report.push({mode,name,verdict,ms:Date.now()-t,tapAvgMs:taps.length?Math.round(taps.reduce((a,l)=>a+l.ms,0)/taps.length):0,dumps:adb.timings.dumps,reused:s.hands.reused(),failures:s.log.filter(l=>!l.ok).map(l=>l.id+': '+l.out.split('\n')[0]),cards:s.cards,stepMs:s.log.map(l=>l.ms)})
      console.log(mode.padEnd(5),name.padEnd(16),verdict,'·',Date.now()-t,'ms · tap avg',report.at(-1).tapAvgMs,'ms · dumps',adb.timings.dumps)
    }
  }
  // “Siapa aja yang ngechat”: the read-only chat path, no model.
  for(const sentence of ['cek di hp ku siapa aja yang ngechat','coba ccek lagi di wa siapa aja yang nge chat dan berapa chat yang belum di bales']){
    const adb=createStandin({speed}),t=Date.now(),cards=[]
    const text=await chats({adb,preferred:'',signal:AbortSignal.timeout(600000),ask:async c=>{cards.push(c.title);return true},want:goal(sentence).chats,task:sentence})
    report.push({mode:'quick',name:'whatsappWho',sentence,ms:Date.now()-t,dumps:adb.timings.dumps,sent:adb.sent,cards,answer:text})
    console.log('quick whatsappWho      ',Date.now()-t,'ms · dumps',adb.timings.dumps,'·',text.split('\n')[0])
  }
  if(process.argv.includes('--check')){
    const assert=require('node:assert/strict')
    for(const row of report){
      assert.deepEqual(row.failures||[],[],row.mode+' '+row.name)
      if(row.name==='whatsappWho'){
        assert.match(row.answer,/chat belum dibaca/)
        assert.ok(!row.sent.some(action=>/^(?:type|tap|hold)$/.test(action[0])))
      }else if(row.name==='bubbleListed'){
        // The old transport has no overlay metadata.
        if(row.mode==='quick')assert.equal(row.verdict,'bubble listed')
      }else assert.match(row.verdict,/^(?:three tabs tapped|chat opened|six keys tapped)/)
    }
    console.log('PASS: '+report.length+' simulated Android runs')
    return
  }
  fs.writeFileSync(path.join(__dirname,'standin-scenarios.json'),JSON.stringify({phone:'stand-in for TECNO SPARK 20C (fixtures, made-up WhatsApp names)',speed,report},null,1))
})().catch(e=>{console.error(e);process.exit(1)})
