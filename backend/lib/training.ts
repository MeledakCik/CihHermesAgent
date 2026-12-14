import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'
import { createClient, type Client, type InStatement } from '@libsql/client/web'

const tables=['training_results','tool_stats','codebase_memory'] as const
type Table=typeof tables[number]
type Trial={at:number,passed:number,total:number}
type Stats={workflows:number,programs:number,uses:number,failures:number,reused:number,repairs:number}
type Memory={version:1,at:number,revision:string,traits:string[],sequences:string[]}
type RecordSet={project:string,trials:Trial[],stats?:Stats,memory?:Memory,readMemory:boolean}
const traits=new Set(['Node.js','Python','Go','Rust','TypeScript','Java','PHP','src','tests','docs','Electron','pnpm','npm','Yarn'])
const validNumber=(n:number,max=1000000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const time=(n:number)=>validNumber(n,Date.now()+300000)&&n>0
const keys=(v:object,fields:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k))
export const projectKey=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{24}$/.test(v)
export function validate(data:unknown):data is RecordSet{
  const d=data as RecordSet
  if(!keys(d,['project','trials','stats','memory','readMemory'])||!projectKey(d.project)||typeof d.readMemory!=='boolean')return false
  if(!Array.isArray(d.trials)||d.trials.length>12||!d.trials.every(t=>keys(t,['at','passed','total'])&&time(t.at)&&validNumber(t.total,512)&&t.total>0&&validNumber(t.passed,t.total)))return false
  const metrics=['workflows','programs','uses','failures','reused','repairs'] as const
  if(d.stats!==undefined&&(!keys(d.stats,[...metrics])||!metrics.every(k=>validNumber(d.stats![k]))))return false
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
  const ready=()=>migration??=db.batch(tables.map(table=>'CREATE TABLE IF NOT EXISTS '+table+' (owner TEXT NOT NULL, project TEXT NOT NULL, revision TEXT NOT NULL, payload TEXT NOT NULL, synced_at INTEGER NOT NULL, PRIMARY KEY(owner,project))'),'write').catch(err=>{migration=undefined;throw err})
  const scope=(user:string,project:string)=>[id('user',user),id('project',user,project)]
  return {
    ready,
    async sync(user:string,record:RecordSet){
      if(!user||!validate(record))throw Error('Invalid training record')
      await ready()
      const [owner,project]=scope(user,record.project)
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
      return {storage:'turso',trials:restored.training_results||[],stats:restored.tool_stats,memory:restored.codebase_memory}
    },
    async clear(user:string,project:string){
      if(!projectKey(project)||!user)throw Error('Invalid project')
      await ready()
      await db.batch(tables.map(t=>({sql:'DELETE FROM '+t+' WHERE owner=? AND project=?',args:scope(user,project)})),'write')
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
