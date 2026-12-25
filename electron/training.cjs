const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {tasks,parseSteps,validSteps}=require('./workspace-tools.cjs')
const {safeRead}=require('./work-intent.cjs')
const brain=require('./brain.cjs')
const lab=require('./agent-lab.cjs')
const agentPractice=require('./agent-practice.cjs')
const practice=require('./practice-plan.cjs')
const adaptive=require('./adaptive.cjs')
const syncMemory=require('./memory-sync.cjs')
const jobs=require('./jobs.cjs')
const planner=require('./planner.cjs')
const {recipe,hash,normalize,sourceName} = require('./recipes.cjs')
const knowledge=require('./knowledge.cjs')
const terms=require('./knowledge-terms.json')
const {requestText}=require('./privacy.cjs')
const {createConsent,version:policyVersion}=require('./consent.cjs')
const toolSync=require('./tool-sync.cjs')
const council=require('./council.cjs')
const mirrorStatus=value=>['ready','pending','missing'].includes(value)?value:'unknown'

// A small local observation window keeps one old success from dominating newer outcomes.
function performanceOf(row){
  const history=row.outcomes||[]
  const passed=history.filter(Boolean).length
  return {attempts:history.length,passed,score:(passed+1)/(history.length+2)}
}

function comboName(steps){
  const long='gabung '+steps.map(id=>tasks[id][0].toLowerCase()).join(' dan ')
  return long.length<=80?long:'gabung '+steps.map(id=>tasks[id][0].split(' ')[0].toLowerCase()).join(' + ')
}
function createTraining({root,read,write,serialize,request=fetch,now=Date.now,library,changed=()=>{},validateBuild=lab.testBuild,compareRepair=lab.compareRepair,collectProfile=require('./project-profile.cjs').collect}) {
  const sessions=new Map()
  const consentOf=createConsent({root,read,write,serialize,now})
  function session(folder,owner='') {
    const scope=hash(JSON.stringify([owner,path.resolve(folder).toLowerCase()]))
    if(sessions.has(scope)) return sessions.get(scope)
    const file=path.join(root,'training',scope+'.secure')
    const inbox=path.join(root,'training','inbox',scope)
    const defaultKey=hash(path.resolve(folder).toLowerCase()).slice(0,24)
    let toolStore='unknown',toolMirror='unknown',status=owner?'pending':'local', backup='unknown',pendingSync=null, previousStep=null,archiveStatus='local'
    const load=()=>read(file,{enabled:true,cloud:true,key:defaultKey,rows:[],events:[],cache:[],lastSync:0})
    const consent=consentOf(owner)
    let indexed,profiling=null
    function index(s){
      if(!library)return
      const key=s.rows.map(r=>r.id+r.decision).join(',')+'|'+(s.programs||[]).map(r=>r.id+r.versions.at(-1).key+r.uses).join(',')
      if(key===indexed)return
      try{library.index(scope,s.rows,s.programs);indexed=key}catch{ /* encrypted store remains authoritative */ }
    }
    const change=fn=>serialize(async()=>{
      const state=await load()
      const before=toolSync.fingerprint(state)
      const result=await fn(state)
      await write(file,state)
      index(state)
      if(owner&&state.enabled&&state.cloud&&before!==toolSync.fingerprint(state))changed(api,owner)
      return result
    })
    function touch(row) {
      row.changed=now()
      row.revision=randomUUID()
      row.dirty=Boolean(owner)
    }
    function put(state,tool,source,approved=false) {
      const clean=recipe(tool)
      if(!clean || !state.enabled) return false
      const id=hash(JSON.stringify(clean))
      if(!approved && clean.action==='workflow' && state.rows.some(x=>x.tool.action==='workflow'&&JSON.stringify(x.tool.steps)===JSON.stringify(clean.steps)))return false
      const old=state.rows.find(x=>x.id===id)
      if(approved && state.rows.some(x=>x.decision==='active' && x.tool.trigger===clean.trigger))return false
      if(old || state.rows.length>=200) return false
      const row={id,tool:clean,source:sourceName(source),uses:0,decision:approved?'active':'pending'}
      touch(row)
      state.rows.unshift(row)
      return true
    }
    async function ingest(){
      const names=await fs.readdir(inbox).catch(()=>[])
      const files=names.filter(x=>/^[a-f0-9]{64}\.json$/.test(x)).slice(0,50)
      if(!files.length || !(await load()).enabled)return
      const proposals=await Promise.all(files.map(async name=>{
        const file=path.join(inbox,name)
        try {
          const stat=await fs.lstat(file)
          if(stat.isFile() && stat.size<2048) return recipe(JSON.parse(await fs.readFile(file,'utf8')))
        }catch{/* skip unreadable entries */}
      }))
      for(const tool of proposals){
        if(!tool||!await api.testProposal(tool,'MCP').catch(()=>false))continue
        await change(s=>{
          if(!s.cloud||!owner)return
          s.events.push({eventId:randomUUID(),provider:'MCP',estimatedTokens:0,toolCalls:1,success:true})
          s.events=s.events.slice(-500)
        })
      }
      await Promise.all(files.map(name=>fs.unlink(path.join(inbox,name)).catch(()=>{})))
    }
    async function snapshot(){
      await ingest()
      const s=await load()
      const prefs=await consent.get()
      if(prefs.paused)s.cloud=false
      let tools
      if(s.enabled)index(s)
      try{tools=library?.stats(scope)}catch{ /* optional local cache */ }
      return {scope,key:s.key,toolSync:{...toolSync.overview(s,tools),store:owner&&s.cloud&&s.enabled?toolStore:'local',mirror:owner&&s.cloud&&s.enabled?mirrorStatus(s.toolsMirror||toolMirror):'local',at:s.toolsAt||0,off:s.toolsOff||[]},consent:{granted:prefs.granted,asked:prefs.asked,version:policyVersion,pending:prefs.dirty,signedIn:!!owner,examples:prefs.granted?(s.examples||[]).length:0},knowledge:knowledge.overviewOf(s),shareMemory:s.shareMemory!==false,memorySynced:!!s.stamp&&!s.stamp.dirty,enabled:s.enabled,cloud:s.cloud,archiveStatus:owner&&s.cloud&&s.enabled?archiveStatus:'local',archiveAt:s.archiveAt,archiveTrials:s.archiveTrials||0,status:!s.cloud||!owner?'local':status,backup,cloudCount:s.cloudCount||0,
        metrics:{reused:s.reused||0,saved:s.saved||0,repairs:s.repairs||0,rollbacks:s.rollbacks||0,routes:s.routes||[]},tools,job:jobs.describe(s.job),autoRead:s.autoRead!==false,useMemory:s.useMemory!==false,mcpTools:s.mcpTools===true,memory:lab.memoryOf(s),
        builds:{passed:s.rows.filter(r=>r.checked===true).length,failed:s.buildFailures||0},
        queue:owner?Number(syncMemory.enabled(s)&&!!s.stamp?.dirty)+s.events.length+s.rows.filter(r=>r.dirty).length:0,lastSync:s.lastSync,
        practice:practice.overview(s.practice),agentLab:agentPractice.score(s.agentLab),trials:s.trials||[],
        ruleStats:(s.programs||[]).map(r=>({name:r.name,uses:r.uses,version:r.versions.at(-1).n,failures:r.versions.at(-1).failures||0})).sort((a,b)=>b.uses-a.uses),
        adaptive:adaptive.overview(s.adaptive),
        plans:planner.history(s.plans),
        rows:s.rows.map(row=>{
          const {id,tool,source,decision,uses,failures,changed}=row
          const {attempts,passed}=performanceOf(row)
          return {id,tool,source,decision,uses,attempts,passed,revision:row.strategy||1,rolledBack:!!row.rolledBack,failures:failures||0,changed,checked:row.checked===true}
        })}
    }
    async function action(op,value) {
      if(op==='contribute'){
        if(!owner)throw Error('Masuk terlebih dahulu.')
        if(typeof value!=='boolean')throw Error('Pilihan tidak valid.')
        await consent.choose(value)
        if(!value)await change(s=>{delete s.examples})
        return
      }
      if(op==='cloud'&&value===true)await consent.resume()
      return change(s=>{
        if(op==='forgetJob'&&value===scope){delete s.job;return}
        if(op==='resetAdaptive'&&value===scope){s.adaptive=[];s.plans=[];s.trials=[];s.runs=[];s.agentLab=[];s.reused=0;s.saved=0;s.repairs=0;s.rollbacks=0;s.routes=[];if(s.knowledge){s.knowledge.outcomes={};s.knowledge.routes={}}s.wipe=true;return}
        if(op==='resetTools'&&value===scope){library?.clear(scope);return}
        if(op==='forgetMemory'&&value===scope){s.memory={};s.notes=[];delete s.council;delete s.knowledge;delete s.examples;s.wipe=true;syncMemory.changed(s,now());return}
        if(['enabled','cloud','autoRead','useMemory','shareMemory','mcpTools'].includes(op) && typeof value==='boolean'){
          s[op]=value
          if(op==='shareMemory'&&value&&!s.stamp&&(s.memory?.recent?.length||s.memory?.traits?.length))syncMemory.changed(s,now())
          if(op==='enabled'&&!value)previousStep=null
          if(op==='cloud'&&!value)s.events=[]
          return
        }
        if(op==='link' && typeof value==='string' && /^[a-f0-9]{24}$/.test(value) && !s.rows.length && !s.events.length) {
          s.key=value;s.lastSync=0;delete s.stamp;delete s.archiveHash;delete s.archiveAt;delete s.archiveTrials;delete s.toolsHash;delete s.toolsAt;delete s.toolsMirror;delete s.toolsRetryAt;delete s.knowledge;archiveStatus='local';status='pending';toolStore='unknown';toolMirror='unknown';return
        }
        const row=s.rows.find(r=>r.id===value)
        if(op==='rollback'&&row?.strategy===2){
          row.strategy=1;row.rolledBack=true;s.rollbacks=(s.rollbacks||0)+1
          return
        }
        if(!row || !['active','rejected','pending'].includes(op))throw Error('Pilihan tidak valid atau proyek sudah berisi latihan.')
        if(op==='active') for(const other of s.rows) {
          if(other.id!==row.id && other.tool.trigger===row.tool.trigger && other.decision==='active'){
            other.decision='pending';touch(other)
          }
        }
        if(op==='active')row.failures=0
        row.decision=op;touch(row)
      })
    }
    async function syncArchive(call,workspacePath,key,version){
      const state=version>=2?await change(s=>{if(syncMemory.enabled(s))s.outgoing=knowledge.encode(s,now())||null;else delete s.outgoing;return s}):await load()
      if(!state.cloud||!state.enabled||state.key!==key){archiveStatus='local';return}
      const readMemory=syncMemory.enabled(state)
      const lesson=readMemory&&state.stamp?syncMemory.encode({...state,stamp:{...state.stamp,dirty:true}},workspacePath):null
      const programs=state.programs||[]
      const stats={
        workflows:state.rows.filter(r=>r.decision==='active'&&r.tool.action==='workflow').length,
        programs:programs.length,uses:programs.reduce((sum,r)=>sum+r.uses,0),
        failures:programs.reduce((sum,r)=>sum+(r.versions.at(-1).failures||0),0),
        reused:state.reused||0,repairs:state.repairs||0
      }
      const body={project:key,readMemory,trials:(state.trials||[]).slice(-12).map(({at,passed,total})=>({at,passed,total})),
        ...(Object.values(stats).some(Boolean)||state.archiveStats?{stats}:{}),
        ...(lesson?{memory:JSON.parse(lesson.instruction)}:{}),...(version>=2&&readMemory&&state.outgoing?{knowledge:state.outgoing}:{})}
      const fingerprint=hash(JSON.stringify(body))
      const changed=state.archiveHash!==fingerprint
      if(!changed&&!readMemory&&state.archiveAt){archiveStatus='ready';return}
      archiveStatus='syncing'
      const response=await call('training',changed?body:{project:key,readMemory,trials:[]})
      const data=response.data
      if(data.storage!=='turso'||!Array.isArray(data.trials))throw Error('training_unavailable')
      await change(current=>{
        if(!current.enabled||!current.cloud||current.key!==key)return
        if(readMemory&&data.memory)syncMemory.merge(current,{workspacePath,pattern:syncMemory.pattern,instruction:JSON.stringify(data.memory)},workspacePath,now())
        if(readMemory&&data.knowledge&&syncMemory.enabled(current))knowledge.merge(current,data.knowledge,now())
        delete current.outgoing
        current.archiveHash=fingerprint
        current.archiveAt=now()
        current.archiveTrials=data.trials.length
        if(body.stats)current.archiveStats=true
        archiveStatus='ready'
      })
    }
    // Definitions and results of every saved tool, plus each practice score. Sent only when something changed.
    async function syncTools(call,key){
      const state=await load()
      if(!state.cloud||!state.enabled||state.key!==key)return
      toolMirror=mirrorStatus(state.toolsMirror||toolMirror)
      let stats
      try{stats=library?.stats(scope)}catch{ /* optional local cache */ }
      const body={project:key,...toolSync.body(state,stats)}
      const sent=hash(JSON.stringify(body))
      const retryAt=Number(state.toolsRetryAt)||0
      if(state.toolsHash===sent&&now()-(state.toolsAt||0)<3600000&&(toolMirror==='ready'||now()<retryAt)){toolStore='ready';return}
      toolStore='syncing'
      const {data}=await call('tools',body)
      if(data.storage!=='turso')throw Error('tools_unavailable')
      toolMirror=mirrorStatus(data.mirror)
      await change(current=>{
        if(current.key!==key)return
        current.toolsHash=sent
        current.toolsAt=now()
        current.toolsMirror=toolMirror
        current.toolsRetryAt=toolMirror==='ready'?0:now()+300000
        current.toolsOff=toolSync.switchedOff(data.catalog)
        current.goneTools=(current.goneTools||[]).filter(id=>!body.removed.includes(id))
      })
      toolStore='ready'
    }
    async function learnProfile(signal){
      const s=await load()
      if(!s.enabled||s.useMemory===false||now()-(s.knowledge?.seen||0)<3600000)return
      return profiling??=(async()=>{
        const profile=await collectProfile({folder,signal}).catch(()=>null)
        await change(state=>{
          if(!state.enabled||state.useMemory===false)return
          const k=knowledge.stateOf(state),seen=profile&&hash(JSON.stringify(profile))
          k.seen=now()
          // Compare with the previous look at this folder, so two devices do not overwrite each other in turns.
          if(profile&&k.local!==seen){k.local=seen;k.profile=profile}
        })
      })().finally(()=>{profiling=null})
    }
    async function sendExamples(call){
      const prefs=await consent.get()
      if(prefs.dirty){
        const answer=(await call('consent',{granted:prefs.granted,version:policyVersion})).data
        await consent.settle(answer,prefs)
      }else if(now()-prefs.checked>3600000)await consent.settle((await call('consent')).data,prefs)
      const current=await consent.get()
      if(!current.granted||current.dirty){
        if((await load()).examples?.length&&!current.granted)await change(s=>{delete s.examples})
        return
      }
      const rows=((await load()).examples||[]).slice(0,50)
      if(!rows.length)return
      await call('consent',{examples:rows},'PUT')
      await change(s=>{s.examples=(s.examples||[]).filter(row=>!rows.some(sent=>sent.id===row.id))})
    }
    async function transfer(token) {
      await ingest()
      const s=await load()
      if (!owner || !token) {status='local';return}
      const paused=(await consent.get()).paused
      const asked=(await consent.get()).dirty
      if((!s.cloud||paused)&&!asked){status='local';return}
      await learnProfile().catch(()=>{})
      const workspacePath='training-v1/'+s.key
      const call=async(route,body,method=body?'POST':'GET')=>{
        const res=await request('https://cikharmes-be.vercel.app/api/'+route,{
          method,headers:{authorization:'Bearer '+token,'content-type':'application/json'},
          redirect:'error',signal:AbortSignal.timeout(16000),body:body?JSON.stringify(body):undefined})
        const data=await res.json()
        if(!res.ok || !data.data)throw Error(data.error || 'offline')
        return data
      }
      status='syncing'
      try{
        const profile=(await call('me')).data
        if(profile.userId!==owner)throw Error('unauthorized')
        if(profile.accessStatus!=='active'){status=profile.accessStatus==='suspended'?'suspended':'waitlist';return}
        const version=profile.trainingStore==='turso'?Number(profile.trainingVersion)||1:0
        if(version>=2)await sendExamples(call).catch(()=>{})
        if(!s.cloud||paused){status='local';return}
        if(s.wipe&&profile.trainingStore==='turso'){
          await call('training?project='+s.key,undefined,'DELETE')
          await change(current=>{delete current.wipe;delete current.archiveHash;delete current.archiveStats;delete current.toolsHash})
        }
        // Memory learned before sync was on has no revision yet.
        if(syncMemory.enabled(s)&&!s.stamp&&(s.memory?.recent?.length||s.memory?.traits?.length))
          await change(current=>{if(!current.stamp)syncMemory.changed(current,now())})
        if(profile.trainingStore==='turso'){
          await syncArchive(call,workspacePath,s.key,version).catch(()=>{archiveStatus='pending'})
        }else archiveStatus='local'
        // Older servers have no tool store yet. Nothing is sent to them.
        if(profile.toolStore>=1)await syncTools(call,s.key).catch(async()=>{
          toolStore='pending';toolMirror='pending'
          await change(current=>{if(current.key===s.key){current.toolsMirror='pending';current.toolsRetryAt=now()+300000}})
        })
        else {toolStore='missing';toolMirror='missing'}
        const incoming=await call('lessons?workspace='+encodeURIComponent(workspacePath))
        backup=incoming.backup || 'unknown'
        const {dirty,memory}=await change(current=>{
          if(current.key!==s.key||!current.cloud)return {dirty:[]}
          current.cloudCount=incoming.data.length
          for(const item of incoming.data){
            if(item.workspacePath!==workspacePath || typeof item.instruction!=='string')continue
            try {
              if(item.pattern===syncMemory.pattern){syncMemory.merge(current,item,workspacePath,now());continue}
              const parsed=JSON.parse(item.instruction)
              const tool=recipe(parsed.tool)
              if(!tool || !Number.isSafeInteger(parsed.changed) || parsed.changed>now()+300000)continue
              const id=hash(JSON.stringify(tool))
              if(item.pattern!==id)continue
              const prior=current.rows.find(x=>x.id===id)
              if(prior && prior.changed>=parsed.changed)continue
              if(!prior && current.rows.length>=200)continue
              // Remote approval never activates a new tool on this device.
              const row={id,tool,source:sourceName(parsed.source),uses:Math.max(prior?.uses||0,Number(item.uses)||0),
                changed:parsed.changed,decision:parsed.removed?'rejected':prior?.decision || 'pending',dirty:false}
              if(prior)Object.assign(prior,row)
              else current.rows.push(row)
            }catch{/* unrelated or malformed record */}
          }
          return {dirty:current.rows.filter(r=>r.dirty),memory:syncMemory.encode(current,workspacePath)}
        })
        let storage='supabase'
        if(dirty.length||memory){
          const lessons=dirty.map(row=>({workspacePath,pattern:row.id,uses:row.uses,
            success:row.uses>0,instruction:JSON.stringify({tool:row.tool,source:row.source,changed:row.changed,removed:row.decision==='rejected'})}))
          const current=await load()
          if(!current.cloud||current.key!==s.key)return
          if(memory&&syncMemory.enabled(current)&&current.stamp?.revision===JSON.parse(memory.instruction).revision)lessons.push(memory)
          const result=await call('lessons',{lessons})
          if(result.data.synced!==lessons.length)throw Error('offline')
          storage=result.data.storage
          await change(current=>{
            for(const row of current.rows)if(dirty.some(sent=>sent.id===row.id&&row.revision===sent.revision))row.dirty=false
            if(memory&&lessons.includes(memory)&&current.stamp?.revision===JSON.parse(memory.instruction).revision)current.stamp.dirty=false
            current.storage=storage
          })
        }
        for(const event of s.events.slice(0,10)){
          if(!(await load()).cloud)break
          await call('usage',event)
          await change(current=>{current.events=current.events.filter(e=>e.eventId!==event.eventId)})
        }
        await change(current=>{current.lastSync=now();status=current.storage||storage})
      }catch(e){
        status=({unauthorized:'expired',beta_waitlist:'waitlist',account_suspended:'suspended'})[e.message]||'offline'
      }
    }
    const api={snapshot,action,scope,
      async briefing(query){
        await learnProfile().catch(()=>{})
        return knowledge.briefing(await load(),query)
      },
      async sharesMemory(){return !!owner&&syncMemory.enabled(await load())&&!(await consent.get()).paused},
      // Kept only after explicit consent. Anything that is not plain, public wording is dropped here.
      async example({text,steps,program,ok,source}){
        if(!owner||!(await consent.get()).granted)return false
        const value=String(text||'').trim().replace(/\s+/g,' ').replace(/[?!]+$/,'')
        if(!requestText(value)||typeof ok!=='boolean')return false
        const valid=steps?validSteps(steps):!!program&&['files','folders','scripts','tests','tree'].includes(program.source)&&(program.filter==='all'||program.filter==='suffix'&&terms.extensions.includes(program.value))
        if(!valid)return false
        const item={text:value,...(steps?{action:'steps',steps:[...steps]}:{action:'program',program:{source:program.source,filter:program.filter,value:program.value,mode:program.mode,order:program.order}}),ok}
        const id=hash(JSON.stringify(item))
        return change(s=>{
          if(!s.enabled||!s.cloud||(s.examples||[]).some(row=>row.id===id))return false
          s.examples=[{id,...item,source:/^codex/i.test(source)?'codex':/^hermes/i.test(source)?'hermes':/^mcp/i.test(source)?'mcp':'local',at:now()},...(s.examples||[])].slice(0,100)
          return true
        })
      },
      // Removes every archive of this account, then stops sending until it is switched on again.
      async deleteCloud(token){
        if(!owner||!token)throw Error('Masuk terlebih dahulu.')
        await pendingSync?.catch(()=>{})
        const res=await request('https://cikharmes-be.vercel.app/api/training?all=1',{method:'DELETE',headers:{authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(16000)})
        if(!res.ok||(await res.json()).data?.deleted!==true)throw Error('Data cloud belum terhapus. Periksa koneksi lalu coba lagi.')
        await consent.pause()
        await change(s=>{delete s.archiveHash;delete s.archiveAt;delete s.archiveTrials;delete s.archiveStats;delete s.toolsHash;delete s.toolsAt;delete s.toolsMirror;delete s.toolsRetryAt;delete s.examples;s.events=[];s.cloudCount=0})
        status='local';archiveStatus='local';toolStore='unknown';toolMirror='unknown'
      },
      // Reads back what the server really holds for this project, for the check in Training.
      async cloudCheck(token){
        if(!owner||!token)throw Error('Masuk terlebih dahulu.')
        const s=await load()
        if(!s.cloud||!s.enabled||(await consent.get()).paused)throw Error('Sinkronisasi proyek dinonaktifkan.')
        const headers={authorization:'Bearer '+token,'content-type':'application/json'}
        const options={headers,redirect:'error',signal:AbortSignal.timeout(16000)}
        const readMemory=syncMemory.enabled(s)
        const [res,archive]=await Promise.all([
          request('https://cikharmes-be.vercel.app/api/tools?project='+s.key,options),
          readMemory?request('https://cikharmes-be.vercel.app/api/training',{...options,method:'POST',body:JSON.stringify({project:s.key,readMemory:true,trials:[]})})
            .then(r=>r.ok?r.json():null).then(r=>r?.data).catch(()=>null):null
        ])
        if(!res.ok)throw Error('Cloud belum bisa dibaca. Periksa koneksi lalu coba lagi.')
        const data=(await res.json()).data
        if(data?.storage!=='turso'||!Array.isArray(data?.runs)||!Array.isArray(data?.tools)||!Array.isArray(data?.results))throw Error('Data cloud belum lengkap.')
        const current=await load()
        if(current.key!==s.key||!current.cloud||!current.enabled||(await consent.get()).paused)throw Error('Proyek atau izin berubah. Periksa kembali.')
        const memory=!readMemory||!syncMemory.enabled(current)?'off':archive?.storage!=='turso'?'unknown':
          !archive.memory?'empty':typeof archive.memory.revision!=='string'||!archive.memory.revision||!Number.isSafeInteger(archive.memory.at)?'unknown':
          current.stamp?.revision===archive.memory.revision?'verified':'different'
        return {...toolSync.received(data,now()),memory,memoryAt:['verified','different'].includes(memory)?Number(archive.memory.at)||0:0}
      },
      async allowsMcpTools(){return (await load()).mcpTools===true},
      async toolsOff(){return (await load()).toolsOff||[]},
      todos:async()=>(await load()).todos||[],
      editTodos:fn=>change(s=>{fn(s.todos??=[]);return s.todos}),
      // Research ledgers, saved progress and file-bound facts. They stay encrypted on this device and are never synced.
      council:fn=>change(s=>{
        if(!s.enabled)throw Error('Aktifkan Training dan memori proyek terlebih dahulu.')
        const draft=structuredClone(s.council||council.empty()),result=fn(draft)
        s.council=draft
        return structuredClone(result)
      }),
      notes:async()=>{const s=await load();return s.enabled&&s.useMemory!==false?s.notes||[]:null},
      editNotes:fn=>change(s=>{
        if(!s.enabled||s.useMemory===false)throw Error('Memori nonaktif.')
        const before=(s.notes||[]).filter(n=>n.sync===true).map(n=>n.id)
        const result=fn(s.notes??=[])
        const removed=before.filter(id=>!s.notes.some(n=>n.id===id))
        if(removed.length){const k=knowledge.stateOf(s);k.gone=[...removed,...(k.gone||[])].slice(0,80)}
        return result
      }),
      queue:async()=> (await load()).backlog||[],
      editQueue:fn=>change(s=>fn(s.backlog??=[])),
      programs:async()=> (await load()).programs||[],
      editPrograms:fn=>change(s=>{
        if(!s.enabled)throw Error('Training nonaktif.')
        const before=(s.programs||[]).map(row=>row.id)
        const result=fn(s.programs??=[])
        const removed=before.filter(id=>!s.programs.some(row=>row.id===id))
        if(removed.length)s.goneTools=[...removed,...(s.goneTools||[])].slice(0,100)
        return result
      }),
      async resumeJob(){const s=await load();return jobs.restore(s.job)},
      saveJob:(id,job)=>change(s=>{if(!jobs.restore(job))throw Error('Rencana tidak valid.');s.job={...job,id}}),
      finishJob:id=>change(s=>{if(s.job?.id===id)delete s.job}),
      async practiceAgent(signal,activity){
        const state=await load()
        const {results,text}=await agentPractice.practice(signal,state.enabled?state.agentLab:[],activity)
        const saved=await change(s=>{
          if(!s.enabled||signal.aborted)return false
          s.agentLab=results
          s.trials=[...(s.trials||[]),{at:now(),passed:results.filter(r=>r.ok).length,total:results.length}].slice(-12)
          toolSync.addRun(s,'agent',results.filter(r=>r.ok).length,results.length,now())
          return true
        })
        return text+(saved?'':'\n\nHasil tidak disimpan.')
      },
      async practiceTools(signal,activity){
        const {text,passed,total}=await require('./toolkit.cjs').practice(signal,activity,api)
        const saved=await change(s=>{
          if(!s.enabled||signal.aborted)return false
          toolSync.addRun(s,'tools',passed,total,now())
          return true
        })
        return text+(saved?'':'\n\nHasil tidak disimpan.')
      },
      // At most once a day, or after an update. The person never has to start it.
      async practiceDue(appVersion){
        const s=await load()
        return s.enabled&&(s.practicedWith!==appVersion||now()-(s.trials?.at(-1)?.at||0)>86400000)
      },
      markPracticed:appVersion=>change(s=>{s.practicedWith=appVersion}),
      async memory(){return lab.memoryOf(await load())},
      setSite:site=>change(s=>{
        if(!s.enabled||s.useMemory===false||site!==''&&!lab.validSite(site))return false
        const mem=s.memory??={}
        mem.site=site
        return true
      }),
      rememberRead:results=>change(s=>{
        const steps=results.map(r=>r.id)
        if(!s.enabled||s.useMemory===false||!safeRead(steps))return
        const mem=s.memory??={}
        const tags=lab.traits(results)
        if(tags){mem.traits=tags;syncMemory.changed(s,now())}
        if(steps.length>1&&s.rows.some(row=>row.decision==='active'&&row.tool.steps?.join()===steps.join())){
          mem.recent=[...(mem.recent||[]),steps].slice(-30)
          syncMemory.changed(s,now())
        }
      }),
      async hadRecovery(id){
        const s=await load()
        return s.enabled&&s.useMemory!==false&&s.memory?.recoveries?.filter(x=>x.id===id).at(-1)?.ok===true
      },
      recordRecovery:(id,ok)=>change(s=>{
        if(!s.enabled||s.useMemory===false||!safeRead([id])||typeof ok!=='boolean')return
        const mem=s.memory??={}
        mem.recoveries=[...(mem.recoveries||[]),{id,ok}].slice(-20)
      }),
      async recordStep(id,ok,ms,source){
        const s=await load()
        if(!library||!s.enabled)return
        library.record(scope,id,ok,ms,source)
        if(owner&&s.cloud)changed(api,owner)
      },
      async lookup(text){
        if(library&&(await load()).enabled)return library.lookup(text)
      },
      async canLearnRead(steps){
        if(!safeRead(steps)||steps.length<2)return false
        const s=await load()
        return s.enabled&&s.autoRead!==false&&!s.rows.some(r=>r.tool.steps?.join()===steps.join())
      },
      // Called after the complete sequence has returned from the built-in runner.
      // Neither a model proposal nor an imported record can activate an existing row.
      async learnRead(input,source='Tool lokal',ctx={}){
        if(!safeRead(input))return false
        const steps=[...input]
        if(!await api.canLearnRead(steps))return false
        ctx.signal?.throwIfAborted()
        ctx.activity?.('Menguji alur di proyek sementara','agent')
        const checked=await validateBuild(steps,ctx.signal).catch(()=>false)
        ctx.signal?.throwIfAborted()
        return change(s=>{
          if(!s.enabled||s.autoRead===false||ctx.signal?.aborted||ctx.valid&&!ctx.valid())return false
          previousStep=null
          if(!checked){
            s.buildFailures=(s.buildFailures||0)+1
            ctx.activity?.('Uji alur gagal · pintasan tidak diaktifkan','agent')
            return false
          }
          const labels=steps.map(id=>tasks[id][0].toLowerCase())
          const name='gabung '+labels.join(' dan ')
          const trigger=name.length<=80?name:'gabung '+steps.map(id=>id.split('.')[1]).join(' + ')
          if(s.rows.some(r=>r.tool.steps?.join()===steps.join()||r.tool.trigger===trigger))return false
          if(!put(s,{action:'workflow',trigger,steps},source,true))return false
          s.rows[0].checked=true
          if(Number.isSafeInteger(ctx.planEstimate)&&ctx.planEstimate>0)s.rows[0].planEstimate=Math.min(100000,ctx.planEstimate)
          return true
        })
      },
      // Built by a model, saved without a question. Only the fixed read-only checks that passed a
      // separate test become active; everything else is saved for review and cannot run yet.
      async testProposal(input,source,ctx={}){
        const clean=recipe(input)
        if(!clean||!await api.enabled())return false
        if(clean.action!=='workflow'||!safeRead(clean.steps)||clean.steps.length<2)return api.propose(clean,source)
        const s=await load()
        if(s.rows.some(row=>row.tool.steps?.join()===clean.steps.join()))return false
        ctx.activity?.('Menguji tool buatan model di proyek sementara','agent')
        const ok=await validateBuild(clean.steps,ctx.signal).catch(()=>false)
        ctx.signal?.throwIfAborted()
        return change(current=>{
          if(!current.enabled||ctx.signal?.aborted||ctx.valid&&!ctx.valid())return false
          if(!ok){
            current.buildFailures=(current.buildFailures||0)+1
            ctx.activity?.('Tool buatan model gagal diuji dan tidak disimpan','agent')
            return false
          }
          const words=new Set(clean.steps.flatMap(id=>tasks[id]).join(' ').toLowerCase().split(/[^\p{L}\d]+/u).filter(w=>w.length>2))
          const names=clean.trigger.split(' ')
          // The name a model picks may not take over an unrelated everyday sentence.
          const tool=names.length>1&&names.some(w=>words.has(w))?clean:{...clean,trigger:comboName(clean.steps)}
          const active=current.autoRead!==false&&put(current,tool,source,true)
          if(!active&&!put(current,clean,source))return false
          current.rows[0].checked=true
          return active?'active':true
        })
      },
      async learnCommands(observations,source,complete=false,ctx={}){
        if(!observations.length||!(await load()).enabled)return false
        const steps=[]
        for(const {step,ok,ms} of observations){
          if(!validSteps([step]))continue
          try{library?.record(scope,step,ok,ms,'model')}catch{ /* tool proposals still work offline */ }
          if(ok&&!steps.includes(step))steps.push(step)
        }
        if(steps.length<2||!validSteps(steps))return false
        if(complete&&steps.length===observations.length&&observations.every(r=>r.ok===true)&&await api.canLearnRead(steps)){
          return await api.learnRead(steps,source,ctx)?'active':false
        }
        return api.testProposal({action:'workflow',trigger:comboName(steps),steps},source,ctx)
      },
      async planHistory(keys){
        const s=await load()
        return s.enabled&&planner.history(s.plans).items.find(row=>row.keys.join('|')===keys.join('|'))
      },
      recordPlan:(keys,failed)=>change(s=>{
        if(!s.enabled||!planner.history([{keys,failed}]).total)return
        s.plans=[...(s.plans||[]),{keys:[...keys],failed}].slice(-30)
      }),
      outcome:(key,ok)=>change(s=>{if(s.enabled){s.adaptive=adaptive.observe(s.adaptive,key,ok,now());knowledge.count(s,'outcomes',key,ok)}}),
      async rank(options){
        const s=await load()
        return s.enabled?adaptive.rank(options,s.adaptive,s.knowledge?.outcomes):options
      },
      async nativePlan(){
        const s=await load()
        const failure=s.enabled&&adaptive.overview(s.adaptive).items.find(row=>!row.last&&/^(windows|chrome)(Type|Click)$/.test(row.key))
        return failure&&failure.key.startsWith('chrome')?['chrome','windows']:['windows','chrome']
      },
      recordNative:results=>change(s=>{
        if(!s.enabled)return false
        const at=now(),tried=results.filter(r=>!r.skipped)
        if(tried.length)toolSync.addRun(s,'remote',tried.filter(r=>r.ok).length,tried.length,at)
        for(const {key,ok,skipped} of results){
          if(!skipped&&/^(windows|chrome)(Type|Click)$/.test(key)){s.adaptive=adaptive.observe(s.adaptive,key,ok,at);knowledge.count(s,'outcomes',key,ok)}
        }
        return true
      }),
      async practicePlan(mode){
        const s=await load()
        return practice.plan(s.enabled?s.practice:[],mode)
      },
      recordPractice:results=>change(s=>{
        if(!s.enabled)return false
        s.practice=practice.record(s.practice,results,now())
        toolSync.addRun(s,'computer',results.filter(r=>r.ok).length,results.length,now())
        return true
      }),
      async observe(steps){
        if(!validSteps(steps))return false
        const ordered=[...steps]
        return change(s=>{
          if(!s.enabled)return false
          const prev=previousStep
          previousStep=null
          if(ordered.length===1){
            const current=ordered[0]
            previousStep={id:current,at:now()}
            if(!prev||prev.id===current||now()-prev.at>90000)return false
            ordered.unshift(prev.id)
          }
          const key=ordered.join(',')
          if(s.rows.some(x=>x.tool.action==='workflow' && x.tool.steps.join(',')===key))return false
          // Only store successful combinations of builtin IDs. Never store input, paths or output.
          const previous=(s.patterns||[]).filter(p=>now()-p.at<30*86400000)
          const seen=previous.some(p=>p.key===key)
          s.patterns=previous.filter(p=>p.key!==key).slice(0,39)
          if(!seen){s.patterns.unshift({key,at:now()});return false}
          const labels=ordered.map(id=>tasks[id][0].toLocaleLowerCase('id'))
          const trigger='gabung '+labels.join(' dan ')
          const short=labels.map(label=>label.split(' ')[0]).join(' + ')
          return put(s,{trigger:trigger.length>80?'gabung '+short:trigger,action:'workflow',steps:ordered},'Tool lokal')
        })
      },
      async workflows(query='',limit=20){
        const s=await load()
        if(!s.enabled)return []
        const text=normalize(brain.canonical(String(query).slice(0,300)))
        const words=[...new Set(text.split(/[^\p{L}\d]+/u).filter(w=>w.length>=2&&!/^(tolong|bisa|saya|ini|itu|jalankan|pakai|cek|lihat|dan|apa|buat|coba|tampilkan|untuk|yang|dengan|di|tool|proyek|project)$/.test(w)))]
        return s.rows.filter(r=>r.decision==='active' && r.tool.action==='workflow' && recipe(r.tool))
          .map(r=>{
            const vocabulary=new Set(r.tool.steps.flatMap(id=>[id,...tasks[id]]).join(' ').toLowerCase().split(/[^\p{L}\d]+/u))
            const trigger=new Set(r.tool.trigger.split(' '))
            const score=words.reduce((n,w)=>n+(trigger.has(w)?3:vocabulary.has(w)?1:0),0)
            return {...r,score:score+(text.includes(r.tool.trigger)?12:0)}
          })
          .filter(r=>!text||r.score||!words.length&&r.tool.trigger.includes(text))
          .sort((a,b)=>b.score-a.score||brain.relevance(b,text)-brain.relevance(a,text)||performanceOf(b).score-performanceOf(a).score||b.uses-a.uses||b.changed-a.changed).slice(0,limit)
      },
      rotate:()=>change(current=>{current.capability=require('node:crypto').randomBytes(32).toString('hex')}),
      async capability(){
        const s=await load()
        return s.capability || change(current=>current.capability??=require('node:crypto').randomBytes(32).toString('hex'))
      },
      idle:async()=>{await pendingSync?.catch(()=>{})},
      sync(token,forceTools=false){
        if(pendingSync)return pendingSync
        pendingSync=(async()=>{
          if(forceTools)await change(current=>{delete current.toolsRetryAt})
          return transfer(token)
        })().finally(()=>{pendingSync=null})
        return pendingSync
      },
      async match(text){
        const s=await load()
        if(!s.enabled)return
        const intent=brain.semantics(text)
        if(intent.protected)return
        const key=normalize(text)
        const plain=key.replace(/^(?:(?:tolong|coba|jalankan|gunakan|pakai|tool)\s+)+/,'').replace(/\s+(?:dong|ya)$/,'')
        const active=s.rows.filter(r=>r.decision==='active')
        const exact=active.find(r=>r.tool.trigger===key&&recipe(r.tool))||
          active.find(r=>r.tool.action==='workflow'&&(r.id===key||r.tool.trigger===plain||r.tool.trigger===key.replace(/^(?:tolong|coba)\s+/,'').replace(/\s+(?:dong|ya)$/,''))&&recipe(r.tool))
        if(exact&&(!intent.steps||exact.tool.steps?.join()===intent.steps.join()))return exact
        let sequence=intent.steps||parseSteps(key),known
        if(library){
          try{
            sequence ||= library.lookup(key)
            if(sequence){
              index(s)
              known=library.find(scope,sequence)
            }
          }catch{ /* fall back to encrypted workflows */ }
        }
        if(sequence){
          const ids=sequence.join(',')
          const matches=active.filter(r=>(!known?.size||known.has(r.id))&&r.tool.action==='workflow'&&recipe(r.tool)&&r.tool.steps.join(',')===ids)
          if(matches.length)return matches.sort((a,b)=>brain.relevance(b,text)-brain.relevance(a,text)||performanceOf(b).score-performanceOf(a).score)[0]
        }
        return active.find(r=>r.tool.action==='skill'&&key.startsWith(r.tool.trigger+': ')&&recipe(r.tool))
      },
      async repair(id,error,ctx){
        const s=await load(),row=s.rows.find(r=>r.id===id)
        if(!s.enabled||s.autoRead===false||!ctx.smart||!ctx.agent||!lab.transient(error)||row?.decision!=='active'||row.rolledBack||
          row.strategy===2||row.tool.action!=='workflow'||!safeRead(row.tool.steps)||!ctx.valid())return false
        ctx.activity('Menguji perbaikan pembacaan pada salinan contoh','agent')
        if(!await compareRepair(row.tool.steps,ctx.signal))return false
        return change(current=>{
          const active=current.rows.find(r=>r.id===id)
          if(!current.enabled||current.autoRead===false||active?.decision!=='active'||active.revision!==row.revision||active.rolledBack||ctx.signal.aborted||!ctx.valid())return false
          active.strategy=2
          current.repairs=(current.repairs||0)+1
          return true
        })
      },
      async used(id,ok=true,local=false,upgraded=false,elapsed){
        return change(s=>{
          const r=s.rows.find(x=>x.id===id)
          if(!s.enabled || r?.decision!=='active')return
          if(ok&&Number.isFinite(elapsed)){r.samples=(r.samples||0)+1;r.costMs=(r.costMs||0)+Math.min(60000,Math.max(0,elapsed))}
          r.outcomes=[...(r.outcomes||[]),Boolean(ok)].slice(-20)
          if(!ok&&!upgraded&&r.strategy===2){
            r.strategy=1;r.rolledBack=true;s.rollbacks=(s.rollbacks||0)+1
          }
          if(ok&&local&&r.tool.action==='workflow'){
            s.reused=(s.reused||0)+1
            s.saved=(s.saved||0)+(r.planEstimate||0)
          }
          if(upgraded)r.failures=0
          else if(ok){r.uses++;r.failures=0}
          else if((r.failures=(r.failures||0)+1)>=2)r.decision='pending'
          touch(r)
          return r.decision
        })
      },
      async enabled(){return (await load()).enabled},
      propose:(tool,source,approved)=>change(s=>put(s,tool,source,approved)),
      async limited(){const s=await load();return s.enabled?require('./smart-router.cjs').available(s.routes,now()):[]},
      async quota(provider){
        const s=await load()
        if(!s.enabled)return
        const last=s.routes?.findLast(r=>r.provider===provider&&r.at>now()-600000)
        return last?.limited?0:last?.quota
      },
      route:({provider,model,kind,limited,ok,quota})=>change(s=>{
        if(!s.enabled)return
        if(!limited)knowledge.count(s,'routes',kind+'/'+provider,ok)
        const label=/^[\w.:/+-]{1,120}$/.test(model)?model:''
        s.routes=[...(s.routes||[]),{provider,model:label,kind,limited,ok,quota,at:now()}].slice(-20)
      }),
      async usage(provider,estimatedTokens,toolCalls,success){
        if(owner)await change(s=>{if(s.cloud)s.events=[...s.events,{eventId:randomUUID(),provider:sourceName(provider),estimatedTokens,toolCalls,success}].slice(-500)})
      },
      async cached(topic){const s=await load();return s.enabled?s.cache.find(x=>x.key===normalize(topic)):undefined},
      remember:(topic,text)=>change(s=>{
        if(!s.enabled)return
        const key=normalize(topic)
        s.cache=[{key,text:text.slice(0,5000),at:now()},...s.cache.filter(x=>x.key!==key)].slice(0,30)
      })
    }
    sessions.set(scope,api)
    return api
  }
  return session
}
module.exports={createTraining}
