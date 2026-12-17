// Reads real screens of a connected phone with createAdb + parseScreen. No model, no taps: only app launches,
// one layout dump each, then Home. Run: node scripts/phone-training/real-screens.cjs [adb path]
// Prints counts and labels; labels of apps that may hold personal data (mail, maps history) are not printed.
const fs=require('node:fs'),path=require('node:path')
const {createAdb,runner,locate}=require('../../electron/adb.cjs')
const {parseScreen,isBlocked}=require('../../electron/phone-agent.cjs')
const {setTimeout:delay}=require('node:timers/promises')

const file=process.argv[2]||locate()
if(!file)throw Error('adb not found')
const adb=createAdb({file,run:runner(file)})
const apps=[
  {name:'home launcher',home:true},
  {name:'Settings',action:'android.settings.SETTINGS'},
  {name:'Chrome',pkg:'com.android.chrome'},
  {name:'YouTube',pkg:'com.google.android.youtube'},
  {name:'Play Store',pkg:'com.android.vending'},
  {name:'Clock',pkg:'com.transsion.deskclock'},
  {name:'Calculator',pkg:'com.transsion.calculator'},
  {name:'Gmail',pkg:'com.google.android.gm',personal:true},
  {name:'Maps',pkg:'com.google.android.apps.maps',personal:true},
  {name:'Files',pkg:'com.google.android.apps.nbu.files',personal:true},
]
const secretLike=/\b\d{6}\b|password|sandi|otp|\b(?:sk|gsk|AIza)[-_\w]{10,}/i
;(async()=>{
  const [phone]=(await adb.devices()).filter(d=>d.state==='device')
  if(!phone)throw Error('no authorized phone')
  const out=[]
  for(const app of apps){
    const state=await adb.state(phone.serial)
    if(state.locked){console.log('LOCKED - stop');break}
    if(app.home)await adb.key(phone.serial,'beranda')
    else if(app.pkg)await adb.launch(phone.serial,app.pkg)
    else await adb.intent(phone.serial,app.action)
    await delay(2500)
    const t0=Date.now()
    let xml='',error=''
    try{xml=await adb.layout(phone.serial)}catch(e){error=e.message}
    const ms=Date.now()-t0
    const view=xml?parseScreen(xml):{pkg:'',items:[],text:''}
    const unnamed=view.items.filter(i=>!i.label&&i.kind!=='daftar')
    const idOnly=view.items.filter(i=>/^[a-z]+(?: [a-z]+)+$/.test(i.label)&&!/\s[A-Z]/.test(i.label))
    const row={app:app.name,pkg:view.pkg,blocked:isBlocked(view.pkg),ms,error,items:view.items.length,
      kinds:view.items.reduce((a,i)=>(a[i.kind]=(a[i.kind]||0)+1,a),{}),unnamed:unnamed.length,idLike:idOnly.length,
      asks:view.items.filter(i=>i.ask).length,secretHits:(view.text+' '+view.items.map(i=>i.label+' '+i.value).join(' ')).match(secretLike)?.[0]||'',
      textLen:view.text.length}
    out.push(row)
    console.log('\n=== '+app.name+' '+JSON.stringify(row))
    if(!app.personal)for(const i of view.items.slice(0,60))console.log('  '+i.kind+' | '+(i.label||'(none)')+(i.value?' = '+i.value.slice(0,30):'')+(i.state?' · '+i.state:'')+(i.ask?' · ask':'')+' @'+i.box.join(','))
    if(process.env.DUMP&&!app.personal)fs.writeFileSync(path.join(process.env.DUMP,app.name.replace(/\W+/g,'_')+'.xml'),xml)
  }
  await adb.key(phone.serial,'beranda')
  fs.writeFileSync(path.join(__dirname,'real-screens.json'),JSON.stringify(out,null,1))
})().catch(e=>{console.error(e);process.exit(1)})
