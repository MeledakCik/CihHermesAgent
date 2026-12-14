// A report has a fixed shape. The message of an error is never read, because it can contain file names or input.
const names=new Set(['TypeError','RangeError','ReferenceError','SyntaxError','URIError','EvalError','AggregateError','AssertionError','AbortError','TimeoutError','NotFoundError','InvalidStateError','DataCloneError','QuotaExceededError','SecurityError'])
const kinds=new Set(['main','promise','renderer','view','renderer-gone','child-gone','update'])
const reasons=new Set(['abnormal-exit','killed','crashed','oom','launch-failed','integrity-failure','memory-eviction'])
const codeOf=code=>typeof code==='string'&&(reasons.has(code)||/^(?:E[A-Z0-9]{2,20}|ERR_[A-Z0-9_]{2,50})$/.test(code))?code:undefined
// Only files that ship with the app. Anything else in a stack is skipped.
function framesOf(stack,root){
  const base=root.replace(/\\/g,'/').replace(/\/$/,'').toLowerCase()+'/'
  const frames=[]
  for(const line of String(stack||'').slice(0,20000).split('\n').slice(0,60)){
    const m=/(?:\(|at |@|^\s*)((?:file:\/\/\/)?[^()]+?):(\d{1,7}):(\d{1,7})\)?\s*$/.exec(line)
    if(!m)continue
    let file=m[1].replace(/^.*?(?=file:\/\/\/|[a-z]:[\\/]|\/)/i,'')
    try{file=file.startsWith('file:///')?decodeURIComponent(file.slice(8)):file}catch{continue}
    file=file.replace(/\\/g,'/')
    if(!file.toLowerCase().startsWith(base))continue
    const part=/^(electron|dist\/assets)\/([\w-]{1,60}\.(?:cjs|js))$/.exec(file.slice(base.length))
    if(part)frames.push((part[1]==='electron'?'electron/':'app/')+part[2]+':'+m[2]+':'+m[3])
    if(frames.length===8)break
  }
  return frames
}
function describe(kind,error,{root,version,os}){
  if(!kinds.has(kind)||!/^\d+\.\d+\.\d+$/.test(version))return
  const code=codeOf(error?.code)
  const release=/^\d{1,3}(?:\.\d{1,6}){0,3}/.exec(os.release)?.[0]||'0'
  return {version,os:os.platform+' '+release,kind,name:names.has(error?.name)?error.name:'Error',...(code?{code}:{}),frames:framesOf(error?.stack,root)}
}
function createReporter({file,root,version,os={platform:process.platform,release:require('node:os').release()},read,write,serialize,request=fetch,now=Date.now}){
  const blank={enabled:true,rows:[],day:0,sent:0}
  let waitUntil=0,sending
  const load=async()=>{const s=await read(file,blank);return {...blank,...s,rows:Array.isArray(s?.rows)?s.rows:[]}}
  const change=fn=>serialize(async()=>{const s=await load();const result=fn(s);await write(file,s);return result})
  const keyOf=r=>JSON.stringify({...r,count:0})
  const api={
    async record(kind,error){
      const report=describe(kind,error,{root,version,os})
      if(!report)return false
      return change(s=>{
        if(!s.enabled)return false
        const key=keyOf(report),same=s.rows.find(r=>keyOf(r)===key)
        if(same)same.count=Math.min(1000,same.count+1)
        else s.rows=[...s.rows,{...report,count:1}].slice(-20)
        return true
      })
    },
    settings:async()=>{const s=await load();return {enabled:s.enabled,waiting:s.rows.length}},
    choose:enabled=>change(s=>{if(typeof enabled!=='boolean')throw Error('Pilihan tidak valid.');s.enabled=enabled;if(!enabled)s.rows=[]}),
    // Sends at most ten different problems per request and a few requests a day.
    flush(token){
      return sending??=(async()=>{
        const s=await load(),day=Math.floor(now()/86400000)
        if(!token||!s.enabled||!s.rows.length||now()<waitUntil||s.day===day&&s.sent>=8)return false
        const rows=s.rows.slice(0,10)
        // Wait first, so a server that fails never gets a burst of retries.
        waitUntil=now()+900000
        const res=await request('https://cikharmes-be.vercel.app/api/errors',{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},
          redirect:'error',signal:AbortSignal.timeout(12000),body:JSON.stringify({reports:rows})})
        // A report that the server refuses will never be accepted later.
        if(!res.ok&&res.status!==400)return false
        await change(current=>{
          for(const sent of rows){
            const row=current.rows.find(r=>keyOf(r)===keyOf(sent))
            if(row)row.count-=sent.count
          }
          current.rows=current.rows.filter(r=>r.count>0)
          current.sent=current.day===day?current.sent+1:1
          current.day=day
        })
        return res.ok
      })().catch(()=>false).finally(()=>{sending=undefined})
    }
  }
  return api
}
module.exports={createReporter,describe,framesOf}
