import { terms } from './terms.js'
import { catalog } from './catalog.js'
import { privateText } from './privacy.js'

// Keep the limits in step with electron/tool-sync.cjs.
const max={tools:240,results:200,runs:30,removed:200}
export type SavedTool={id:string,kind:'program'|'workflow',name:string,source:string,version:number,uses:number,passed:number,failed:number,last:number,active:boolean,
  definition:{program?:Record<string,string>,steps?:string[]}}
export type ToolResult={tool:string,runs:number,passed:number,last:number}
export type Run={kind:string,at:number,passed:number,total:number}
export type ToolSet={project:string,tools:SavedTool[],results:ToolResult[],runs:Run[],removed:string[]}

const only=(v:unknown,fields:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k))
const int=(n:unknown,limit=1_000_000_000):n is number=>Number.isSafeInteger(n)&&(n as number)>=0&&(n as number)<=limit
const time=(n:unknown)=>int(n,Date.now()+300_000)
const toolId=/^(?:[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/
const id=(v:unknown):v is string=>typeof v==='string'&&toolId.test(v)
const known=new Set(catalog.map(t=>t.id))
const label=(v:unknown,size:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=size&&/^[\p{L}\p{M}\d ,()+'._-]+$/u.test(v)&&!privateText(v)
const list=<T>(v:unknown,size:number,check:(x:T)=>boolean)=>Array.isArray(v)&&v.length<=size&&v.every(check)
// A rule may only filter on a public file extension, never on a word that could be part of a file name.
function program(p:Record<string,string>|undefined){
  return only(p,['source','filter','value','mode','order'])&&['files','folders','scripts','tests','tree'].includes(p!.source)&&['list','count','extensions'].includes(p!.mode)&&
    ['asc','desc'].includes(p!.order)&&(p!.filter==='all'?p!.value==='':p!.filter==='suffix'&&terms.extensions.includes(p!.value))
}
export function validTool(t:SavedTool){
  if(!only(t,['id','kind','name','source','version','uses','passed','failed','last','active','definition'])||!id(t.id)||!label(t.name,80)||!label(t.source,60)||
    !int(t.version)||!int(t.uses)||!int(t.passed)||!int(t.failed)||!time(t.last)||typeof t.active!=='boolean'||!only(t.definition,['program','steps']))return false
  const {steps}=t.definition
  return t.kind==='program'?steps===undefined&&program(t.definition.program):
    t.kind==='workflow'&&t.definition.program===undefined&&Array.isArray(steps)&&steps.length>0&&steps.length<=5&&new Set(steps).size===steps.length&&steps.every(s=>known.has(s))
}
export function validToolSet(value:unknown):value is Omit<ToolSet,'project'>&{project:string}{
  const d=value as ToolSet
  return only(d,['project','tools','results','runs','removed'])&&typeof d.project==='string'&&/^[0-9a-f]{24}$/.test(d.project)&&
    list(d.tools,max.tools,validTool)&&new Set(d.tools.map(t=>t.id)).size===d.tools.length&&
    list<ToolResult>(d.results,max.results,r=>only(r,['tool','runs','passed','last'])&&known.has(r.tool)&&int(r.runs)&&int(r.passed,r.runs)&&time(r.last))&&
    list<Run>(d.runs,max.runs,r=>only(r,['kind','at','passed','total'])&&['agent','tools','computer','remote'].includes(r.kind)&&time(r.at)&&int(r.total,512)&&r.total>0&&int(r.passed,r.total))&&
    list<string>(d.removed,max.removed,id)
}
