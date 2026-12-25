const path=require('node:path')
const fs=require('node:fs')
const {spawn,spawnSync}=require('node:child_process')
const {stripVTControlCharacters}=require('node:util')
const {terminalEnv}=require('./project-terminal.cjs')
const {preview}=require('./workspace-tools.cjs')
const {hasKey}=require('./redact.cjs')

const choices={test:['test','test:unit','test:all'],check:['check','typecheck','lint'],build:['build'],lint:['lint'],typecheck:['typecheck'],'test:unit':['test:unit'],'test:all':['test:all']}
function terminalIntent(text){
  const clean=text.trim().replace(/^(?:(?:coba|tolong|jalankan|run|terminal|cli)[: ]+\s*)+/i,'').replace(/[.!?]$/,'').toLowerCase()
  const match=/^npm (?:run )?(test(?::unit|:all)?|build|check|lint|typecheck)$/.exec(clean)
  if(match)return {name:match[1],explicit:true}
  const task=/^(uji|tes|test|build|periksa|cek|lint|typecheck) (?:proyek|project)(?: ini)?$/.exec(clean)
  if(task)return {name:({uji:'test',tes:'test',periksa:'check',cek:'check'})[task[1]]||task[1]}
  return null
}
// The lines inside a private key carry no name, only 64 characters of base64. A plain hex checksum is fine.
const keyBody=line=>/^\s*(?:[A-Za-z\d+/]{64}|MI[A-Za-z\d+/]{40,})={0,2}\s*$/.test(line)&&!/^\s*[a-f\d]{64}\s*$/i.test(line)
function cleanLine(text){
  if(text.length>12000)return '[baris panjang dipotong]'
  const stripped=stripVTControlCharacters(text.slice(0,12000))
  if(/\b(?:database_url|direct_url|postgres_url|redis_url|aws_access_key_id|aws_secret_access_key|cik_training_key)\b|(?:libsql|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/\S+@/i.test(stripped))return '[baris sensitif disamarkan]'
  if(/password|passwd|api[_ -]?key|auth[_ -]?token|secret|bearer |cookie|private key|authorization:|https?:\/\/\S+@|\bsk-(?=[\w-]*\d)[\w-]{12,}|gh[pousr]_\w{10,}|eyJ[\w-]{16,}\./i.test(stripped)||hasKey(stripped)||keyBody(stripped))return '[baris sensitif disamarkan]'
  // oxlint-disable-next-line no-control-regex
  return stripped.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').slice(0,1500)
}
function diagnostic(log){
  if(/EADDRINUSE/i.test(log))return 'Port sedang dipakai. Periksa server yang sudah berjalan sebelum mencoba lagi.'
  if(/MODULE_NOT_FOUND|Cannot find (?:module|package)|not recognized as an internal|command not found/i.test(log))return 'Ada dependensi atau CLI yang belum ditemukan. Periksa package.json dan instalasi proyek.'
  if(/TS\d{4}\b/.test(log))return 'TypeScript menemukan kesalahan. Periksa lokasi pertama yang ditandai TS di terminal.'
  if(/EPERM|EACCES/i.test(log))return 'Akses file ditolak. Periksa izin dan file yang masih terbuka.'
  if(/ENOTFOUND|ETIMEDOUT|ECONNREFUSED/.test(log))return 'Koneksi gagal. Periksa jaringan atau layanan yang dibutuhkan proyek.'
  return 'Periksa keluaran terakhir di terminal agent. Skrip yang gagal tidak dijalankan ulang otomatis.'
}
function describeScript(scripts,key){
  return ['pre'+key,key,'post'+key].filter(k=>typeof scripts[k]==='string').map(k=>{
    const clean=cleanLine(scripts[k])
    if(clean!==scripts[k])throw Error('Skrip terlalu panjang atau memuat data sensitif. Tinjau package.json secara langsung.')
    return k+'  '+clean
  }).join('\n')
}
async function plan(folder,task,rank){
  let manifest
  try{manifest=await preview(folder,'package.json')}catch{throw Error('Pilih folder proyek yang berisi package.json.')}
  let scripts
  try{scripts=JSON.parse(manifest).scripts}catch{throw Error('package.json tidak dapat dibaca. Periksa JSON atau ukuran file.')}
  const candidates=choices[task.name].filter(k=>typeof scripts?.[k]==='string'&&scripts[k].trim())
  if(!candidates.length)throw Error('Skrip '+task.name+' tidak tersedia. Ketik “daftar skrip” untuk memeriksa proyek ini.')
  const ranked=await rank(candidates)
  const key=task.explicit&&candidates.includes(task.name)?task.name:ranked[0]
  if(!candidates.includes(key))throw Error('Pilihan skrip tidak valid.')
  const command='npm run '+key
  const detail=describeScript(scripts,key)
  return {command,key,detail,manifest,alternate:key!==task.name}
}
function resolveNpm(){
  const dirs=[process.env.ProgramFiles&&path.join(process.env.ProgramFiles,'nodejs'),...(process.env.PATH||'').split(';')]
  for(const dir of dirs){
    if(!dir||!/^[a-z]:[\\/]/i.test(dir))continue
    const node=path.join(dir,'node.exe'),cli=path.join(dir,'node_modules','npm','bin','npm-cli.js')
    if(fs.existsSync(node)&&fs.existsSync(cli))return {node,cli}
  }
  throw Error('Instalasi Node.js dengan npm belum ditemukan di Windows.')
}
// Runs one npm script, or one command the person approved. The environment is an allowlist, so no key is inherited.
function execute({folder,key,command,args,signal,emit,timeout}){
  signal.throwIfAborted()
  if(!command){
    const {node,cli}=resolveNpm()
    command=node;args=[cli,'run',key]
  }
  return new Promise((resolve,reject)=>{
    const base=Object.fromEntries(Object.entries(terminalEnv(process.env)).filter(([key])=>
      /^(?:Path|SystemRoot|ComSpec|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|HOMEDRIVE|HOMEPATH|ProgramFiles(?:\(x86\))?|ProgramData|PATHEXT|OS|windir|NUMBER_OF_PROCESSORS|PROCESSOR_ARCHITECTURE|USERNAME)$/i.test(key)))
    const child=spawn(command,args,{shell:false,cwd:folder,windowsHide:true,stdio:['ignore','pipe','pipe'],
      env:{...base,NO_COLOR:'1',CI:'true',npm_config_update_notifier:'false'}})
    let timedOut=false,log='',pending='',total=0
    const flush=()=>{
      if(!pending)return
      emit(pending)
      pending=''
    }
    const line=text=>{
      const value=cleanLine(text)+'\n'
      log=(log+value).slice(-12000)
      if(total<192000)pending+=value
      else if(total>=192000&&total-value.length<192000)pending+='… batas tampilan tercapai\n'
      total+=value.length
    }
    for(const stream of [child.stdout,child.stderr]){
      let buffer='',discard=false
      stream.setEncoding('utf8')
      stream.on('data',data=>{
        const rows=(buffer+data).split(/\r\n?|\n/)
        buffer=rows.pop()
        if(discard){
          if(!rows.length){buffer='';return}
          rows.shift()
          discard=false
        }
        for(const row of rows)line(row)
        if(buffer.length>12000){line('[baris panjang dipotong]');buffer='';discard=true}
      })
      stream.on('end',()=>{if(buffer)line(buffer)})
    }
    const interval=setInterval(flush,90)
    const kill=()=>{
      if(!child.pid||child.exitCode!==null||child.signalCode!==null)return
      const result=spawnSync(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:3000})
      if(result.status!==0)child.kill()
    }
    const timer=setTimeout(()=>{timedOut=true;kill()},timeout)
    signal.addEventListener('abort',kill,{once:true})
    let failed=false
    child.once('error',()=>{failed=true})
    child.once('close',code=>{
      clearInterval(interval);clearTimeout(timer)
      signal.removeEventListener('abort',kill)
      flush()
      if(signal.aborted)return reject(signal.reason)
      if(failed)return reject(Error('Windows tidak bisa menjalankan perintah di folder ini.'))
      if(timedOut)return reject(Error('Batas waktu terminal tercapai. Proses dihentikan.'))
      resolve({code,advice:code===0?'':diagnostic(log)})
    })
  })
}
async function runTask(task,{folder,agent,signal,activity,ask,update,learning,outcome,timeout,smart,trace}){
  const selected=await plan(folder,task,options=>learning.rank(options))
  const {command,key,alternate,manifest,detail}=selected
  if(!agent)return 'Mode Rencana · '+command+' tersedia. Pilih mode Agent untuk menjalankannya.'
  signal.throwIfAborted()
  if(alternate)activity('Alternatif tersedia · '+command,'agent')
  const accepted=await ask({kind:'terminal',title:command,info:'Windows lokal · '+folder+'\nSkrip proyek bisa mengubah file dan mengakses jaringan.',detail,button:'Jalankan sekali'})
  if(!accepted)return 'Eksekusi dibatalkan. Tidak ada skrip yang dijalankan.'
  const deadline=Date.now()+timeout
  let recent=''
  async function run(name){
    signal.throwIfAborted()
    if(await preview(folder,'package.json')!==manifest)throw Error('Skrip proyek telah berubah. Periksa ulang sebelum menjalankan.')
    signal.throwIfAborted()
    if(Date.now()>=deadline)throw Error('Batas waktu terminal tercapai.')
    const title='npm run '+name
    activity(title,'terminal')
    recent=''
    const finish=trace?.start('terminal',title,undefined,'npm')
    if(!finish)update({kind:'terminal',title,info:'Berjalan di Windows',log:''})
    let result
    try{
      result=await execute({folder,key:name,signal,timeout:deadline-Date.now(),emit:append=>{
        recent=(recent+append).slice(-12000)
        if(finish)finish('running',{log:recent})
        else update({append})
      }})
    }catch(error){
      if(finish)finish(signal.aborted?'stopped':'failed',{log:recent})
      else update({info:'Dihentikan'})
      if(!signal.aborted)await outcome(name,false)
      throw error
    }
    const ok=result.code===0
    if(finish)finish(ok?'ok':'failed',{log:recent,code:result.code})
    else update({info:ok?'Selesai · kode 0':'Gagal · kode '+result.code})
    await outcome(name,ok)
    return result
  }
  function verify(name,result){
    if(result.code!==0)throw Error('npm run '+name+' berhenti dengan kode '+result.code+'. '+result.advice)
  }
  const result=await run(key)
  const scripts=JSON.parse(manifest).scripts
  if(smart&&key==='lint'&&result.code===1&&typeof scripts['lint:fix']==='string'&&scripts['lint:fix'].trim()){
    activity('Lint gagal · tersedia skrip perbaikan','terminal')
    const action=await ask({kind:'terminal',title:'Perbaiki lalu periksa ulang?',info:'npm run lint gagal. Skrip lint:fix dapat mengubah file di '+folder,
      detail:describeScript(scripts,'lint:fix')+'\n'+detail,button:'Perbaiki dan uji ulang',log:recent})
    if(action){
      verify('lint:fix',await run('lint:fix'))
      verify('lint',await run('lint'))
      return 'Skrip **lint:fix** selesai. Pemeriksaan ulang **npm run lint** lulus (kode 0).'
    }
    if(!trace)update({kind:'terminal',title:command,info:'Gagal · kode 1',log:recent})
  }
  verify(key,result)
  return '**'+command+'** berhasil dijalankan (kode 0).'
}
module.exports={execute,describeScript,runTask,terminalIntent,cleanLine,diagnostic,plan}
