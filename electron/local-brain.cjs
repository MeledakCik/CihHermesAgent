// A small language model on this laptop: the last resort when no cloud model can answer. It is downloaded only when
// the person asks for it. The engine is llama.cpp from its official GitHub releases, the model comes from Hugging
// Face, and both are pinned and checked by hash. The server listens on 127.0.0.1 only and asks for a random key.
const path=require('node:path')
const fs=require('node:fs/promises')
const fsSync=require('node:fs')
const net=require('node:net')
const os=require('node:os')
const {createHash,randomBytes}=require('node:crypto')
const {spawn}=require('node:child_process')
const {once}=require('node:events')

const ENGINE={name:'llama-b13335',file:'engine.zip',size:0,sha256:'fa8d292503cb37e6962828649550eeef45418c5ebb31a8503a1fef11199174cf',
  url:'https://github.com/ggml-org/llama.cpp/releases/download/b13335/llama-b13335-bin-win-vulkan-x64.zip'}
const MODEL={name:'Qwen3.5 4B',file:'Qwen3.5-4B-Q4_K_M.gguf',size:2740937888,sha256:'00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4',
  url:'https://huggingface.co/unsloth/Qwen3.5-4B-GGUF/resolve/e87f176479d0855a907a41277aca2f8ee7a09523/Qwen3.5-4B-Q4_K_M.gguf'}
// A smaller model for a laptop with little free memory, for example while a game runs. Downloaded only when asked.
const LIGHT={name:'Qwen3.5 2B',file:'Qwen3.5-2B-Q4_K_M.gguf',size:1280835840,sha256:'aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223',
  url:'https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/f6d5376be1edb4d416d56da11e5397a961aca8ae/Qwen3.5-2B-Q4_K_M.gguf'}
const HOSTS=/^(?:github\.com|[a-z0-9-]+\.githubusercontent\.com|huggingface\.co|[a-z0-9-]+\.huggingface\.co|[a-z0-9.-]+\.hf\.co)$/i
const IDLE=10*60000
const room=out=>new Promise(resolve=>{const go=()=>{out.off('drain',go);out.off('close',go);resolve()};out.once('drain',go);out.once('close',go)})
const freePort=()=>new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const {port}=server.address();server.close(()=>resolve(port))})})

