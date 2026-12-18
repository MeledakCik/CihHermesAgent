// Opt in with --live-local. Real GGUF, temporary userData and workspace. No real account is required.
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {randomBytes}=require('node:crypto')
let calls=0
const tools=[]
function prepare(root){
  const data=process.env.CIKHARMES_BRAIN_ROOT
  assert.ok(data&&path.isAbsolute(data),'Point CIKHARMES_BRAIN_ROOT to the local model data directory.')
  const local=require(path.join(root,'local-brain.cjs')),create=local.createLocalBrain
  local.createLocalBrain=options=>{
    const instance=create({...options,root:data,graphics:false})
    assert.ok(instance.ready(),'Download the local model before starting this test.')
    const use=instance.use.bind(instance)
    instance.use=(fn,signal)=>use(config=>{calls++;return fn(config)},signal)
    console.log('Local model:',instance.state().name)
    return instance
  }
  const toolkit=require(path.join(root,'toolkit.cjs')),execute=toolkit.call
  toolkit.call=async(id,args,ctx)=>{
    tools.push(id)
    assert.ok(['file.read','file.list','skill.daftar','file.find'].includes(id),'unexpected tool: '+id)
    return execute(id,args,ctx)
  }
}
async function run({js,send,first}){
  const marker='melati-'+randomBytes(3).toString('hex')
  const dest=path.join(first,'skills',marker)
  fs.mkdirSync(dest,{recursive:true})
  fs.writeFileSync(path.join(dest,'SKILL.md'),'---\nname: '+marker+'\ndescription: Pemeriksa jadwal rapat.\n---\nUji lokal.\n')
  await js('window.hermes.saveSettings({provider:"auto",cikMode:"base",autoFallback:false,workspaceAccess:true,mode:"agent"})')
  const guide=await send('gimana cara tutup paksa aplikasi di laptop Windows? Jawab pendek aja.')
  assert.ok(calls>0,'expected the real model to answer')
  assert.deepEqual(tools,[])
  console.log('Panduan:',guide.slice(0,190))
  assert.match(guide,/task manager|pengelola tugas|ctrl|end task/i)
  const before=calls
  const reply=await send('Skill apa aja yang kamu punya?')
  console.log('Katalog:',reply.slice(0,180),'model calls',calls,'tools',tools)
  assert.ok(calls>before)
  assert.deepEqual(tools,['skill.daftar'])
  assert.match(reply,/19 skill di paket aktif/)
  const seeded=fs.readdirSync(path.join(first,'.agents','skills')).filter(id=>fs.existsSync(path.join(first,'.agents','skills',id,'SKILL.md')))
  assert.ok(reply.includes((seeded.length+1)+' skill di proyek'))
  for(const id of seeded)assert.ok(reply.split('\n').includes(id))
  console.log('Matched',seeded.length,'default project skills and the random marker')
  assert.match(reply,/mcp-workspace/)
  assert.ok(reply.toLowerCase().includes(marker),'model did not return the actual workspace skill')
  const n=calls
  const draft=await send('Bikinin draf pesan izin telat rapat karena hujan, jangan dikirim ya.')
  console.log('Draf:',draft.slice(0,160))
  assert.ok(calls>n)
  assert.match(draft,/hujan/i)
  assert.deepEqual(tools,['skill.daftar'])
  console.log('PASS: real model answered a how-to, found a fresh random skill and drafted without sending.')
}
module.exports={prepare,run}
