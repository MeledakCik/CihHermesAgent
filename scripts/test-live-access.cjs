const {test}=require('node:test')
const assert=require('node:assert/strict')
const {EventEmitter}=require('node:events')
const path=require('node:path')
const {operator,routine,access,normalize,decide}=require('../electron/operator.cjs')
const preview=require('../electron/window-preview.cjs')
const view={handle:235,title:'Tests',items:[]}
const make=()=>{
  const sender=new EventEmitter(),ipc=new EventEmitter(),controller=new AbortController(),sent=[]
  sender.mainFrame={}
  sender.isDestroyed=()=>false
  sender.send=(...args)=>sent.push(args)
  return {sender,ipc,controller,sent,signal:controller.signal,id:'test',valid:()=>true}
}
test('full access is scoped to an interactive chat, the saved mode and project',()=>{
  const folder=path.resolve('.'),saved={mode:'full',workspacePath:folder}
  assert.deepEqual(access(saved,{mode:'full'},folder),{agent:true,full:true})
  for(const mode of ['agent','plan',null,'bogus']){
    assert.ok(!access(saved,{mode},folder).full)
    assert.ok(!access({...saved,mode},{mode:'full'},folder).full)
    assert.equal(access(saved,{mode},folder).agent,mode==='agent')
  }
  assert.equal(normalize('unexpected'),'plan')
  assert.equal(access(saved,{mode:'full'},path.join(folder,'elsewhere')).full,false)
  assert.equal(access(saved,{mode:'full',scheduled:true},folder).full,false)
  assert.equal(access(saved,{mode:'full'},folder,true).full,false)
})
test('only a trusted routine operation skips a card, mode change and cancellation revoke it',async()=>{
  const ctx=make()
  let valid=true
  const service=operator({...ctx,full:true,valid:()=>valid})
  const trusted={kind:'desktop',title:'Click',[routine]:true}
  assert.ok(await service.ask(trusted))
  assert.equal(ctx.sent.length,0)
  for(const card of [JSON.parse(JSON.stringify(trusted)),{routine:true,kind:'desktop',title:'Hapus data'}]){
    const pending=service.ask(card)
    const token=ctx.sent.at(-1)[1].data.token
    assert.ok(token)
    assert.ok(decide({sender:ctx.sender,senderFrame:ctx.sender.mainFrame},ctx.id,token,false))
    assert.equal(await pending,false)
  }
  valid=false
  await assert.rejects(service.ask(trusted),/berubah/)
  valid=true
  ctx.controller.abort()
  await assert.rejects(service.ask(trusted),{name:'AbortError'})
})
test('desktop preview matches only the approved handle, stops on abort and discards late frames',async()=>{
  const ctx=make()
  const event={sender:ctx.sender,senderFrame:ctx.sender.mainFrame}
  let resume,calls=0
  const images={getSources:async opts=>{
    assert.deepEqual(opts.types,['window'])
    calls++
    return new Promise(resolve=>{resume=resolve})
  }}
  const source={id:'window:235:0',name:'Tests',thumbnail:{isEmpty:()=>false,getSize:()=>({width:600,height:450}),toJPEG:()=>Buffer.from('ok')}}
  assert.equal(preview.matchSource([{...source,id:'screen:235:0'},{...source,id:'window:335:0'},{...source,name:'Other'}],view),undefined)
  assert.equal(preview.matchSource([source],view),source)
  const manager=preview.start({...ctx,images})
  manager.observe('Form',view)
  ctx.ipc.emit('chat:preview-watch',event,'other',true)
  ctx.ipc.emit('chat:preview-watch',{...event,senderFrame:{}},ctx.id,true)
  assert.equal(calls,0)
  ctx.ipc.emit('chat:preview-watch',event,ctx.id,true)
  assert.equal(calls,1)
  resume([source])
  await new Promise(setImmediate)
  assert.equal(ctx.sent.at(-1)[2].app,'Form')
  manager.observe('WhatsApp',view)
  assert.equal(ctx.sent.at(-1)[2],null)
  manager.observe('Form',{...view,items:[{kind:'sandi'}]})
  assert.equal(calls,1)
  manager.observe('Form',view)
  assert.equal(calls,2)
  ctx.controller.abort()
  resume([source])
  await new Promise(setImmediate)
  assert.equal(ctx.sent.at(-1)[2],null)
  assert.equal(ctx.ipc.listenerCount('chat:preview-watch'),0)
  assert.equal(ctx.sender.listenerCount('destroyed'),0)
})