function createLocalBrain({root,notify=()=>{},request=globalThis.fetch,engine=ENGINE,model=MODEL,light=LIGHT,launch=spawn,idle=IDLE,patience=90000,free=os.freemem,graphics=true,space=fs.statfs}){
  const folder=path.join(root,'local-brain'),engineDir=path.join(folder,engine.name)
  const exe=path.join(engineDir,'llama-server.exe'),weights=path.join(folder,model.file)
  let download=null,controller,progress=0,failure='',running=null,timer,users=0,loading=model,active=null
  // The finished names exist only after the hash was checked.
  const has=item=>{try{return fsSync.existsSync(exe)&&fsSync.statSync(path.join(folder,item.file)).size===item.size}catch{return false}}
  const ready=()=>has(model)||has(light)
  const need=item=>item.size*1.4
  const state=()=>({state:download?'downloading':ready()?'ready':'missing',progress,size:model.size+30_000_000,name:has(model)||!has(light)?model.name:light.name,error:failure,
    full:has(model),light:{name:light.name,ready:has(light),size:light.size+30_000_000,downloading:!!download&&loading===light,needs:Math.ceil(need(light)/1e9)},needs:Math.ceil(need(model)/1e9)})
  // A disk that fills up halfway hurts the whole laptop, so half a gigabyte always stays free.
  async function checkSpace(remaining){
    const disk=await space(folder).catch(()=>null)
    if(disk&&disk.bavail*disk.bsize<remaining+512*1024*1024)
      throw Object.assign(Error('Ruang disk kurang. Unduhan ini masih perlu '+((remaining+512*1024*1024)/1e9).toLocaleString('id-ID',{maximumFractionDigits:1})+' GB kosong. Kosongkan sebagian disk, lalu lanjutkan unduhannya.'),{fatal:true})
  }
  async function fetchTo(item,target,onBytes){
    const part=target+'.part'
    for(let attempt=0;;attempt++){
      let have=await fs.stat(part).then(s=>s.size,()=>0)
      if(item.size&&have>item.size){await fs.rm(part,{force:true});have=0}
      if(item.size&&have===item.size)break
      await checkSpace(Math.max(0,item.size-have))
      // A connection that sends nothing for a minute is dropped and continued with a new one.
      const stall=new AbortController(),quiet=()=>setTimeout(()=>stall.abort(),60000),before=have
      let clock=quiet()
      try{
        const response=await request(item.url,{redirect:'follow',signal:AbortSignal.any([controller.signal,stall.signal]),headers:have?{range:'bytes='+have+'-'}:{}})
        const final=new URL(response.url||item.url)
        if(final.protocol!=='https:'||!HOSTS.test(final.hostname))throw Object.assign(Error('Unduhan dialihkan ke alamat yang tidak dikenal.'),{fatal:true})
        if(!response.ok||!response.body)throw Error('Server unduhan menjawab '+response.status+'.')
        if(have&&response.status!==206)have=0
        const out=fsSync.createWriteStream(part,{flags:have?'a':'w'})
        let broken
        out.on('error',error=>{broken=error})
        try{
          for await(const chunk of response.body){
            if(broken)throw Object.assign(broken,{fatal:true})
            have+=chunk.length;clearTimeout(clock);clock=quiet()
            if(item.size&&have>item.size)throw Error('Ukuran unduhan tidak sesuai.')
            if(!out.write(chunk))await room(out)
            onBytes(have)
          }
        }finally{if(!out.closed){out.end();await once(out,'close').catch(()=>{})}}
        if(!item.size||have===item.size)break
        throw Error('Unduhan terputus.')
      }catch(error){
        if(controller.signal.aborted)throw Error('Unduhan dihentikan. Nanti bisa dilanjutkan dari bagian terakhir.')
        if(have>before)attempt=0
        if(error.fatal||attempt>=8)throw Error(error.code==='ENOSPC'?'Ruang disk tidak cukup.':error.fatal?error.message:'Unduhan terputus. Coba lagi, nanti dilanjutkan dari bagian terakhir.')
        await new Promise(resolve=>setTimeout(resolve,Math.min(15000,1500*(attempt+1))))
      }finally{clearTimeout(clock)}
    }
    const hash=createHash('sha256')
    for await(const chunk of fsSync.createReadStream(part))hash.update(chunk)
    if(hash.digest('hex')!==item.sha256){await fs.rm(part,{force:true});throw Error('File yang diunduh tidak cocok dengan aslinya, jadi dibuang. Coba lagi.')}
    await fs.rename(part,target)
  }
  function fetchAll(which){
    const item=which==='ringan'?light:model
    if(has(item))return Promise.resolve(state())
    if(download)return download
    failure='';progress=0;controller=new AbortController();loading=item
    let told=0
    const step=bytes=>{progress=Math.min(1,bytes/item.size);if(Date.now()-told>400){told=Date.now();notify(state())}}
    download=(async()=>{
      await fs.mkdir(folder,{recursive:true})
      if(!fsSync.existsSync(exe)){
        const zip=path.join(folder,engine.file)
        await fetchTo(engine,zip,()=>{})
        const files=require('fflate').unzipSync(new Uint8Array(await fs.readFile(zip))),staging=engineDir+'.new'
        await fs.rm(staging,{recursive:true,force:true});await fs.mkdir(staging,{recursive:true})
        // Only the programs and libraries are kept, without folders from the archive.
        for(const [name,bytes] of Object.entries(files))if(/\.(?:exe|dll)$/i.test(name)&&(/\.dll$/i.test(name)||/llama-server\.exe$/i.test(name)))await fs.writeFile(path.join(staging,path.basename(name)),bytes)
        await fs.rm(engineDir,{recursive:true,force:true});await fs.rename(staging,engineDir);await fs.rm(zip,{force:true})
        if(!fsSync.existsSync(exe))throw Error('Mesin model tidak lengkap.')
      }
      if(!has(item))await fetchTo(item,path.join(folder,item.file),step)
    })().catch(error=>{failure=error.message||'Unduhan gagal.'}).finally(()=>{download=null;notify(state())}).then(state)
    notify(state())
    return download
  }
  function stop(){clearTimeout(timer);const old=running;running=null;old?.then(r=>r.child.kill()).catch(()=>{})}
  // The graphics driver can drop the model halfway, for example while a game starts. Every later answer would fail too.
  const lost=error=>/DeviceLost|vk::|decode\(\) failed|OutOfDeviceMemory/i.test(String(error?.message))
  async function boot(gpu,signal,item=model){
    const port=await freePort(),key=randomBytes(24).toString('hex')
    const child=launch(exe,['--model',path.join(folder,item.file),'--host','127.0.0.1','--port',String(port),'--ctx-size','8192','--parallel','1','--jinja','--reasoning-budget','0','--temp','0.1','--repeat-penalty','1.1','--n-gpu-layers',gpu?'99':'0'],
      {cwd:engineDir,windowsHide:true,stdio:'ignore',env:{...process.env,LLAMA_API_KEY:key}})
    let gone=false
    child.once('error',()=>{gone=true});child.once('exit',()=>{gone=true})
    const end=Date.now()+patience
    while(!gone&&Date.now()<end){
      if(signal?.aborted)break
      const ok=await request('http://127.0.0.1:'+port+'/health',{signal:AbortSignal.timeout(2000)}).then(r=>r.ok,()=>false)
      if(ok){const mine=running;child.once('exit',()=>{if(running===mine)running=null});return {child,base:'http://127.0.0.1:'+port+'/v1',key,model:'cik-lokal'}}
      await new Promise(resolve=>setTimeout(resolve,300))
    }
    child.kill()
    signal?.throwIfAborted()
    throw Error('Otak lokal belum bisa dijalankan di laptop ini.')
  }
  // Holds the server open while an answer is written. It stops after ten quiet minutes to give the memory back.
  async function use(task,signal){
    if(!ready())throw Error('Otak lokal belum diunduh.')
    // Starting it with too little memory would slow the whole laptop down.
    // The bigger model when there is room for it, otherwise the light one.
    let pick=active
    if(!running){
      const room=free()
      pick=has(model)&&room>=need(model)?model:has(light)&&room>=need(light)?light:null
      if(!pick){
        const gb=Math.round(room/1e8)/10
        if(!has(light))throw Error('RAM kosong kurang untuk otak lokal ('+gb+' GB, perlu sekitar '+Math.ceil(need(model)/1e9)+' GB). Unduh versi ringan di Pengaturan → Otak lokal (butuh sekitar '+Math.ceil(need(light)/1e9)+' GB), atau tutup game dan aplikasi berat.')
        throw Error('RAM kosong kurang untuk otak lokal, bahkan versi ringan ('+gb+' GB, perlu sekitar '+Math.ceil(need(light)/1e9)+' GB). Tutup beberapa aplikasi, lalu coba lagi.')
      }
    }
    users++;clearTimeout(timer)
    try{
      const start=()=>{active=pick;return (graphics?boot(true,signal,pick).catch(()=>{signal?.throwIfAborted();return boot(false,signal,pick)}):boot(false,signal,pick)).catch(error=>{running=null;throw error})}
      running??=start()
      const mine=await running
      try{return await task(mine)}
      catch(error){
        if(!graphics||!lost(error))throw error
        graphics=false
        mine.child.kill();running=null
        // Nothing was shown or done yet, so the same request can run again on the processor.
        if(error.text||error.count||signal?.aborted)throw error
        running=start()
        return await task(await running)
      }
    }finally{if(!--users){timer=setTimeout(stop,idle);timer.unref?.()}}
  }
  return {state,ready,download:fetchAll,use,stop,which:()=>active?.name||'',running:()=>!!running,
    cancel(){controller?.abort();return state()},
    async remove(){
      if(download){controller.abort();await download}
      stop();await new Promise(resolve=>setTimeout(resolve,600))
      await fs.rm(folder,{recursive:true,force:true,maxRetries:8,retryDelay:300});progress=0;failure='';notify(state());return state()
    }}
}
module.exports={createLocalBrain}
