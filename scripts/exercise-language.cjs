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
    const infer=instance.use.bind(instance)
    instance.use=async(fn,signal)=>{
      try{
        return await infer(config=>{calls++;return fn(config)},signal)
      }catch(error){console.error('Inference:',error.message.slice(0,140));throw error}
    }
    console.log('Local model:',instance.state().name)
    return instance
  }
  const toolkit=require(path.join(root,'toolkit.cjs')),execute=toolkit.call
  toolkit.call=async(id,args,ctx)=>{
    tools.push(id)
    assert.ok(['file.read','file.list','skill.daftar','file.find','chat.cari'].includes(id),'unexpected tool: '+id)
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
  assert.ok(calls>0,'expected the real model to answer: '+guide.slice(0,140))
  assert.deepEqual(tools,[])
  console.log('Panduan:',guide.slice(0,190))
  assert.match(guide,/task manager|pengelola tugas|ctrl|end task/i)
  const before=calls
  const reply=await send('Coba kasih tau aku skill apa yang kamu miliki.')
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
  const draft=await send('Bikinin draf chat WA buat izin telat rapat karena hujan dong.')
  console.log('Draf:',draft.slice(0,160))
  assert.ok(calls>n)
  assert.match(draft,/hujan/i)
  assert.deepEqual(tools,['skill.daftar'])
  const after=calls
  const size=await send('Bisa tolong kecilin tampilan Word?')
  assert.match(size,/zoom.*jendela.*taskbar/i)
  const unsure=await send('iya')
  assert.match(unsure,/zoom.*jendela.*taskbar/i)
  const guideZoom=await send('zoom aja')
  assert.match(guideZoom,/isi di Word.*Zoom/i)
  const volume=await send('suara laptopku terlalu keras')
  assert.match(volume,/Mau saya kecilkan/i)
  const unclear=await send('tutup yang tadi')
  assert.match(unclear,/Belum ada tindakan/i)
  const chat=await send('tolong cari chat lama di WhatsApp tentang magang')
  assert.match(chat,/HP atau di aplikasi desktop/i)
  const close=await send('Coba tekan tombol Alt+F4 pada jendela yang macet.')
  assert.match(close,/Belum ada aplikasi yang saya tutup/i)
  assert.equal(calls,after,'clarifications must stay local')
  assert.deepEqual(tools,['skill.daftar'])
  const history=await send('cari chat lama kita tentang '+marker)
  assert.match(history,/pesan cocok/i)
  assert.ok(history.includes(marker))
  assert.match(history,/Cik Hermes/i)
  assert.deepEqual(tools,['skill.daftar','chat.cari'])
  assert.equal(calls,after)
  console.log('PASS: Qwen guide, real catalog and WA draft. Seven ambiguous turns stayed local. Random marker found in chat history.')
}
module.exports={prepare,run}
