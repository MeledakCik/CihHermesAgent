const path=require('node:path')
const fs=require('node:fs/promises')
const fsSync=require('node:fs')
const {createHash}=require('node:crypto')
const {spawn}=require('node:child_process')
const readline=require('node:readline')

// Speech stays on this PC: Whisper runs in the app window, speaking and the wake word use Windows' own engines.
// The only network use is the one-time model download from Hugging Face, pinned to one revision and checked by hash.
const MODEL='whisper-base'
const REPO='onnx-community/whisper-base'
const REVISION='27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c'
const FILES=[
  {name:'config.json',size:2243,git:'ce7faf5d5e56e82d4800e55f524582a525639ff7'},
  {name:'generation_config.json',size:3832,git:'a57cdbf036979f80bb7ff092a0fee6256a81d329'},
  {name:'preprocessor_config.json',size:339,git:'91876762a536a746d268353c5cba57286e76b058'},
  {name:'tokenizer.json',size:2480466,git:'1e95340ff836fad1b5932e800fb7b8c5e6d78a74'},
  {name:'tokenizer_config.json',size:282682,git:'25be523be5ac50a7671a77f55acba082459d6314'},
  {name:'onnx/encoder_model.onnx',size:82468078,sha256:'a9f3b752833b49e880dec91ee5b6d936112be7c3ea07c221024ba493439f46fe'},
  {name:'onnx/decoder_model_merged_quantized.onnx',size:53693315,sha256:'fa3ef9902734ce5ae6f9ef2bdb2ba9a6c4b5785b09f4f420ce036573dc9d090b'},
]
const TOTAL=FILES.reduce((sum,file)=>sum+file.size,0)
const HOSTS=/^(?:huggingface\.co|[a-z0-9-]+\.huggingface\.co|[a-z0-9.-]+\.hf\.co)$/i

function digest(file,bytes){
  if(file.sha256)return createHash('sha256').update(bytes).digest('hex')===file.sha256
  return createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===file.git
}

function createVoice({root,notify=()=>{},fetcher=globalThis.fetch,powershell,listener}){
  const folder=path.join(root,'voice',MODEL+'-'+REVISION.slice(0,12))
  let download=null,progress=0,failure=''
  const ready=()=>FILES.every(file=>{try{return fsSync.statSync(path.join(folder,file.name)).size===file.size}catch{return false}})
  const state=()=>({model:ready()?'ready':download?'downloading':'missing',progress:download?progress:ready()?1:0,size:TOTAL,error:failure})
  async function fetchFile(file,done){
    const url='https://huggingface.co/'+REPO+'/resolve/'+REVISION+'/'+file.name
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
      progress=(done+got)/TOTAL
      notify(state())
    }
    const bytes=Buffer.concat(parts)
    if(bytes.length!==file.size||!digest(file,bytes))throw Error('File model rusak atau tidak cocok. Coba unduh lagi.')
    return bytes
  }
  function fetchModel(){
    if(ready())return Promise.resolve(state())
    if(download)return download
    failure='';progress=0
    download=(async()=>{
      const staging=folder+'.part'
      await fs.rm(staging,{recursive:true,force:true})
      let done=0
      for(const file of FILES){
        const target=path.join(staging,file.name)
        await fs.mkdir(path.dirname(target),{recursive:true})
        await fs.writeFile(target,await fetchFile(file,done))
        done+=file.size
      }
      await fs.rm(folder,{recursive:true,force:true})
      await fs.rename(staging,folder)
    })().catch(error=>{failure=error instanceof Error?error.message:'Unduhan model gagal.'}).finally(()=>{download=null;notify(state())}).then(state)
    notify(state())
    return download
  }
  async function removeModel(){
    if(download)throw Error('Tunggu unduhan selesai dulu.')
    await fs.rm(path.join(root,'voice'),{recursive:true,force:true})
    failure=''
    notify(state())
    return state()
  }
  // cikvoice://models/whisper-base/<file> serves only the files listed above, read-only.
  async function serve(request){
    const url=new URL(request.url)
    const name=decodeURIComponent(url.pathname).replace(/^\/+/,'')
    const file=url.hostname==='models'&&name.startsWith(MODEL+'/')&&FILES.find(item=>item.name===name.slice(MODEL.length+1))
    const headers={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'}
    if(!file||!ready())return new Response('',{status:404,headers})
    const bytes=await fs.readFile(path.join(folder,file.name))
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

module.exports={createVoice,createWakeListener,FILES,TOTAL,MODEL,REVISION}
