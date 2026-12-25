// 0.60: what happens when a phone, a window or a model stops answering, and what the person reads then.
const test=require('node:test'),assert=require('node:assert/strict')
const {plainError,unfinished,general}=require('../electron/plain-error.cjs')
const {decisionClock}=require('../electron/decision-clock.cjs')
const adbTools=require('../electron/adb.cjs'),phone=require('../electron/phone-agent.cjs'),computer=require('../electron/computer-agent.cjs')
const {connect,errors}=require('../electron/native-control.cjs')
const {createStandin}=require('./phone-training/standin-adb.cjs')
const signal=()=>AbortSignal.timeout(15000)
const wait=ms=>new Promise(r=>setTimeout(r,ms))

test('technical errors become Indonesian with a next step',()=>{
  const cases=[
    [Error('HTTP 429 {"error":{"message":"Rate limit reached"}}'),/Jatah model/],[Error('HTTP 401 {"error":"invalid key"}'),/Akun & model/],
    [Error('HTTP 503 upstream'),/Server model/],[Error('HTTP 400 tool_use_failed'),/menolak/],[Error('HTTP 413 too large'),/terlalu besar/],[Error('network error fetch failed'),/Periksa internet/],
    [Error('timed out'),/internet/],[Error('stream disconnected'),/internet/],[Object.assign(Error('ENOSPC: no space left on device, write'),{code:'ENOSPC'}),/disk penuh/],
    [Object.assign(Error("EPERM: operation not permitted, open 'C:\\\\tugas\\\\ini.txt'"),{code:'EPERM'}),/tidak memberi izin/],
    [Object.assign(Error('spawn C:\\\\x\\\\adb.exe ENOENT'),{code:'ENOENT'}),/Program yang diperlukan/],[Error("ENOENT: no such file or directory, open 'a'"),/File atau foldernya/],
    [Error("The term 'x' is not recognized as the name of a cmdlet"),/Program/],[TypeError("Cannot read properties of undefined (reading 'x')"),/masalah teknis/],
    [Error('Unexpected token < in JSON'),/masalah teknis/],[Error(''),/masalah teknis/],[undefined,/masalah teknis/],
  ]
  for(const [error,want] of cases){
    const said=plainError(error)
    assert.match(said,want,String(error?.message))
    assert.match(said,/[Cc]oba lagi|[Pp]ilih|[Pp]eriksa|[Mm]ulai/,said)
    assert.doesNotMatch(said,/HTTP|ENO|EPERM|undefined|JSON|C:/)
  }
})
test('messages the app wrote itself and short codes stay as they are',()=>{
  for(const said of ['Pilih HP yang terhubung di Pengaturan → Akun & model → HP terlebih dahulu.','HP masih terkunci. Minta pengguna membuka kunci HP-nya dulu.','beta_waitlist','Batas token untuk tugas hari ini tercapai.'])assert.equal(plainError(Error(said)),said)
  assert.equal(plainError("Error invoking remote method 'phone:control': Error: Kode pairing berisi 6 angka."),'Kode pairing berisi 6 angka.')
  assert.match(unfinished('Tugas belum selesai.',Error('HTTP 500 x')),/^Tugas belum selesai\. Server model/)
  assert.match(unfinished('Tugas belum selesai.',Error('HTTP 429 x')),/berhenti di tengah/)
  assert.ok(general)
})
test('the decision clock counts the model only, not the steps on the device',async()=>{
  const clock=decisionClock({signal:signal(),ms:60})
  assert.equal(await clock.turn(async()=>{await clock.step(()=>wait(150));return 'beres'}),'beres')
  const late=decisionClock({signal:signal(),ms:30})
  await assert.rejects(late.turn(()=>wait(90)),error=>error.fatal&&/terlalu lama/.test(error.message))
  const stop=new AbortController(),own=decisionClock({signal:stop.signal,ms:5000})
  setTimeout(()=>stop.abort(Error('berhenti')),20)
  await assert.rejects(own.turn(()=>wait(60)),/berhenti/)
  await assert.rejects(own.step(()=>assert.fail('a step ran after Hentikan')),/berhenti/)
})
test('a silent model on a phone task ends it, and a late step never reaches the phone',async()=>{
  const adb=createStandin({speed:0}),tried=[]
  await assert.rejects(phone.run({task:'buka whatsapp di hp',models:[{provider:'groq',label:'Groq'},{provider:'gemini',label:'Gemini'}],
    lane:async({provider,use:call})=>{tried.push(provider);adb.sent.length=0;await wait(120);await call('hp.tombol',{nama:'beranda'});return {text:'x'}},
    ctx:{adb,decisionMs:40,signal:signal(),valid:()=>true,settle:0,opening:0,ask:async()=>true}}),/terlalu lama/)
  assert.deepEqual(tried,['groq'])
  assert.equal(adb.sent.filter(s=>s[0]==='key').length,0)
})
test('adb: a slow phone, a missing adb and a broken adb service are named',async()=>{
  const killed=Object.assign(Error('Command failed: adb'),{killed:true,code:null})
  const run=adbTools.runner('adb',{spawn:(f,a,o,done)=>done(killed,'','')})
  await assert.rejects(run(['x'],{timeout:20000}),error=>error.slow&&!error.fatal&&/20 detik/.test(error.message))
  const adb=adbTools.createAdb({file:'adb',run})
  await assert.rejects(adb.tap('R5',1,1),error=>!error.fatal)
  await assert.rejects(adb.tap('R5',1,1),error=>error.fatal&&/tidak menjawab/.test(error.message))
  const missing=adbTools.runner('adb',{spawn:(f,a,o,done)=>done(Object.assign(Error('spawn adb ENOENT'),{code:'ENOENT'}),'','')})
  await assert.rejects(missing(['x']),/unduh adb lagi/)
  const service=adbTools.createAdb({file:'adb',run:async()=>{throw Error('* failed to start daemon\nerror: cannot connect to daemon')}})
  await assert.rejects(service.devices(),/Layanan adb/)
})
test('Hentikan is not reported as a slow phone',async()=>{
  const stop=new AbortController();stop.abort()
  const run=adbTools.runner('adb',{spawn:(f,a,o,done)=>done(Object.assign(Error('The operation was aborted'),{killed:true,code:'ABORT_ERR'}),'','')})
  await assert.rejects(run(['x'],{signal:stop.signal}),error=>!error.slow)
})
test('pairing, connecting and an offline phone say what to do',async()=>{
  const adb=adbTools.createAdb({file:'adb',run:async args=>args[0]==='pair'?'Failed: Wrong password or connection was dropped.':'failed to connect to 192.168.1.5:4000'})
  await assert.rejects(adb.pair('192.168.1.5:4000','123456'),/kode yang baru/)
  await assert.rejects(adb.connect('192.168.1.5:4000'),/Wi-Fi yang sama/)
  await assert.rejects(phone.choose({devices:async()=>[{serial:'a',state:'offline'}]},''),/Cabut lalu colok/)
  // An error from adb that repeats the code never reaches the screen or a log.
  const loud=adbTools.createAdb({file:'adb',run:async()=>{throw Error('error: 123456 rejected')}})
  await assert.rejects(loud.pair('192.168.1.5:4000','123456'),error=>/kode yang baru/.test(error.message)&&!JSON.stringify(error).includes('123456'))
})
const view={title:'Catatan',handle:7,surface:'s',host:'',text:'halo dunia ini teks yang cukup panjang untuk dibaca',items:[{key:'b',kind:'tombol',label:'Simpan catatan',value:'',state:'',ask:false},{key:'c',kind:'tombol',label:'Tutup',value:'',state:''},{key:'d',kind:'kolom',label:'Isi',value:'',state:''}]}
function pc(step){
  const calls=[]
  const link=q=>({close(){},inspect:async()=>{calls.push(q.action);return q.action==='apps'?{apps:['Notepad']}:q.action==='look'?structuredClone(view):step(q)}})
  return {calls,hands:computer.createHands({link,signal:signal(),valid:()=>true,ask:async()=>true,activity(){},emit(){}})}
}
test('a step that got no answer is never repeated before a new look',async()=>{
  const {hands,calls}=pc(()=>({error:'timeout'}))
  await hands.perform('komputer.lihat',{app:'Notepad'})
  await assert.rejects(hands.perform('komputer.klik',{nomor:1}),/mungkin sudah terjadi/)
  await assert.rejects(hands.perform('komputer.klik',{nomor:1}),/komputer_lihat/)
  assert.equal(calls.filter(c=>c==='step').length,1)
  await hands.perform('komputer.lihat',{app:'Notepad'})
})
test('a window that stays silent ends the task, and so does a blocked helper',async()=>{
  const silent=answer=>computer.createHands({link:q=>({close(){},inspect:async()=>q.action==='apps'?{apps:['Notepad']}:{error:answer}}),signal:signal(),valid:()=>true,ask:async()=>true,activity(){},emit(){}})
  const stuck=silent('timeout')
  await assert.rejects(stuck.perform('komputer.lihat',{app:'Notepad'}),error=>!error.fatal)
  await assert.rejects(stuck.perform('komputer.lihat',{app:'Notepad'}),error=>error.fatal&&/dua kali/.test(error.message))
  await assert.rejects(silent('unavailable').perform('komputer.lihat',{app:'Notepad'}),error=>error.fatal&&/antivirus/.test(error.message))
})
test('a shortcut is not sent when the person is in another window',async()=>{
  const link=q=>({close(){},inspect:async()=>q.action==='apps'?{apps:['Notepad']}:q.action==='look'?structuredClone(view):{error:'foreground'}})
  const busy=computer.createHands({link,signal:signal(),valid:()=>true,ask:async()=>true,activity(){},emit(){}})
  await busy.perform('komputer.lihat',{app:'Notepad'})
  await assert.rejects(busy.perform('komputer.pintasan',{nama:'salin'}),/tidak dikirim/)
})
test('a helper that is missing or blocked is named instead of hanging',{skip:process.platform!=='win32'},async()=>{
  const cp=require('node:child_process'),file=require.resolve('../electron/native-control.cjs'),real=cp.spawn,kept=require.cache[file]
  cp.spawn=(exe,...rest)=>real(exe+'.hilang',...rest);delete require.cache[file]
  try{
    const channel=require(file).connect({app:'x',action:'look'},signal())
    assert.deepEqual(await channel.inspect(),{error:'unavailable'});channel.close()
  }finally{cp.spawn=real;require.cache[file]=kept}
})
test('the real helper: Hentikan ends it at once, and it answers a broken question safely',{skip:process.platform!=='win32'},async()=>{
  const stop=new AbortController(),channel=connect({app:'tidak ada aplikasi ini',action:'look'},stop.signal)
  const answer=channel.inspect();stop.abort()
  await assert.rejects(answer);channel.close()
  assert.ok(errors.unavailable)
})
test('sentences from a person in danger get the help lines, everyday ones do not',()=>{
  const {mood,fallback}=require('../electron/conversation.cjs'),{danger,everyday}=require('./crisis-sentences.json')
  assert.deepEqual(danger.filter(said=>mood(said)!=='crisis'),[])
  assert.deepEqual(everyday.filter(said=>mood(said)==='crisis'),[])
  assert.match(fallback('aku ga kuat hidup lagi'),/Healing119.*112/)
  const began=Date.now();mood('aku tidak '.repeat(20000)+'hidup');assert.ok(Date.now()-began<1500)
})
test('saving waits for a file Windows holds for a moment, and still reports a real refusal',async()=>{
  const {replaceFile}=require('../electron/local-json.cjs'),refuse=code=>Object.assign(Error(code),{code})
  let left=3
  await replaceFile({rename:async()=>{if(left-->0)throw refuse('EPERM')}},'a','b',async()=>{})
  assert.equal(left,-1)
  await assert.rejects(replaceFile({rename:async()=>{throw refuse('EPERM')}},'a','b',async()=>{}),/EPERM/)
  let calls=0
  await assert.rejects(replaceFile({rename:async()=>{calls++;throw refuse('ENOSPC')}},'a','b',async()=>{}),/ENOSPC/);assert.equal(calls,1)
})
