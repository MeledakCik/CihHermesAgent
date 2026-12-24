const path=require('node:path')
const fs=require('node:fs/promises')
const fsSync=require('node:fs')
const {createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const readline=require('node:readline')

// Speech stays on this PC: Whisper runs in the app window, speaking and the wake word use Windows' own engines.
// The only network use is the one-time model download from Hugging Face, pinned to one revision and checked by hash.
const BASE={model:'whisper-base',repo:'onnx-community/whisper-base',revision:'27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',files:[
  {name:'config.json',size:2243,git:'ce7faf5d5e56e82d4800e55f524582a525639ff7'},
  {name:'generation_config.json',size:3832,git:'a57cdbf036979f80bb7ff092a0fee6256a81d329'},
  {name:'preprocessor_config.json',size:339,git:'91876762a536a746d268353c5cba57286e76b058'},
  {name:'tokenizer.json',size:2480466,git:'1e95340ff836fad1b5932e800fb7b8c5e6d78a74'},
  {name:'tokenizer_config.json',size:282682,git:'25be523be5ac50a7671a77f55acba082459d6314'},
  {name:'onnx/encoder_model.onnx',size:82468078,sha256:'a9f3b752833b49e880dec91ee5b6d936112be7c3ea07c221024ba493439f46fe'},
  {name:'onnx/decoder_model_merged_quantized.onnx',size:53693315,sha256:'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b'},
]}
// Optional, more accurate for Indonesian: on 15 new spoken sentences the word error fell from 36% (base) to 14%,
// at about twice the time per sentence. Both halves are 8-bit, so it stays near 250 MB.
const SMALL={model:'whisper-small',repo:'onnx-community/whisper-small',revision:'36050c46d777d46dc4b5f43f6d90574fc38f8732',files:[
  {name:'config.json',size:2227,git:'b0447377b1ade057f991a6a0870d2a91de762f7f'},
  {name:'generation_config.json',size:3893,git:'703dc78ee83e87fca3ace72170253cdfe4cd2d13'},
  {name:'preprocessor_config.json',size:339,git:'91876762a536a746d268353c5cba57286e76b058'},
  {name:'tokenizer.json',size:2480466,git:'1e95340ff836fad1b5932e800fb7b8c5e6d78a74'},
  {name:'tokenizer_config.json',size:282683,git:'d13b786c04765fb1a06492b53587752cd67665ea'},
  {name:'onnx/encoder_model_quantized.onnx',size:92326160,sha256:'a43a83f3c5361cd591cfa7c36f14b43cf7cb22f47a415cc14a8d557be800fa92'},
  {name:'onnx/decoder_model_merged_quantized.onnx',size:156750845,sha256:'ec07c3cbb64172c39791e26ee870a65ac22b458c36722bfe2776b3dbf741e0c9'},
]}
for(const item of [BASE,SMALL])item.total=item.files.reduce((sum,file)=>sum+file.size,0)
const MODEL=BASE.model,REVISION=BASE.revision,FILES=BASE.files,TOTAL=BASE.total
const HOSTS=/^(?:huggingface\.co|[a-z0-9-]+\.huggingface\.co|[a-z0-9.-]+\.hf\.co)$/i

function digest(file,bytes){
  if(file.sha256)return createHash('sha256').update(bytes).digest('hex')===file.sha256
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===file.git
}

function createVoice({root,notify=()=>{},fetcher=globalThis.fetch,powershell,listener}){
  const folder=path.join(root,'voice',MODEL+'-'+REVISION.slice(0,12))
  const where=item=>path.join(root,'voice',item.model+'-'+item.revision.slice(0,12))
  const jobs={base:{item:BASE,download:null,progress:0,failure:''},akurat:{item:SMALL,download:null,progress:0,failure:''}}
  const has=item=>item.files.every(file=>{try{return fsSync.statSync(path.join(where(item),file.name)).size===file.size}catch{return false}})
  const ready=()=>has(BASE)
  const part=job=>({ready:has(job.item),downloading:!!job.download,progress:job.download?job.progress:has(job.item)?1:0,size:job.item.total,error:job.failure})
  const state=()=>{const job=jobs.base,accurate=part(jobs.akurat)
    return {model:ready()?'ready':job.download?'downloading':'missing',progress:job.download?job.progress:ready()?1:0,size:TOTAL,error:job.failure,
      accurate,recognizer:accurate.ready?SMALL.model:BASE.model}}
  async function fetchFile(job,file,done){
    const {item}=job
    const url='https://huggingface.co/'+item.repo+'/resolve/'+item.revision+'/'+file.name
    const response=await fetcher(url,{redirect:'follow'})
    const final=new URL(response.url||url)
    if(final.protocol!=='https:'||!HOSTS.test(final.hostname))throw Error('Unduhan dialihkan ke alamat yang tidak dikenal.')
    if(!response.ok||!response.body)throw Error('Server model menjawab '+response.status+'.')
    const parts=[]
    let got=0
    for await(const chunk of response.body){
      got+=chunk.length
      if(got>file.size)throw Error('Ukuran file model tidak sesuai.')
      parts.push(Buffer.from(chunk))
      job.progress=(done+got)/item.total
      notify(state())
    }
    const bytes=Buffer.concat(parts)
    if(bytes.length!==file.size||!digest(file,bytes))throw Error('File model rusak atau tidak cocok. Coba unduh lagi.')
    return bytes
  }
  // which: 'base' (needed for voice at all) or 'akurat' (the optional, more accurate model).
  function fetchModel(which='base'){
    const job=jobs[which==='akurat'?'akurat':'base']
    if(has(job.item))return Promise.resolve(state())
    if(job.download)return job.download
    job.failure='';job.progress=0
    job.download=(async()=>{
      const target=where(job.item),staging=target+'.part'
      await fs.rm(staging,{recursive:true,force:true})
      let done=0
      for(const file of job.item.files){
        const out=path.join(staging,file.name)
        await fs.mkdir(path.dirname(out),{recursive:true})
        await fs.writeFile(out,await fetchFile(job,file,done))
        done+=file.size
      }
      await fs.rm(target,{recursive:true,force:true})
      await fs.rename(staging,target)
    })().catch(error=>{job.failure=error instanceof Error?error.message:'Unduhan model gagal.'}).finally(()=>{job.download=null;notify(state())}).then(state)
    notify(state())
    return job.download
  }
  // 'akurat' removes only the optional model; anything else removes every voice model.
  async function removeModel(which){
    if(jobs.base.download||jobs.akurat.download)throw Error('Tunggu unduhan selesai dulu.')
    await fs.rm(which==='akurat'?where(SMALL):path.join(root,'voice'),{recursive:true,force:true})
    jobs.base.failure='';jobs.akurat.failure=''
    notify(state())
    return state()
  }
  // cikvoice://models/<whisper-base|whisper-small>/<file> serves only the files listed above, read-only.
  async function serve(request){
    const url=new URL(request.url)
    const name=decodeURIComponent(url.pathname).replace(/^\/+/,'')
    const item=url.hostname==='models'?[BASE,SMALL].find(entry=>name.startsWith(entry.model+'/')):null
    const file=item&&item.files.find(entry=>entry.name===name.slice(item.model.length+1))
    const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}
    if(!file||!has(item))return new Response('',{status:404,headers})
    const bytes=await fs.readFile(path.join(where(item),file.name))
    return new Response(bytes,{status:200,headers:{...headers,'Content-Type':file.name.endsWith('.json')?'application/json':'application/octet-stream'}})
  }
  // Speaking: Windows' own voices through a short PowerShell process. Text goes in on stdin, never as an argument.
  let speaker=null
  function speakScript(){
    return `$ErrorActionPreference='Stop'
$text=[Console]::In.ReadToEnd()
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTask=([System.WindowsRuntimeSystemExtensions].GetMethods()|?{$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'})[0]
function Wait($op,[type]$t){$task=$asTask.MakeGenericMethod($t).Invoke($null,@($op));$task.Wait(-1)|Out-Null;$task.Result}
[Windows.Media.SpeechSynthesis.SpeechSynthesizer,Windows.Media.SpeechSynthesis,ContentType=WindowsRuntime]|Out-Null
[Windows.Storage.Streams.DataReader,Windows.Storage.Streams,ContentType=WindowsRuntime]|Out-Null
$synth=New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$voice=[Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices|?{$_.Language -like 'id*'}|Select-Object -First 1
if($voice){$synth.Voice=$voice}
if($text.Length -eq 0){ if($voice){'id'}else{'none'}; exit 0 }
$stream=Wait ($synth.SynthesizeTextToStreamAsync($text)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$reader=New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
$size=[uint32]$stream.Size
Wait ($reader.LoadAsync($size)) ([uint32])|Out-Null
$bytes=New-Object byte[] $size
$reader.ReadBytes($bytes)
$player=New-Object System.Media.SoundPlayer(New-Object System.IO.MemoryStream(,$bytes))
$player.PlaySync()`
  }
  function runSpeaker(text){
    const child=(powershell||defaultPowershell)(speakScript())
    child.stdin.end(text,'utf8')
    return child
  }
  function stop(){
    const child=speaker
    speaker=null
    if(child&&child.exitCode===null)child.kill()
  }
  function speak(text){
    const clean=String(text||'').replace(/```[\s\S]*?```/g,' ').replace(/`([^`]+)`/g,'$1').replace(/\*\*|__|[*_#>]/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'tautan').replace(/\s+/g,' ').trim().slice(0,1500)
    stop()
    if(!clean)return Promise.resolve(false)
    const child=runSpeaker(clean)
    speaker=child
    return new Promise(resolve=>child.on('close',code=>{if(speaker===child)speaker=null;resolve(code===0)}))
  }
  function indonesianVoice(){
    return new Promise(resolve=>{
      const child=runSpeaker('')
      let out=''
      child.stdout.on('data',chunk=>{out+=chunk})
      child.on('close',()=>resolve(out.trim()==='id'))
      child.on('error',()=>resolve(false))
    })
  }
  return {state,fetchModel,removeModel,serve,speak,stop,indonesianVoice,wake:listener,folder}
}

function defaultPowershell(script){
  return spawn(path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'),
    ['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-Command',script],{windowsHide:true,stdio:['pipe','pipe','ignore']})
}

// Wake word: Windows' offline recognizer listens only for the phrase. Nothing is recorded or kept.
function createWakeListener({exe,onWake,onState=()=>{}}){
  let child=null,wanted=false,restarts=0
  function start(){
    wanted=true
    if(child)return
    if(!fsSync.existsSync(exe)){onState({wake:'unsupported'});return}
    const proc=spawn(exe,['listen',String(process.pid)],{windowsHide:true,stdio:['ignore','pipe','ignore']})
    child=proc
    readline.createInterface({input:proc.stdout}).on('line',line=>{
      if(line==='ready'){restarts=0;onState({wake:'listening'})}
      else if(line==='unsupported'||line==='no-microphone'){wanted=false;onState({wake:line})}
      else if(line==='wake')onWake()
    })
    proc.on('close',()=>{
      if(child===proc)child=null
      if(!wanted)return
      if(++restarts>3)return onState({wake:'failed'})
      setTimeout(()=>{if(wanted)start()},2000*restarts).unref?.()
    })
  }
  function stop(){
    wanted=false
    if(child&&child.exitCode===null)child.kill()
    child=null
    onState({wake:'off'})
  }
  return {start,stop,active:()=>Boolean(child)}
}

module.exports={createVoice,createWakeListener,FILES,TOTAL,MODEL,REVISION,SMALL}
