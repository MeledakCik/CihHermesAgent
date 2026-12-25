import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { createClient, type Client, type InStatement } from '@libsql/client/web'
import { mergeKnowledge, validExample, validKnowledge, type Example, type Knowledge } from './knowledge.js'
import type { Lesson } from './overflow.js'
import { catalog } from './catalog.js'
import { base } from './base.js'
import type { SavedTool, ToolSet } from './tools.js'
import type { Learned } from './learned.js'
import { agree, patternOf, routeOf, validVote, type Route, type Vote } from './shared.js'
import { validReport, type Report } from './reports.js'
import { signalDays, signalKinds, type Signal } from './guard.js'

const tables=['training_results','tool_stats','codebase_memory'] as const
type Table=typeof tables[number]
type Trial={at:number,passed:number,total:number}
type Stats={workflows:number,programs:number,uses:number,failures:number,reused:number,repairs:number}
type Memory={version:1,at:number,revision:string,traits:string[],sequences:string[]}
type RecordSet={project:string,trials:Trial[],stats?:Stats,memory?:Memory,knowledge?:Knowledge,readMemory:boolean}
// Counts and scores here are readable in the Turso dashboard. Names and definitions stay encrypted.
const toolTables=['saved_tools','tool_results','training_runs'] as const
const scoped=['project_knowledge','training_lessons',...toolTables] as const
export const consentVersion='2026-12-14'
// Far above normal use. Keeps one account from filling the shared database.
export const quota={projects:200,lessons:5000,reports:5000,tools:5000,learned:600,signals:20_000,votes:300}
const traits=new Set(['Node.js','Python','Go','Rust','TypeScript','Java','PHP','src','tests','docs','Electron','pnpm','npm','Yarn'])
const validNumber=(n:number,max=1000000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const time=(n:number)=>validNumber(n,Date.now()+300000)&&n>0
const keys=(v:object,fields:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k))
export const projectKey=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v)
export function validate(data:unknown):data is RecordSet{
  const d=data as RecordSet
  if(!keys(d,['project','trials','stats','memory','knowledge','readMemory'])||!projectKey(d.project)||typeof d.readMemory!=='boolean')return false
  if(!Array.isArray(d.trials)||d.trials.length>12||!d.trials.every(t=>keys(t,['at','passed','total'])&&time(t.at)&&validNumber(t.total,512)&&t.total>0&&validNumber(t.passed,t.total)))return false
  const metrics=['workflows','programs','uses','failures','reused','repairs'] as const
  if(d.stats!==undefined&&(!keys(d.stats,[...metrics])||!metrics.every(k=>validNumber(d.stats![k]))))return false
  if(d.knowledge!==undefined&&!(d.readMemory&&validKnowledge(d.knowledge)))return false
  const m=d.memory
  return m===undefined||!!(d.readMemory&&keys(m,['version','at','revision','traits','sequences'])&&m.version===1&&time(m.at)&&typeof m.revision==='string'&&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(m.revision)&&
    Array.isArray(m.traits)&&m.traits.length<=20&&m.traits.every(t=>traits.has(t))&&
    Array.isArray(m.sequences)&&m.sequences.length<=30&&m.sequences.every(s=>typeof s==='string'&&/^[0-5]{2,5}$/.test(s)&&new Set(s).size===s.length))
}

