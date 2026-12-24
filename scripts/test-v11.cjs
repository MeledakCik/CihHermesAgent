const test=require('node:test')
const assert=require('node:assert/strict')
const os=require('node:os')
const path=require('node:path')
const fs=require('node:fs/promises')
const {EventEmitter}=require('node:events')
const {PassThrough}=require('node:stream')
const {execFileSync}=require('node:child_process')
const {createVoice,createWakeListener,FILES,TOTAL,SMALL}=require('../electron/voice.cjs')

const temp=()=>fs.mkdtemp(path.join(os.tmpdir(),'cik-voice-'))
function body(size){return (async function*(){yield new Uint8Array(size)})()}

test('the model download is pinned to Hugging Face and rejects a file that does not match its hash',async()=>{
  const root=await temp()
  const seen=[]
  const voice=createVoice({root,fetcher:async url=>{seen.push(url);const name=url.split('/resolve/')[1].split('/').slice(1).join('/');const file=FILES.find(f=>f.name===name);return {ok:true,status:200,url,body:body(file.size)}}})
  const result=await voice.fetchModel()
  assert.equal(result.model,'missing')
  assert.match(result.error,/rusak atau tidak cocok/)
  assert.ok(seen[0].startsWith('https://huggingface.co/onnx-community/whisper-base/resolve/27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c/'))
  await assert.rejects(fs.access(voice.folder))
  const moved=createVoice({root,fetcher:async()=>({ok:true,status:200,url:'https://evil.example/x',body:body(1)})})
  assert.match((await moved.fetchModel()).error,/alamat yang tidak dikenal/)
  assert.equal(voice.state().size,TOTAL)
})

test('the app only serves the listed model files, and only once they are all present',async()=>{
  const root=await temp()
  const voice=createVoice({root})
  const get=async url=>(await voice.serve({url})).status
  assert.equal(await get('cikvoice://models/whisper-base/config.json'),404)
  for(const file of FILES){const target=path.join(voice.folder,file.name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,Buffer.alloc(file.size))}
  assert.equal(voice.state().model,'ready')
  assert.equal(await get('cikvoice://models/whisper-base/config.json'),200)
  assert.equal(await get('cikvoice://models/whisper-base/onnx/encoder_model.onnx'),200)
  for(const bad of ['cikvoice://models/whisper-base/../settings.secure','cikvoice://models/whisper-base/%2e%2e/x','cikvoice://other/whisper-base/config.json','cikvoice://models/other/config.json'])assert.equal(await get(bad),404,bad)
  const response=await voice.serve({url:'cikvoice://models/whisper-base/config.json'})
  assert.equal(response.headers.get('Access-Control-Allow-Origin'),'*')
  await voice.removeModel()
  assert.equal(voice.state().model,'missing')
})

test('the more accurate model is optional, pinned, served on its own path, and removable alone',async()=>{
  const root=await temp()
  const seen=[]
  const voice=createVoice({root,fetcher:async url=>{seen.push(url);return {ok:true,status:200,url,body:body(1)}}})
  assert.equal(voice.state().recognizer,'whisper-base')
  assert.match((await voice.fetchModel('akurat')).accurate.error,/tidak sesuai|rusak/)
  assert.ok(seen[0].startsWith('https://huggingface.co/onnx-community/whisper-small/resolve/36050c46d777d46dc4b5f43f6d90574fc38f8732/'))
  const get=async url=>(await voice.serve({url})).status
  for(const file of FILES){const target=path.join(voice.folder,file.name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,Buffer.alloc(file.size))}
  assert.equal(await get('cikvoice://models/whisper-small/config.json'),404)
  const small=path.join(root,'voice','whisper-small-'+SMALL.revision.slice(0,12))
  for(const file of SMALL.files){const target=path.join(small,file.name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,Buffer.alloc(file.size))}
  assert.equal(voice.state().accurate.ready,true)
  assert.equal(voice.state().recognizer,'whisper-small')
  assert.equal(await get('cikvoice://models/whisper-small/onnx/encoder_model_quantized.onnx'),200)
  assert.equal(await get('cikvoice://models/whisper-small/onnx/encoder_model.onnx'),404)
  assert.equal(await get('cikvoice://models/whisper-small/%2e%2e/%2e%2e/settings.secure'),404)
  await voice.removeModel('akurat')
  assert.equal(voice.state().recognizer,'whisper-base')
  assert.equal(voice.state().model,'ready')
})

test('answers are read with Windows voices through stdin, without markdown or links',async()=>{
  const runs=[]
  const powershell=script=>{
    const child=Object.assign(new EventEmitter(),{stdin:new PassThrough(),stdout:new PassThrough(),exitCode:null,kill(){this.exitCode=1;this.emit('close',1)}})
    let input=''
    child.stdin.on('data',c=>{input+=c})
    child.stdin.on('end',()=>{runs.push({script,input});setImmediate(()=>{child.exitCode=0;child.emit('close',0)})})
    return child
  }
  const voice=createVoice({root:await temp(),powershell})
  assert.equal(await voice.speak('**Halo**, lihat [dokumen](https://contoh.id/a) dan `npm test`.\n```js\nrahasia()\n```'),true)
  assert.equal(runs[0].input,'Halo, lihat dokumen dan npm test.')
  assert.doesNotMatch(runs[0].script,/Halo/)
  assert.match(runs[0].script,/SoundPlayer/)
  assert.equal(await voice.speak('   '),false)
})

test('the wake word helper reacts to the phrase only',{skip:process.platform!=='win32'},()=>{
  const exe=path.join(__dirname,'../electron/native/CikListen.exe')
  const say=phrase=>execFileSync(exe,['emulate',phrase],{encoding:'utf8',windowsHide:true}).trim()
  assert.equal(say('hey chick'),'wake')
  assert.equal(say('hi chick'),'wake')
  assert.equal(say('what is the weather'),'none')
  assert.equal(say('check this out'),'none')
})

test('a missing helper reports that the wake word is not available instead of crashing',()=>{
  const states=[]
  const wake=createWakeListener({exe:path.join(os.tmpdir(),'nope.exe'),onWake:()=>{},onState:s=>states.push(s.wake)})
  wake.start()
  assert.deepEqual(states,['unsupported'])
  wake.stop()
  assert.equal(wake.active(),false)
})
