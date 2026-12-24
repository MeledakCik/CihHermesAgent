// Boots the person's own Android virtual device without a window (read-only copy), runs the new phone functions on it
// through the real phone agent and adb, and shuts it down. Run by hand: node scripts/exercise-virtual-phone.cjs
const v=require('../electron/virtual-devices.cjs'),adbTools=require('../electron/adb.cjs'),phone=require('../electron/phone-agent.cjs')
;(async()=>{
  const status=await v.androidStatus()
  if(!status.avds.length)throw Error(status.reason)
  const sdk=v.findSdk(),t0=Date.now()
  const {serial,child}=await v.startAndroid(status.avds[0],{sdk})
  console.log('booted',serial,Math.round((Date.now()-t0)/1000)+'s')
  const results=[]
  try{
    const adb=adbTools.createAdb({file:sdk.adb})
    await adb.shell(serial,'input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard',{}).catch(()=>{})
    const ctx={adb,serial,name:'HP virtual',signal:AbortSignal.timeout(900000),valid:()=>true,task:'buka pengaturan wifi',emit(){},ask:async()=>true,activity(){}}
    const hands=phone.createHands(ctx)
    const step=async(id,args,check)=>{const out=await hands.perform(id,args).catch(e=>'ERR '+e.message);const ok=check(out);results.push([id+' '+JSON.stringify(args),ok]);console.log(ok?'OK ':'BAD',id,JSON.stringify(args),'→',out.split('\n')[0].slice(0,140))}
    await step('hp.lihat',{},o=>/Aplikasi:/.test(o))
    await step('hp.pengaturan',{halaman:'wifi'},o=>/Wi-Fi dibuka/.test(o))
    const focus=String(await adb.shell(serial,'dumpsys window | grep -E "mCurrentFocus"',{}))
    results.push(['wifi page in front',/settings/i.test(focus)]);console.log('focus',focus.trim().slice(0,140))
    await step('hp.pengaturan',{halaman:'bluetooth'},o=>/Bluetooth dibuka/.test(o))
    await step('hp.tombol',{nama:'notifikasi'},o=>/dijalankan/.test(o))
    await step('hp.tombol',{nama:'tutup_panel'},o=>/dijalankan/.test(o))
    await step('hp.tombol',{nama:'volume_naik'},o=>/dijalankan/.test(o))
    await step('hp.tautan',{jenis:'telepon',isi:'0812 3456 7890'},o=>/dibuka/.test(o))
    const dial=String(await adb.shell(serial,'dumpsys window | grep -E "mCurrentFocus"',{}))
    results.push(['dialer shows the number, no call',/dialer|DialtactsActivity|contacts/i.test(dial)]);console.log('focus',dial.trim().slice(0,140))
    await step('hp.tautan',{jenis:'web',isi:'https://example.com'},o=>/dibuka/.test(o))
    await step('hp.tombol',{nama:'beranda'},o=>/dijalankan/.test(o))
  }finally{
    await v.stopAndroid(serial,{sdk}).catch(()=>{})
    setTimeout(()=>child.kill(),5000).unref()
  }
  const bad=results.filter(r=>!r[1])
  console.log(bad.length?'GAGAL: '+bad.map(r=>r[0]).join('; '):'Lolos semua ('+results.length+')')
  process.exitCode=bad.length?1:0
})().catch(e=>{console.error(e.message);process.exitCode=1})
