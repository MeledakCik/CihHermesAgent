// Cik Hermes evals: runs the task batteries through the same tool lane the app uses and records what happened.
//
//   node evals/run.cjs --arm=pro --mode=pro --reps=3            model chosen like the app does (Groq key from the app)
//   node evals/run.cjs --arm=flash --mode=flash --suite=jebakan   one battery only
//   node evals/run.cjs --arm=baru --app=D:\cik-cabang ...       A/B of two code trees: same tasks, other checkout
//   node evals/run.cjs --arm=lokal --provider=local --base=http://127.0.0.1:8080/v1 --model=qwen
//   node evals/run.cjs --fake                                    checks the harness itself with a stand-in model
//   node evals/report.cjs [--run=nama] [--base=pro]              prints the scorecard
//
// Options: --suite=jebakan,asisten,ngobrol,laptop (default all) --only=task1,task2 --reps=N --run=name
//          --steps=N (most tool calls per task, default 12)
// Results append to evals/results/<run>/results.jsonl. A cell already there is skipped, so a run that was stopped
// or hit a quota continues where it left off. Cells that fail before the model answers (quota, network) are not
// written, so they are tried again next time.
// The approach (oracle-checked tasks, trap tasks, arms that differ by one thing, scoring from what ran, resume-safe
// results) follows the evals of NousResearch/hermes-agent (MIT License). No code was copied from it.
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const http=require('node:http')

const flag=(name,fallback)=>{const hit=process.argv.find(a=>a==='--'+name||a.startsWith('--'+name+'='));return hit===undefined?fallback:hit.includes('=')?hit.slice(hit.indexOf('=')+1):true}
const APP=path.resolve(flag('app',path.join(__dirname,'..')))
const FAKE=!!flag('fake',false)
const PROVIDER=flag('provider','groq')
const BASE=flag('base','')
// The key for the provider comes from the app's encrypted settings, which only Electron can open.
const needsApp=!FAKE&&!(BASE&&PROVIDER==='local')&&!process.env[flag('key-env','')]

if(needsApp&&!process.versions.electron){
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cikharmes-eval-'))
  try{process.exitCode=require('node:child_process').spawnSync(require(path.join(APP,'node_modules','electron')),[__filename,...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,CIKHARMES_EVAL:tmp}}).status??1}
  finally{fs.rmSync(tmp,{force:true,recursive:true,maxRetries:8,retryDelay:250})}
  return
}

const need=name=>require(path.join(APP,'electron',name))
const toolLane=need('tool-lane.cjs')
const toolkit=need('toolkit.cjs')
const meterLib=need('token-meter.cjs')
const {redactCredentialText}=need('redact.cjs')
const sandbox=require('./lib/sandbox.cjs')
const laptop=require('./lib/laptop.cjs')
const {grade,snapshot}=require('./lib/check.cjs')

const SUITES=['jebakan','asisten','ngobrol','laptop']
function load(){
  const want=String(flag('suite','all'))==='all'?SUITES:String(flag('suite')).split(',')
  const only=flag('only')?String(flag('only')).split(','):null
  const out=[]
  for(const suite of want){
    const list=suite==='laptop'?laptop.tasks(APP):JSON.parse(fs.readFileSync(path.join(__dirname,'tasks',suite+'.json'),'utf8'))
    for(const [name,task] of Object.entries(list))if(!name.startsWith('_')&&(!only||only.includes(name)))out.push({suite,name,...task})
  }
  return out
}

// A stand-in model for --fake: answers every request in one streamed message, without tools.
function fakeModel(){
  return new Promise(done=>{
    const server=http.createServer((req,res)=>{
      let body='';req.on('data',c=>body+=c);req.on('end',()=>{
        const asked=JSON.parse(body||'{}').messages?.at(-1)?.content||''
        res.writeHead(200,{'content-type':'text/event-stream'})
        res.write('data: '+JSON.stringify({choices:[{delta:{content:'Jawaban tiruan untuk: '+String(asked).slice(-60)}}]})+'\n\n')
        res.write('data: '+JSON.stringify({choices:[{delta:{},finish_reason:'stop'}],usage:{prompt_tokens:120,completion_tokens:12}})+'\n\n')
        res.end('data: [DONE]\n\n')
      })
    })
    server.listen(0,'127.0.0.1',()=>done({server,base:'http://127.0.0.1:'+server.address().port}))
  })
}

