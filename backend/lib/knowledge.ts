import { terms } from './terms.js'
import { noteText, requestText } from './privacy.js'

type Pair=[number,number]
export type Note={id:string,text:string,time:number}
export type Knowledge={version:1,at:number,revision:string,
  profile?:{languages:[string,number][],stack:string[],scripts:string[],layout:string[],managers:string[],tests:number,size:string},
  outcomes:Record<string,Pair>,routes:Record<string,Pair>,notes:Note[],gone:string[]}
export type Example={id:string,text:string,action:'steps'|'program',steps?:string[],program?:Record<string,string>,ok:boolean,source:string,at:number}

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
const int=(n:unknown,max=1_000_000):n is number=>Number.isSafeInteger(n)&&(n as number)>=0&&(n as number)<=max
const now=(n:unknown)=>int(n,Date.now()+300_000)&&(n as number)>0
const only=(v:unknown,fields:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k))
const list=(v:unknown,allowed:string[],max:number)=>Array.isArray(v)&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>allowed.includes(x))
const counts=(v:unknown,allowed:string[])=>only(v,allowed)&&Object.values(v as object).every(p=>Array.isArray(p)&&p.length===2&&int(p[1])&&p[1]>0&&int(p[0],p[1]))

export function validKnowledge(value:unknown):value is Knowledge{
  const k=value as Knowledge
  if(!only(k,['version','at','revision','profile','outcomes','routes','notes','gone'])||k.version!==1||!now(k.at)||typeof k.revision!=='string'||!uuid.test(k.revision))return false
  const p=k.profile
  if(p!==undefined&&!(only(p,['languages','stack','scripts','layout','managers','tests','size'])&&
    Array.isArray(p.languages)&&p.languages.length<=8&&p.languages.every(r=>Array.isArray(r)&&r.length===2&&terms.languages.includes(r[0])&&int(r[1]))&&
    list(p.stack,terms.stack,40)&&list(p.scripts,terms.scripts,20)&&list(p.layout,terms.layout,30)&&list(p.managers,terms.managers,9)&&
    int(p.tests)&&terms.sizes.includes(p.size)))return false
  return counts(k.outcomes,terms.outcomes)&&counts(k.routes,terms.routes)&&
    Array.isArray(k.notes)&&k.notes.length<=40&&k.notes.every(n=>only(n,['id','text','time'])&&uuid.test(n.id)&&now(n.time)&&typeof n.text==='string')&&
    Array.isArray(k.gone)&&k.gone.length<=80&&k.gone.every(id=>typeof id==='string'&&uuid.test(id))
}

// The newest device wins for the project profile. Notes and counters from every device are kept.
export function mergeKnowledge(a:Knowledge,b:Knowledge):Knowledge{
  const [last,first]=b.at>a.at||b.at===a.at&&b.revision>a.revision?[b,a]:[a,b]
  const gone=[...new Set([...last.gone,...first.gone])].slice(0,80).sort()
  const notes=new Map<string,Note>()
  for(const n of [...first.notes,...last.notes])if(!gone.includes(n.id)&&noteText(n.text))notes.set(n.id,n)
  const join=(x:Record<string,Pair>,y:Record<string,Pair>)=>{
    const out={...x}
    for(const [k,v] of Object.entries(y))if(!out[k]||v[1]>out[k][1])out[k]=v
    return Object.fromEntries(Object.entries(out).sort(([a],[b])=>a<b?-1:1))
  }
  return {version:1,at:last.at,revision:last.revision,...(last.profile||first.profile?{profile:last.profile||first.profile}:{}),
    outcomes:join(first.outcomes,last.outcomes),routes:join(first.routes,last.routes),
    notes:[...notes.values()].sort((x,y)=>y.time-x.time||x.id.localeCompare(y.id)).slice(0,40),gone}
}

const programs={source:['files','folders','scripts','tests','tree'],filter:['all','suffix'],mode:['list','count','extensions'],order:['asc','desc']}
export function validExample(value:unknown):value is Example{
  const e=value as Example
  if(!only(e,['id','text','action','steps','program','ok','source','at'])||typeof e.id!=='string'||!/^[a-f0-9]{64}$/.test(e.id)||!requestText(e.text)||typeof e.ok!=='boolean'||
    !['local','codex','hermes','mcp'].includes(e.source)||!now(e.at))return false
  if(e.action==='steps')return e.program===undefined&&Array.isArray(e.steps)&&e.steps.length>0&&list(e.steps,terms.steps,5)
  const p=e.program
  return e.action==='program'&&e.steps===undefined&&!!p&&only(p,['source','filter','value','mode','order'])&&
    programs.source.includes(p.source)&&programs.filter.includes(p.filter)&&programs.mode.includes(p.mode)&&programs.order.includes(p.order)&&
    (p.filter==='all'?p.value==='':terms.extensions.includes(p.value))
}
