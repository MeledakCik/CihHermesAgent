// Interactive Windows smoke. Only our randomly named fixture is eligible for a step.
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path')
const {once}=require('node:events'),{spawn}=require('node:child_process')
const {randomBytes}=require('node:crypto')
const assert=require('node:assert/strict')
const {connect}=require('../electron/native-control.cjs')
const {createHands}=require('../electron/computer-agent.cjs')
async function smoke(){
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cik-device-'))
  const name='FormCik'+randomBytes(5).toString('hex')
  const file=path.join(folder,name+'.exe')
  await fs.copyFile(path.join(__dirname,'../electron/native/CikPractice.exe'),file)
  const child=spawn(file,[],{cwd:folder,stdio:['ignore','pipe','ignore']})
  const signal=AbortSignal.timeout(35000)
  let last,report=''
  const link=(query,signal)=>{
    if(query.action==='apps')return {inspect:async()=>({apps:[name]}),close(){}}
    assert.equal(query.app,name)
    const channel=connect(query,signal)
    return {...channel,inspect:async()=>{
      const view=await channel.inspect()
      if(query.action==='look'&&view.items)last=view
      return view
    }}
  }
  try{
    child.stdout.on('data',chunk=>{report+=chunk})
    await once(child.stdout,'data',{signal})
    assert.match(report,/ready/)
    const hands=createHands({link,signal,task:'Isi Catatan lalu klik Periksa',valid:()=>true,
      activity(){},emit(){},ask:async()=>true,open:async()=>false})
    const number=(text,label)=>{
      const n=Number(new RegExp('\\[(\\d+)\\] [^\\n]*?'+label).exec(text)?.[1])
      assert.ok(n,'Missing control '+label)
      return n
    }
    const view=await hands.perform('komputer.lihat',{app:name})
    assert.ok(last.surface&&last.handle)
    const button=last.items.find(i=>i.label==='Periksa')
    const old=link({app:name,action:'step',op:'klik',key:button.key,label:button.label,expectedState:button.state,
      hwnd:last.handle,surface:'expired'},signal)
    try{assert.equal((await old.inspect()).error,'changed')}finally{old.close()}
    await hands.perform('komputer.ketik',{nomor:number(view,'Catatan'),teks:'Latihan CikHarmes 20'})
    const now=await hands.perform('komputer.lihat',{app:name})
    assert.match(now,/Latihan CikHarmes 20/)
    await hands.perform('komputer.klik',{nomor:number(now,'Periksa')})
    assert.match(report,/pass/)
    assert.doesNotMatch(report,/failed/)
    console.log('PASS: Windows rejected stale target, typed into Catatan and verified one click')
  }finally{
    if(child.exitCode===null){const done=once(child,'exit');child.kill();await done}
    await fs.rm(folder,{recursive:true,force:true,maxRetries:4,retryDelay:150})
  }
}
smoke().catch(e=>{console.error(e);process.exitCode=1})
