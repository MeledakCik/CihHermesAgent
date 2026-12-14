// A crash report is a fixed shape without free text. Error messages, paths and account data have no field here.
export const kinds=['main','promise','renderer','view','renderer-gone','child-gone','update'] as const
const names=['Error','TypeError','RangeError','ReferenceError','SyntaxError','URIError','EvalError','AggregateError','AssertionError','AbortError','TimeoutError','NotFoundError','InvalidStateError','DataCloneError','QuotaExceededError','SecurityError']
const reasons=['clean-exit','abnormal-exit','killed','crashed','oom','launch-failed','integrity-failure','memory-eviction']
export type Report={version:string,os:string,kind:typeof kinds[number],name:string,code?:string,frames:string[],count:number}
const fields=['version','os','kind','name','code','frames','count']
export function validReport(value:unknown):value is Report{
  const r=value as Report
  return !!r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).every(k=>fields.includes(k))&&
    typeof r.version==='string'&&/^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(r.version)&&
    typeof r.os==='string'&&/^(?:win32|darwin|linux) \d{1,3}(?:\.\d{1,6}){0,3}$/.test(r.os)&&
    kinds.includes(r.kind)&&names.includes(r.name)&&
    (r.code===undefined||typeof r.code==='string'&&(reasons.includes(r.code)||/^(?:E[A-Z0-9]{2,20}|ERR_[A-Z0-9_]{2,50})$/.test(r.code)))&&
    Array.isArray(r.frames)&&r.frames.length<=8&&r.frames.every(f=>typeof f==='string'&&/^(?:electron|app)\/[\w-]{1,60}\.(?:cjs|js):\d{1,7}:\d{1,7}$/.test(f))&&
    Number.isSafeInteger(r.count)&&r.count>=1&&r.count<=1000
}
