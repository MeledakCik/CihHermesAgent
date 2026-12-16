// The terminal pipe: only the right key gets in, a card waits for its own answer, and stopping it ends every connection.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net')
const {createHmac}=require('node:crypto')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-tui-'))
process.env.CIKHERMES_TUI_FILE=path.join(dir,'tui.json')
const {startTuiBridge}=require('../electron/tui-bridge.cjs')
test.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
const until=async check=>{for(let i=0;i<200;i++){const v=check();if(v)return v;await new Promise(r=>setTimeout(r,20))}throw Error('timeout')}
async function connect(found,key=found.key){
  const socket=net.createConnection(found.pipe),seen=[];let buffer='',closed=false
  socket.setEncoding('utf8').on('error',()=>{}).on('close',()=>{closed=true})
  socket.on('data',chunk=>{buffer+=chunk;let at;while((at=buffer.indexOf('\n'))>=0){const row=JSON.parse(buffer.slice(0,at));buffer=buffer.slice(at+1);seen.push(row)
    if(row.hello)socket.write(JSON.stringify({auth:createHmac('sha256',key).update(row.nonce).digest('hex')})+'\n')}})
  await until(()=>closed||seen.some(r=>r.ready))
  return {socket,seen,closed:()=>closed,send:row=>socket.write(JSON.stringify(row)+'\n')}
}
test('terminal access checks the key, waits for the card and closes fully',{timeout:20_000},async()=>{
  const answers=[],chat=(request,{onEvent,onAsk})=>{let end;const done=new Promise(r=>{end=r})
    void (async()=>{await null;onEvent({id:'run',type:'operation',data:{token:'kartu'}});answers.push(await onAsk({token:'kartu'}));end()})()
    return {id:'run',done,cancel:()=>true}}
  const bridge=startTuiBridge({version:'1',chat,status:()=>({ok:1}),conversations:{},jobs:()=>[]})
  const found=await until(()=>fs.existsSync(process.env.CIKHERMES_TUI_FILE)&&JSON.parse(fs.readFileSync(process.env.CIKHERMES_TUI_FILE,'utf8')))
  const wrong=await connect(found,'salah')
  assert.equal(wrong.closed(),true);assert.equal(wrong.seen.some(r=>r.ready),false)
  const one=await connect(found)
  one.send({id:'a',method:'status'})
  assert.deepEqual((await until(()=>one.seen.find(r=>r.id==='a'))).result,{ok:1})
  one.send({id:'b',method:'chat.start',params:{prompt:'halo'}})
  await until(()=>one.seen.find(r=>r.id==='b'))
  one.send({id:'c',method:'chat.decide',params:{id:'run',token:'lain',allow:true}})
  assert.equal((await until(()=>one.seen.find(r=>r.id==='c'))).result,false)
  assert.deepEqual(answers,[])
  one.send({id:'d',method:'chat.decide',params:{id:'run',token:'kartu',allow:true}})
  await until(()=>answers.length);assert.deepEqual(answers,[true])
  one.send({id:'e',method:'chat.start',params:{prompt:'lagi'}})
  await until(()=>one.seen.find(r=>r.id==='e'))
  bridge.stop()
  await until(()=>one.closed()&&answers.length===2)
  assert.deepEqual(answers,[true,false]);assert.equal(fs.existsSync(process.env.CIKHERMES_TUI_FILE),false)
})