export function createArchive(db:Client,key:Buffer){
  if(key.length!==32)throw Error('Invalid key')
  const id=(...fields:string[])=>createHmac('sha256',key).update(JSON.stringify(fields)).digest('hex')
  const seal=(context:string,data:object)=>{
    const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
    cipher.setAAD(Buffer.from(context))
    return Buffer.concat([iv,cipher.update(JSON.stringify(data)),cipher.final(),cipher.getAuthTag()]).toString('base64')
  }
  const open=(context:string,value:string)=>{
    const input=Buffer.from(value,'base64')
    const cipher=createDecipheriv('aes-256-gcm',key,input.subarray(0,12))
    cipher.setAAD(Buffer.from(context))
    cipher.setAuthTag(input.subarray(-16))
    return JSON.parse(Buffer.concat([cipher.update(input.subarray(12,-16)),cipher.final()]).toString())
  }
  let migration:Promise<unknown>|undefined
  const ready=()=>migration??=db.batch([
    ...[...tables,'project_knowledge'].map(table=>'CREATE TABLE IF NOT EXISTS '+table+' (owner TEXT NOT NULL, project TEXT NOT NULL, revision TEXT NOT NULL, payload TEXT NOT NULL, synced_at INTEGER NOT NULL, PRIMARY KEY(owner,project))'),
    'CREATE TABLE IF NOT EXISTS training_lessons (owner TEXT NOT NULL, project TEXT NOT NULL, pattern TEXT NOT NULL, payload TEXT NOT NULL, changed TEXT NOT NULL, PRIMARY KEY(owner,project,pattern))',
    'CREATE TABLE IF NOT EXISTS training_consent (owner TEXT PRIMARY KEY, version TEXT NOT NULL, granted INTEGER NOT NULL, changed INTEGER NOT NULL)',
    'CREATE TABLE IF NOT EXISTS training_examples (owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(owner,id))',
    "CREATE TABLE IF NOT EXISTS saved_tools (owner TEXT NOT NULL, project TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, version INTEGER NOT NULL, uses INTEGER NOT NULL, passed INTEGER NOT NULL, failed INTEGER NOT NULL, active INTEGER NOT NULL, last INTEGER NOT NULL, synced_at TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(owner,project,id))",
    'CREATE TABLE IF NOT EXISTS tool_results (owner TEXT NOT NULL, project TEXT NOT NULL, tool TEXT NOT NULL, runs INTEGER NOT NULL, passed INTEGER NOT NULL, last INTEGER NOT NULL, synced_at TEXT NOT NULL, PRIMARY KEY(owner,project,tool))',
    'CREATE TABLE IF NOT EXISTS training_runs (owner TEXT NOT NULL, project TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, passed INTEGER NOT NULL, total INTEGER NOT NULL, finished_at TEXT NOT NULL, PRIMARY KEY(owner,project,kind,at))',
    'CREATE TABLE IF NOT EXISTS base_knowledge (id TEXT PRIMARY KEY, title TEXT NOT NULL, keys TEXT NOT NULL, answer TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS tool_catalog (id TEXT PRIMARY KEY, title TEXT NOT NULL, risk TEXT NOT NULL, description TEXT NOT NULL, example TEXT NOT NULL, input_schema TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL)',
    'CREATE TABLE IF NOT EXISTS learned_lessons (owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, changed INTEGER NOT NULL, PRIMARY KEY(owner,id))',
    // Votes hold only fixed words and tool names, a hashed account and a day. shared_blocked is filled by hand.
    'CREATE TABLE IF NOT EXISTS shared_votes (owner TEXT NOT NULL, pattern TEXT NOT NULL, good INTEGER NOT NULL, bad INTEGER NOT NULL, day INTEGER NOT NULL, PRIMARY KEY(owner,pattern))',
    // The switch “Belajar bersama”. No row: this account has not been told yet, and nothing is accepted from it.
    'CREATE TABLE IF NOT EXISTS shared_choice (owner TEXT PRIMARY KEY, sharing INTEGER NOT NULL, changed INTEGER NOT NULL)',
    'CREATE INDEX IF NOT EXISTS shared_votes_pattern ON shared_votes(pattern)',
    'CREATE TABLE IF NOT EXISTS shared_blocked (pattern TEXT PRIMARY KEY)',
    'CREATE TABLE IF NOT EXISTS request_limits (owner TEXT NOT NULL, bucket TEXT NOT NULL, started INTEGER NOT NULL, hits INTEGER NOT NULL, PRIMARY KEY(owner,bucket))',
    'CREATE TABLE IF NOT EXISTS attack_signals (day TEXT NOT NULL, kind TEXT NOT NULL, source TEXT NOT NULL, hits INTEGER NOT NULL, last INTEGER NOT NULL, PRIMARY KEY(day,kind,source))',
    'CREATE TABLE IF NOT EXISTS error_reports (fingerprint TEXT PRIMARY KEY, payload TEXT NOT NULL, hits INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL)'
  ],'write').catch(err=>{migration=undefined;throw err})
  const scope=(user:string,project:string)=>[id('user',user),id('project',user,project)]
  // Compare-and-swap so two devices syncing at once never drop each other's notes.
  async function knowledge(owner:string,project:string,incoming?:Knowledge):Promise<Knowledge|undefined>{
    const context=(revision:unknown)=>['project_knowledge',owner,project,revision].join('/')
    for(let attempt=0;attempt<4;attempt++){
      const row=(await db.execute({sql:'SELECT revision,payload FROM project_knowledge WHERE owner=? AND project=?',args:[owner,project]})).rows[0]
      const saved=row?open(context(row.revision),String(row.payload)) as Knowledge:undefined
      if(!incoming)return saved
      const clean=mergeKnowledge(incoming,incoming)
      let next=saved?mergeKnowledge(saved,clean):clean
      const body=(k:Knowledge)=>JSON.stringify({...k,at:0,revision:''})
      if(saved&&body(next)===body(saved))return saved
      // A merge that matches neither side is a new revision for both.
      if(body(next)!==body(clean)||next.revision!==clean.revision)next={...next,at:next.at+1,revision:randomUUID()}
      const revision=String(next.at).padStart(16,'0')+'-'+next.revision
      const payload=seal(context(revision),next)
      const result=await db.execute(row?
        {sql:'UPDATE project_knowledge SET revision=?,payload=?,synced_at=? WHERE owner=? AND project=? AND revision=?',args:[revision,payload,Date.now(),owner,project,row.revision]}:
        {sql:'INSERT INTO project_knowledge(owner,project,revision,payload,synced_at) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING',args:[owner,project,revision,payload,Date.now()]})
      if(result.rowsAffected)return next
    }
    throw Error('Knowledge is busy')
  }
  const lessonKeys=(user:string,project:string,pattern:string)=>[id('user',user),id('project',user,project),id('pattern',user,project,pattern)]
  return {
    ready,
    async sync(user:string,record:RecordSet){
      if(!user||!validate(record))throw Error('Invalid training record')
      await ready()
      const [owner,project]=scope(user,record.project)
      const all=[...tables,'project_knowledge'].map(t=>'SELECT project FROM '+t+' WHERE owner=?').join(' UNION ')
      const others=await db.execute({sql:'SELECT count(*) AS n FROM ('+all+') WHERE project<>?',args:[owner,owner,owner,owner,project]})
      if(Number(others.rows[0].n)>=quota.projects)throw Error('quota_exceeded')
      const statements:InStatement[]=[]
      const put=(table:Table,revision:string,value:object)=>{
        const payload=seal([table,owner,project,revision].join('/'),value)
        const guard=table==='codebase_memory'?'excluded.revision>'+table+'.revision':'excluded.revision<>'+table+'.revision'
        statements.push({sql:'INSERT INTO '+table+'(owner,project,revision,payload,synced_at) VALUES(?,?,?,?,?) ON CONFLICT(owner,project) DO UPDATE SET revision=excluded.revision,payload=excluded.payload,synced_at=excluded.synced_at WHERE '+guard,args:[owner,project,revision,payload,Date.now()]})
      }
      if(record.trials.length)put('training_results',id('trials',JSON.stringify(record.trials)),record.trials)
      if(record.stats)put('tool_stats',id('stats',JSON.stringify(record.stats)),record.stats)
      if(record.memory)put('codebase_memory',String(record.memory.at).padStart(16,'0')+'-'+record.memory.revision,record.memory)
      const read=record.readMemory?tables:tables.slice(0,2)
      for(const table of read)statements.push({sql:'SELECT revision,payload FROM '+table+' WHERE owner=? AND project=?',args:[owner,project]})
      const results=await db.batch(statements,statements.length>read.length?'write':'read')
      const restored:Partial<Record<Table,unknown>>={}
      for(const [i,table] of read.entries()){
        const row=results[results.length-read.length+i].rows[0]
        if(row)restored[table]=open([table,owner,project,row.revision].join('/'),String(row.payload))
      }
      const known=record.readMemory?await knowledge(owner,project,record.knowledge):undefined
      return {storage:'turso',knowledge:known,trials:restored.training_results||[],stats:restored.tool_stats,memory:restored.codebase_memory}
    },
    async clear(user:string,project:string){
      if(!projectKey(project)||!user)throw Error('Invalid project')
      await ready()
      await db.batch([...tables,'project_knowledge',...toolTables].map(t=>({sql:'DELETE FROM '+t+' WHERE owner=? AND project=?',args:scope(user,project)})),'write')
    },
    // Everything stored for one account, in every project. The consent choice itself goes too.
    async clearAll(user:string){
      if(!user)throw Error('Invalid user')
      await ready()
      // An account that already chose stays off afterwards, so another laptop does not start sending again.
      await db.batch([...[...tables,...scoped,'training_examples','training_consent','learned_lessons','shared_votes'].map(t=>({sql:'DELETE FROM '+t+' WHERE owner=?',args:[id('user',user)]})),
        {sql:'UPDATE shared_choice SET sharing=0,changed=? WHERE owner=?',args:[Date.now(),id('user',user)]}],'write')
    },
    async saveTools(user:string,set:ToolSet){
      await ready()
      const [owner,project]=scope(user,set.project),stamp=new Date().toISOString()
      const used=await db.execute({sql:'SELECT count(*) AS n, count(DISTINCT project) AS p FROM saved_tools WHERE owner=? AND project<>?',args:[owner,project]})
      const scored=await db.execute({sql:'SELECT count(DISTINCT project) AS p FROM (SELECT project FROM tool_results WHERE owner=? AND project<>? UNION SELECT project FROM training_runs WHERE owner=? AND project<>?)',args:[owner,project,owner,project]})
      if(Number(used.rows[0].n)+set.tools.length>quota.tools||Math.max(Number(used.rows[0].p),Number(scored.rows[0].p))>=quota.projects)throw Error('quota_exceeded')
      const statements:InStatement[]=set.tools.map(({id:tool,kind,name,source,definition,...n})=>({
        // A rule belongs to one device. A workflow can exist on several, so the newest use wins.
        sql:'INSERT INTO saved_tools(owner,project,id,kind,version,uses,passed,failed,active,last,synced_at,payload) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(owner,project,id) DO UPDATE SET version=excluded.version,uses=excluded.uses,passed=excluded.passed,failed=excluded.failed,active=excluded.active,last=excluded.last,synced_at=excluded.synced_at,payload=excluded.payload WHERE excluded.kind=\'program\' OR excluded.last>=saved_tools.last',
        args:[owner,project,tool,kind,n.version,n.uses,n.passed,n.failed,n.active?1:0,n.last,stamp,seal(['saved_tools',owner,project,tool].join('/'),{name,source,definition})]
      }))
      for(const tool of set.removed)statements.push({sql:'DELETE FROM saved_tools WHERE owner=? AND project=? AND id=?',args:[owner,project,tool]})
      for(const r of set.results)statements.push({sql:'INSERT INTO tool_results(owner,project,tool,runs,passed,last,synced_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(owner,project,tool) DO UPDATE SET runs=excluded.runs,passed=excluded.passed,last=excluded.last,synced_at=excluded.synced_at WHERE excluded.last>tool_results.last',args:[owner,project,r.tool,r.runs,r.passed,r.last,stamp]})
      for(const r of set.runs)statements.push({sql:'INSERT INTO training_runs(owner,project,kind,at,passed,total,finished_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING',args:[owner,project,r.kind,r.at,r.passed,r.total,new Date(r.at).toISOString()]})
      statements.push({sql:'DELETE FROM training_runs WHERE owner=? AND project=? AND at<(SELECT min(at) FROM (SELECT at FROM training_runs WHERE owner=? AND project=? ORDER BY at DESC LIMIT 200))',args:[owner,project,owner,project]})
      await db.batch(statements,'write')
    },
    async listTools(user:string,key:string){
      await ready()
      const args=scope(user,key),[owner,project]=args
      const [tools,results,runs]=await db.batch([
        {sql:'SELECT id,kind,version,uses,passed,failed,active,last,payload FROM saved_tools WHERE owner=? AND project=? ORDER BY synced_at DESC LIMIT 400',args},
        {sql:'SELECT tool,runs,passed,last FROM tool_results WHERE owner=? AND project=? ORDER BY last DESC',args},
        {sql:'SELECT kind,at,passed,total FROM training_runs WHERE owner=? AND project=? ORDER BY at DESC LIMIT 200',args}
      ],'read')
      return {
        tools:tools.rows.map(r=>({id:r.id,kind:r.kind,version:r.version,uses:r.uses,passed:r.passed,failed:r.failed,active:r.active===1,last:r.last,
          ...open(['saved_tools',owner,project,r.id].join('/'),String(r.payload)) as Pick<SavedTool,'name'|'source'|'definition'>})),
        results:results.rows.map(r=>({tool:r.tool,runs:r.runs,passed:r.passed,last:r.last})),
        runs:runs.rows.map(r=>({kind:r.kind,at:r.at,passed:r.passed,total:r.total}))
      }
    },
    // Public definitions, written at deploy. The enabled switch set by hand in the dashboard is kept.
    async seedCatalog(){
      await ready()
      const stamp=new Date().toISOString()
      await db.batch(catalog.map(t=>({sql:'INSERT INTO tool_catalog(id,title,risk,description,example,input_schema,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,risk=excluded.risk,description=excluded.description,example=excluded.example,input_schema=excluded.input_schema,updated_at=excluded.updated_at',
        args:[t.id,t.title,t.risk,t.description,t.example,JSON.stringify(t.schema),stamp]})),'write')
    },
    async listCatalog(){
      await ready()
      return (await db.execute('SELECT id,enabled FROM tool_catalog ORDER BY id')).rows.map(r=>({id:String(r.id),enabled:r.enabled!==0}))
    },
    // Answers about the app itself. A text edited by hand in the dashboard is kept.
    async seedBase(){
      await ready()
      const stamp=new Date().toISOString()
      await db.batch(base.map(e=>({sql:'INSERT INTO base_knowledge(id,title,keys,answer,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO NOTHING',args:[e.id,e.title,JSON.stringify(e.keys),e.answer,stamp]})),'write')
    },
    async listBase(){
      await ready()
      return (await db.execute('SELECT id,title,keys,answer,enabled FROM base_knowledge ORDER BY id LIMIT 200')).rows.map(r=>({id:String(r.id),title:String(r.title),keys:JSON.parse(String(r.keys)) as string[],answer:String(r.answer),enabled:r.enabled!==0}))
    },
    async saveLessons(rows:Lesson[]){
      await ready()
      if(!rows.length)return
      const used=await db.execute({sql:'SELECT count(*) AS n FROM training_lessons WHERE owner=?',args:[id('user',rows[0].user_id)]})
      if(Number(used.rows[0].n)+rows.length>quota.lessons)throw Error('quota_exceeded')
      await db.batch(rows.map(row=>{
        const keys=lessonKeys(row.user_id,row.workspace_path,row.pattern)
        return {sql:'INSERT INTO training_lessons(owner,project,pattern,payload,changed) VALUES(?,?,?,?,?) ON CONFLICT(owner,project,pattern) DO UPDATE SET payload=excluded.payload,changed=excluded.changed WHERE excluded.changed>=training_lessons.changed',
          args:[...keys,seal(['training_lessons',...keys].join('/'),row),row.updated_at]}
      }),'write')
    },
    async listLessons(user:string,workspace:string|null){
      await ready()
      const rows=(await db.execute({sql:'SELECT owner,project,pattern,payload FROM training_lessons WHERE owner=?'+(workspace===null?'':' AND project=?')+' ORDER BY changed DESC LIMIT 500',
        args:workspace===null?[id('user',user)]:[id('user',user),id('project',user,workspace)]})).rows
      return rows.map(r=>open(['training_lessons',r.owner,r.project,r.pattern].join('/'),String(r.payload)) as Lesson)
    },
    async removeLessons(user:string,workspace:string,pattern:string|null){
      await ready()
      const [owner,project,key]=lessonKeys(user,workspace,pattern||'')
      await db.execute({sql:'DELETE FROM training_lessons WHERE owner=? AND project=?'+(pattern===null?'':' AND pattern=?'),args:pattern===null?[owner,project]:[owner,project,key]})
    },
    // The newest change per lesson wins. A cancelled lesson overwrites its wording with only an id and a time.
    async learned(user:string,rows:Learned[]){
      if(!user)throw Error('Invalid user')
      await ready()
      const owner=id('user',user),now=Date.now()
      const statements:InStatement[]=rows.map(({at,...row})=>{
        const key=id('learned',user,row.id)
        // A device clock that runs ahead must not win from every later change.
        return {sql:'INSERT INTO learned_lessons(owner,id,payload,changed) VALUES(?,?,?,?) ON CONFLICT(owner,id) DO UPDATE SET payload=excluded.payload,changed=excluded.changed WHERE excluded.changed>learned_lessons.changed',
          args:[owner,key,seal(['learned_lessons',owner,key].join('/'),row),Math.min(at,now)]}
      })
      if(rows.length)statements.push({sql:'DELETE FROM learned_lessons WHERE owner=? AND id NOT IN (SELECT id FROM learned_lessons WHERE owner=? ORDER BY changed DESC LIMIT '+quota.learned+')',args:[owner,owner]})
      statements.push({sql:'SELECT id,payload,changed FROM learned_lessons WHERE owner=? ORDER BY changed DESC',args:[owner]})
      const results=await db.batch(statements,rows.length?'write':'read')
      return results[results.length-1].rows.map(r=>({...open(['learned_lessons',owner,r.id].join('/'),String(r.payload)),at:Number(r.changed)}) as Learned)
    },
    // null until this account has been told about it.
    async sharing(user:string):Promise<boolean|null>{
      await ready()
      const row=(await db.execute({sql:'SELECT sharing FROM shared_choice WHERE owner=?',args:[id('user',user)]})).rows[0]
      return row?Number(row.sharing)===1:null
    },
    async setSharing(user:string,on:boolean){
      if(!user||typeof on!=='boolean')throw Error('Invalid choice')
      await ready()
      const owner=id('user',user)
      await db.batch([{sql:'INSERT INTO shared_choice(owner,sharing,changed) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET sharing=excluded.sharing,changed=excluded.changed',args:[owner,on?1:0,Date.now()]},
        ...(on?[]:[{sql:'DELETE FROM shared_votes WHERE owner=?',args:[owner]}])],'write')
    },
    async saveVotes(user:string,votes:Vote[],now=Date.now()){
      if(!user||!votes.every(validVote))throw Error('Invalid votes')
      await ready()
      const owner=id('user',user),day=Math.floor(now/86400000)
      if(!votes.length)return 0
      // The choice is part of each write, so a switch turned off on another laptop holds. The first day of a vote is kept.
      const results=await db.batch([...votes.map(v=>({
        sql:'INSERT INTO shared_votes(owner,pattern,good,bad,day) SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM shared_choice WHERE owner=? AND sharing=1) ON CONFLICT(owner,pattern) DO UPDATE SET good=excluded.good,bad=excluded.bad',
        args:[owner,patternOf(v),v.good,v.bad,day,owner]
      })),{sql:'DELETE FROM shared_votes WHERE owner=? AND pattern NOT IN (SELECT pattern FROM shared_votes WHERE owner=? ORDER BY day DESC,pattern LIMIT '+quota.votes+')',args:[owner,owner]}],'write')
      return results.slice(0,-1).reduce((n,r)=>n+r.rowsAffected,0)
    },
    // Counted again on every read, so a withdrawn vote also withdraws a pattern that no longer has enough accounts.
    async sharedRoutes(now=Date.now()){
      await ready()
      const rows=(await db.execute({sql:'SELECT pattern,sum(good>bad) AS up,count(*) AS n FROM shared_votes WHERE day<=? AND pattern NOT IN (SELECT pattern FROM shared_blocked) GROUP BY pattern HAVING up>=? AND up>=n*? ORDER BY up DESC,pattern LIMIT 1000',
        args:[Math.floor(now/86400000)-agree.days,agree.accounts,agree.share]})).rows
      const best=new Map<string,Route>()
      for(const row of rows){
        const route=routeOf(String(row.pattern))
        if(route&&!best.has(route.words.join()))best.set(route.words.join(),route)
      }
      return [...best.values()].slice(0,300)
    },
    async consent(user:string){
      await ready()
      const row=(await db.execute({sql:'SELECT version,granted,changed FROM training_consent WHERE owner=?',args:[id('user',user)]})).rows[0]
      return row?{granted:row.granted===1&&row.version===consentVersion,version:String(row.version),at:Number(row.changed)}:{granted:false,version:'',at:0}
    },
    // Withdrawing consent removes the examples in the same transaction.
    async setConsent(user:string,granted:boolean){
      await ready()
      const owner=id('user',user)
      await db.batch([
        {sql:'INSERT INTO training_consent(owner,version,granted,changed) VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET version=excluded.version,granted=excluded.granted,changed=excluded.changed',args:[owner,consentVersion,granted?1:0,Date.now()]},
        ...(granted?[]:[{sql:'DELETE FROM training_examples WHERE owner=?',args:[owner]}])
      ],'write')
    },
    async addExamples(user:string,rows:Example[]){
      if(!rows.every(validExample))throw Error('Invalid examples')
      await ready()
      const owner=id('user',user)
      if(!rows.length)return 0
      // The consent check is part of each insert, so a withdrawal cannot race with it.
      const results=await db.batch([...rows.map(row=>({
        sql:'INSERT INTO training_examples(owner,id,payload,created) SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM training_consent WHERE owner=? AND granted=1 AND version=?) ON CONFLICT(owner,id) DO NOTHING',
        args:[owner,row.id,seal(['training_examples',owner,row.id].join('/'),row),row.at,owner,consentVersion]
      })),{sql:'DELETE FROM training_examples WHERE owner=? AND id NOT IN (SELECT id FROM training_examples WHERE owner=? ORDER BY created DESC LIMIT 500)',args:[owner,owner]}],'write')
      return results.slice(0,-1).reduce((n,r)=>n+r.rowsAffected,0)
    },
    // One atomic statement, so parallel requests cannot slip past the limit.
    async hit(user:string,bucket:string,max:number,window:number,now=Date.now()){
      await ready()
      const row=(await db.execute({sql:'INSERT INTO request_limits(owner,bucket,started,hits) VALUES(?,?,?,1) ON CONFLICT(owner,bucket) DO UPDATE SET hits=CASE WHEN started<=? THEN 1 ELSE hits+1 END, started=CASE WHEN started<=? THEN excluded.started ELSE started END RETURNING started,hits',
        args:[id('user',user),bucket,now,now-window,now-window]})).rows[0]
      return Number(row.hits)>max?Math.max(1,Math.ceil((Number(row.started)+window-now)/1000)):0
    },
    // Only for the throwaway account of the deploy check.
    async forgetChoice(user:string){
      await ready()
      await db.execute({sql:'DELETE FROM shared_choice WHERE owner=?',args:[id('user',user)]})
    },
    async forgetLimits(user:string){
      await ready()
      await db.execute({sql:'DELETE FROM request_limits WHERE owner=?',args:[id('user',user)]})
    },
    // The day is part of the code, so the same source cannot be followed from one day to the next.
    async saveSignal(kind:Signal,source:string,now=Date.now()){
      if(!signalKinds.includes(kind))throw Error('Invalid signal')
      await ready()
      const day=new Date(now).toISOString().slice(0,10),code=id('signal',day,source).slice(0,32)
      await db.batch([
        {sql:'DELETE FROM attack_signals WHERE day<?',args:[new Date(now-signalDays*86_400_000).toISOString().slice(0,10)]},
        {sql:'INSERT INTO attack_signals(day,kind,source,hits,last) SELECT ?,?,?,1,? WHERE (SELECT count(*) FROM attack_signals)<? OR EXISTS(SELECT 1 FROM attack_signals WHERE day=? AND kind=? AND source=?) ON CONFLICT(day,kind,source) DO UPDATE SET hits=hits+1,last=excluded.last',
          args:[day,kind,code,now,quota.signals,day,kind,code]}
      ],'write')
    },
    async listSignals(){
      await ready()
      return (await db.execute('SELECT day,kind,count(*) AS sources,sum(hits) AS hits FROM attack_signals GROUP BY day,kind ORDER BY day DESC,kind')).rows
        .map(r=>({day:String(r.day),kind:String(r.kind),sources:Number(r.sources),hits:Number(r.hits)}))
    },
    // Equal crashes are counted together. Nothing here points to an account.
    async saveReports(reports:Report[],now=Date.now()){
      if(!reports.every(validReport))throw Error('Invalid reports')
      await ready()
      await db.batch(reports.map(({count,...r})=>{
        const body=JSON.stringify({version:r.version,os:r.os,kind:r.kind,name:r.name,code:r.code,frames:r.frames})
        return {sql:'INSERT INTO error_reports(fingerprint,payload,hits,first,last) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM error_reports)<? OR EXISTS(SELECT 1 FROM error_reports WHERE fingerprint=?) ON CONFLICT(fingerprint) DO UPDATE SET hits=hits+excluded.hits,last=excluded.last',
          args:[id('report',body),body,count,now,now,quota.reports,id('report',body)]}
      }),'write')
    },
    async listReports(limit=50){
      await ready()
      return (await db.execute({sql:'SELECT payload,hits,first,last FROM error_reports ORDER BY hits DESC,last DESC LIMIT ?',args:[limit]})).rows
        .map(r=>({...JSON.parse(String(r.payload)) as Omit<Report,'count'>,hits:Number(r.hits),first:Number(r.first),last:Number(r.last)}))
    },
    // Dataset for an own model. Carries no account, project or time.
    async exportExamples(){
      await ready()
      const rows=(await db.execute({sql:'SELECT e.owner,e.id,e.payload FROM training_examples e JOIN training_consent c ON c.owner=e.owner WHERE c.granted=1 AND c.version=? ORDER BY e.id',args:[consentVersion]})).rows
      const unique=new Map<string,object>()
      for(const r of rows){
        const {text,action,steps,program,ok}=open(['training_examples',r.owner,r.id].join('/'),String(r.payload)) as Example
        const item={text,action,...(steps?{steps}:{program}),ok}
        unique.set(JSON.stringify(item),item)
      }
      return [...unique.values()]
    }
  }
}
let store:ReturnType<typeof createArchive>|undefined
export function archive(){
  const url=process.env.TURSO_DATABASE_URL?.trim(),authToken=process.env.TURSO_AUTH_TOKEN?.trim()
  const key=Buffer.from(process.env.CIK_TRAINING_KEY?.trim()||'','base64')
  if(!url||!/^libsql:\/\/[a-z0-9.-]+\.turso\.io$/i.test(url)||!authToken||key.length!==32)return null
  return store??=createArchive(createClient({url,authToken,fetch:(input:RequestInfo|URL,init?:RequestInit)=>fetch(input,{...init,signal:AbortSignal.timeout(7500)})}),key)
}
