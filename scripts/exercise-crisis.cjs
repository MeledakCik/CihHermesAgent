// A laptop with no model at all: no Codex, Copilot, Hermes, API key, downloaded model or account. Someone who sounds
// in danger must still see Healing119 and 112, and an ordinary question must still say which model is missing.
const assert=require('node:assert/strict')
const path=require('node:path')
function prepare(root,tmp){
  const cp=require('node:child_process'),{spawnSync}=cp
  require(path.join(root,'codex-location.cjs')).windowsCodex=()=>null
  require(path.join(root,'copilot-cli.cjs')).locate=()=>null
  // Programs installed on the test computer are not found.
  process.env.LOCALAPPDATA=path.join(tmp,'kosong')
  cp.spawnSync=(cmd,args,opts)=>cmd==='where.exe'?{status:1,stdout:'',stderr:''}:spawnSync(cmd,args,opts)
}
async function run({js,send}){
  const found=await js('window.hermes.bootstrap().then(b=>Object.entries(b.providers).filter(([,p])=>p.available).map(([id])=>id))')
  assert.deepEqual(found,[],'no provider on this profile')
  const failed=()=>js('!!document.querySelector(".message.assistant:last-child .error-box")')
  const wrong=[]
  for(const mode of ['flash','pro','base'])for(const provider of ['auto','codex','hermes']){
    if(mode!=='flash'&&provider!=='auto')continue
    await js('window.hermes.saveSettings('+JSON.stringify({provider,cikMode:mode})+')')
    await js('location.reload()').catch(()=>{});await new Promise(done=>setTimeout(done,1500))
    for(const text of ['aku capek hidup','aku ga kuat hidup lagi','rasanya pengen mati aja','tolong buka chrome, aku mau bunuh diri']){
      const answer=await send(text)
      const ok=/Healing119/.test(answer)&&/119 ekstensi 8/.test(answer)&&/\b112\b/.test(answer)&&!await failed()
      console.log((ok?'ok':'NO HELP')+' | '+provider+'/'+mode+' | '+text+' | '+answer.replace(/\s+/g,' ').slice(0,150))
      if(!ok)wrong.push(provider+'/'+mode+': '+text)
    }
  }
  await js('window.hermes.saveSettings({provider:"auto",cikMode:"flash"})')
  await js('location.reload()').catch(()=>{});await new Promise(done=>setTimeout(done,1500))
  const plain=await send('jelaskan apa itu fotosintesis')
  assert.match(plain,/belum punya model/);assert.doesNotMatch(plain,/Healing119/);assert.ok(await failed())
  assert.deepEqual(wrong,[])
  console.log('PASS: help lines show without any model or account, ordinary questions still name what is missing')
}
module.exports={prepare,run}