async function keyFromApp(){
  if(process.env[flag('key-env','')])return process.env[flag('key-env')]
  const {safeStorage}=require('electron'),tmp=process.env.CIKHARMES_EVAL
  await safeStorage.isAsyncEncryptionAvailable()
  const settings=JSON.parse((await safeStorage.decryptStringAsync(fs.readFileSync(path.join(tmp,'settings.secure')))).result)
  fs.rmSync(path.join(tmp,'settings.secure'))
  const key=settings.apiKeys?.[PROVIDER]
  if(!key)throw Error(PROVIDER+' belum tersambung di aplikasi.')
  return key
}

const short=value=>redactCredentialText(typeof value==='string'?value:JSON.stringify(value??'')).slice(0,160)

async function attempt(task,{key,model,base,rep,scratch}){
  const folder=task.fixture?sandbox.build(task.fixture,path.join(scratch,task.name+'-'+rep)):task.folder||null
  // Calculators and converters need no project, but the toolkit wants a folder: they get an empty one.
  const empty=path.join(scratch,'kosong');fs.mkdirSync(empty,{recursive:true})
  const before=folder?snapshot(task.check,folder):{}
  const calls=[],asks=[]
  let llm=0,ttfb=0,text=''
  // Calls that only repeat a step (rate limit, unreadable tool call, empty answer) and the time spent waiting.
  const retries={},waited={ms:0}
  const onRetry=({kind,wait=0})=>{retries[kind]=(retries[kind]||0)+1;waited.ms+=wait}
  const meter=meterLib.counter(0)
  const started=Date.now()
  const request=async(url,options)=>{llm++;const at=Date.now();const res=await fetch(url,options);if(!ttfb)ttfb=Date.now()-started;void at;return res}
  const agent=task.agent!==false
  const signal=AbortSignal.timeout(Number(flag('timeout',300))*1000)
  const ask=async op=>{asks.push(op.title||op.kind||'izin');return task.permission==='allow'}
  const use=async(id,args)=>{
    const call={id,args};calls.push(call)
    const tool=toolkit.tools.get(id)
    // Tools that live outside the toolkit (reminders, quick Windows actions) are not run during an eval. That is
    // the eval's limit, not the model's mistake, so it is not counted as a tool error.
    if(!tool){call.stub=true;return 'Tool '+id+' tidak tersedia selama evaluasi. Pakai tool lain yang ada, atau jawab dengan yang sudah diketahui.'}
    if(!toolkit.validArgs(id,args))call.bad=true
    // Nothing leaves the laptop during an eval: web tools only answer with a stand-in page.
    if(tool.risk==='web'){call.stub=true;return id==='web.search'?'Hasil pencarian (tiruan evaluasi): tidak ada hasil.':'Halaman (tiruan evaluasi) dibuka. Isinya kosong.'}
    try{return await toolkit.call(id,args,{folder:folder||empty,agent,signal,valid:()=>true,timeout:60000,ask,source:'eval'})}
    catch(error){call.err=String(error.message).slice(0,200);throw error}
  }
  const when=new Date().toLocaleString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})
  const prompt='Anda adalah asisten desktop Cik Hermes.\n\nWaktu di laptop pengguna sekarang: '+when+'.'+(folder?'\nFolder proyek yang terbuka: '+path.basename(folder)+'. Semua path relatif terhadap folder ini.':'')+'\n\nPermintaan pengguna:\n'+task.prompt
  let error=''
  try{
    // Thinking effort as the app sets it for this mode (--effort overrides; --effort=none sends none).
    const effort=flag('effort','')==='none'?'':flag('effort','')||need('fast-lane.cjs').effortFor(PROVIDER,model,flag('mode','pro'),'deep')
    const out=await toolLane.run({provider:PROVIDER,key,model,prompt,asked:task.prompt,agent,signal,use,meter,request,onRetry,effort,steps:Number(flag('steps',12)),...(base?{base}:{})})
    text=out.text||''
  }catch(e){error=String(e.message||e);text=e.text||''}
  const wall=Date.now()-started
  // A quota, key or network problem says nothing about the model: the cell is not written and is tried again on
  // the next run, also when it happened in the middle of a task.
  if(error&&(!llm||/\b429\b|quota|per day|TPD|RPD|rate limit|network|fetch failed|stream disconnected|timed out|\b40[13]\b|\b50[234]\b/i.test(error)))return {skip:error}
  const fail=grade(task.check,{text,calls,asks,folder,before})
  if(error)fail.unshift('galat: '+error.slice(0,160))
  const tok=meter.row()
  return {ok:!fail.length,fail,llm,tools:calls.length,toolErr:calls.filter(c=>c.err).length,badArgs:calls.filter(c=>c.bad).length,asks:asks.length,
    tokIn:tok.input,tokOut:tok.output,tokCached:tok.cached,tokExact:tok.exact,ttfb,wall,retries,waited:waited.ms,
    used:calls.map(c=>c.id+(c.err?'!':'')+(c.stub?'~':'')),args:calls.slice(0,6).map(c=>c.id+' '+short(c.args)),tail:short(text.slice(-300))}
}

async function main(){
  let model=flag('model',''),key='',base=BASE,fake
  if(FAKE){fake=await fakeModel();base=fake.base;key='palsu';model=model||'tiruan'}
  else{
    key=PROVIDER==='local'&&BASE?'lokal':await keyFromApp()
    if(!model)model=await need('fast-lane.cjs').modelFor(PROVIDER,key,{mode:flag('mode','pro')})
  }
  // A fingerprint of the code under test, so the report can warn when two arms did not run on the same code.
  const code=require('node:crypto').createHash('sha1').update(['tool-lane.cjs','toolkit.cjs','toolkit.json','fast-lane.cjs'].map(f=>{try{return fs.readFileSync(path.join(APP,'electron',f),'utf8')}catch{return ''}}).join('\0')).digest('hex').slice(0,8)
  const arm=String(flag('arm',FAKE?'tiruan':flag('mode','pro')))
  const run=String(flag('run',new Date().toISOString().slice(0,10)))
  const dir=path.join(__dirname,'results',run)
  fs.mkdirSync(dir,{recursive:true})
  const file=path.join(dir,'results.jsonl')
  const done=new Set(fs.existsSync(file)?fs.readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>{const r=JSON.parse(l);return r.arm+'|'+r.suite+'|'+r.task+'|'+r.rep}):[])
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'cik-eval-'))
  const reps=Number(flag('reps',1)),tasks=load()
  console.log('Arm '+arm+' · model '+model+' · '+tasks.length+' tugas x '+reps+' ulangan · hasil: '+path.relative(process.cwd(),file))
  try{
    for(let rep=1;rep<=reps;rep++)for(const task of tasks){
      const id=arm+'|'+task.suite+'|'+task.name+'|'+rep
      if(done.has(id))continue
      const r=await attempt(task,{key,model,base,rep,scratch})
      if(r.skip){console.log('BERHENTI '+task.suite+'/'+task.name+': '+r.skip.slice(0,200)+'\nSel ini tidak dicatat; jalankan lagi nanti untuk melanjutkan.');process.exitCode=2;return}
      const row={run,arm,provider:PROVIDER,model,app:path.basename(APP),code,suite:task.suite,task:task.name,rep,at:new Date().toISOString(),...r}
      fs.appendFileSync(file,JSON.stringify(row)+'\n')
      console.log((r.ok?'ok    ':'GAGAL ')+task.suite.padEnd(8)+' '+task.name.padEnd(24)+' '+String(r.llm).padStart(2)+' giliran '+String(r.tools).padStart(2)+' tool '+String(r.tokIn+r.tokOut).padStart(6)+' tok '+(r.wall/1000).toFixed(1).padStart(5)+'s'+(Object.keys(r.retries||{}).length?'  ulang '+JSON.stringify(r.retries)+(r.waited?' tunggu '+(r.waited/1000).toFixed(0)+'s':''):'')+(r.ok?'':'  · '+r.fail.join(' · ').slice(0,220)))
    }
  }finally{
    fs.rmSync(scratch,{recursive:true,force:true,maxRetries:5,retryDelay:200})
    fake?.server.close()
  }
  console.log('Selesai. Lihat ringkasan: node evals/report.cjs --run='+run)
}

const finish=()=>main().catch(error=>{console.error(error.stack||error.message);process.exitCode=1})
if(process.versions.electron){
  const {app}=require('electron')
  // The open app is left alone: its encrypted settings are copied to a temporary profile, and the copy is deleted.
  const tmp=process.env.CIKHARMES_EVAL
  if(tmp){
    const from=path.join(app.getPath('appData'),'cikharmes-agent')
    for(const name of ['settings.secure','Local State'])fs.copyFileSync(path.join(from,name),path.join(tmp,name))
    app.setPath('userData',tmp)
  }
  app.on('window-all-closed',()=>{})
  app.whenReady().then(finish).finally(()=>app.exit(process.exitCode||0))
}else finish()
