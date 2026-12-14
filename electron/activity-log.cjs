const path=require('node:path')
const fs=require('node:fs/promises')
const {structuredPatch,parsePatch}=require('diff')
const {cleanLine}=require('./agent-terminal.cjs')
const {tasks}=require('./workspace-tools.cjs')

const hidden='[baris sensitif disamarkan]'
const kinds={terminal:'Perintah terminal',file:'Perubahan file',browser:'Browser',desktop:'Komputer',tool:'Tool',training:'Training'}
function safeLine(text){
  const line=cleanLine(String(text))
  return /(?:\b(?:pw|pwd|sandi|token|otp|passphrase|credential|sessionid)\b|access[_-]?token|refresh[_-]?token|[\w.+-]+@[\w.-]+\.\w+|:\/\/\S+[?&]\S+=|\b[A-Za-z0-9_-]{48,}\b)/i.test(line)?hidden:line
}
function safeOutput(text){
  if(typeof text!=='string')return ''
  if(/-----BEGIN [^-]*PRIVATE KEY-----/.test(text))return hidden
  const tail=text.length>16000?text.slice(-16000).replace(/^[^\n]*/,'…'):text
  return tail.split(/\r?\n/).map(safeLine).join('\n').slice(-10000)
}
// Store only trusted labels and counters. Never serialize terminal input, output, patches or provider IDs.
function history(rows){
  if(!Array.isArray(rows))return []
  return rows.slice(-40).flatMap((r,i)=>{
    if(!r||!Object.hasOwn(kinds,r.kind))return []
    const row={id:String(i),kind:r.kind,label:kinds[r.kind],state:['ok','failed'].includes(r.state)?r.state:'stopped',archived:true}
    if(typeof r.step==='string'&&Object.hasOwn(tasks,r.step)){row.step=r.step;row.label=tasks[r.step][0]}
    if(r.kind==='file'&&typeof r.label==='string'&&safeName(r.label))row.label=r.label
    for(const k of ['ms','added','removed','code'])if(Number.isSafeInteger(r[k]))row[k]=r[k]
    return [row]
  })
}
function safeName(name){
  return name.length<=240&&!path.isAbsolute(name)&&!name.split(/[\\/]/).some(v=>!v||/^(?:\.|build$|release$|dist$|node_modules$|vendor$|coverage$|target$)|[:\r\n]|secret|credentials?|password|token|private|\.env|\.key$|\.pem$|\.pfx$|\.secure$/i.test(v))&&safeLine(name)===name
}
const codeFile=name=>safeName(name)&&!/(?:-lock\.json|\.min\.\w+)$/i.test(name)&&/\.(?:[cm]?[jt]sx?|css|html|vue|md|json|py|go|java|rs|php|sql|scss|svelte|kt|cs|swift|rb|tsx)$/i.test(name)
async function readCode(root,name){
  if(!codeFile(name))return
  const file=path.join(root,name)
  try{
    if(path.relative(await fs.realpath(root),await fs.realpath(file))!==name)return
    const info=await fs.lstat(file)
    if(!info.isFile()||info.size>96000||info.nlink!==1)return
    const text=await fs.readFile(file,'utf8')
    if(!text.includes('\0')&&text.length<=96000)return text.replace(/\r\n/g,'\n')
  }catch{ /* inaccessible files have no preview */ }
}
// Bounded, volatile pre-image for providers that report only filenames after writing.
async function projectSnapshot(folder,signal){
  const result=new Map()
  const queue=['']
  let budget=2_000_000, scanned=0
  const until=Date.now()+450
  while(queue.length&&budget>0&&scanned++<45&&!signal?.aborted){
    const dir=queue.shift()
    const entries=await fs.readdir(path.join(folder,dir),{withFileTypes:true}).catch(()=>[])
    if(!dir&&!entries.some(e=>/^(?:\.git|package\.json|go\.mod|pyproject\.toml|Cargo\.toml|composer\.json|src|pom\.xml|index\.html)$/i.test(e.name)))break
    for(const e of entries.slice(0,650)){
      if(Date.now()>until||signal?.aborted||result.size>=300||budget<=0)return result
      const name=path.join(dir,e.name)
      if(e.isDirectory()&&safeName(name)&&queue.length<50)queue.push(name)
      if(!e.isFile()||!codeFile(name))continue
      const text=await readCode(folder,name)
      if(text!==undefined){budget-=Buffer.byteLength(text);result.set(name,text)}
    }
  }
  return result
}
function preview(hunks){
  let added=0,removed=0,clipped=false,chars=0
  const lines=[]
  for(const h of hunks||[]){
    let old=h.oldStart,next=h.newStart
    for(const raw of h.lines){
      const mark=raw[0]
      if(!['+','-',' '].includes(mark))continue
      if(mark==='+')added++
      if(mark==='-')removed++
      const n=mark==='-'?old:next
      if(mark!=='+')old++
      if(mark!=='-')next++
      if(lines.length>=160||chars>=14000){clipped=true;continue}
      const text=safeLine(raw.slice(1))
      chars+=text.length
      lines.push({mark,n,text})
    }
  }
  return lines.length?{added,removed,lines,clipped}:{}
}
async function filePreview(root,name,before,change,patch){
  if(!codeFile(name))return {}
  const prior=before.get(name)
  const after=change==='delete'?'':await readCode(root,name)
  before.delete(name)
  if(after!==undefined&&change!=='delete'&&before.size<300)before.set(name,after)
  if(typeof patch==='string'&&patch.length<120000){
    const parsed=parsePatch(patch)
    if(parsed.length===1&&parsed[0].hunks.length)return preview(parsed[0].hunks)
  }
  const from=prior??(change==='add'?'':undefined)
  if(from===undefined||after===undefined)return {}
  return preview(structuredPatch(name,name,from,after,'','',{context:2,timeout:40,maxEditLength:1500})?.hunks)
}
function activityLog({workspace,emit,now=Date.now,secrets=[]}){
  function redact(text){
    for(const value of secrets)if(value?.length>=3)text=text.split(value).join('[disamarkan]')
    return text
  }
  let serial=0,before=new Map(),sequence=Promise.resolve(),onlyReads=true
  const open=new Map(),finished=new Set(),observations=[]
  function start(kind,label,step){
    const began=now()
    let row={id:String(++serial),kind,label:redact(safeLine(label)).slice(0,260),state:'running',started:began,...(step?{step}:{})}
    emit(row)
    return (state,detail={})=>{
      if(row.state!=='running')return
      row={...row,...detail,state,ms:Math.max(0,now()-began)}
      if(detail.log!==undefined)row.log=redact(safeOutput(detail.log))
      if(row.lines&&secrets.length)row.lines=row.lines.map(l=>({...l,text:redact(l.text)}))
      emit(row)
    }
  }
  function record(r,a){
    const item=r.item||r, done=r.type==='item.completed'||r.type==='tool_result'
    const key=String(item.tool_use_id||item.id||item.name||item.type)
    const pending=open.get(key)
    const kind=pending?.kind||(a.kind==='agent'?'tool':a.kind)
    const failed=!!item.is_error||['error','failed','declined','cancelled'].includes(item.status)||(Number.isInteger(item.exit_code)&&item.exit_code!==0)
    if(kind!=='terminal'||failed)onlyReads=false
    const state=failed?'failed':'ok'
    if(!done)finished.delete(key)
    if(done&&finished.has(key)&&(item.id||item.tool_use_id))return
    if(done)finished.add(key)
    const input=item.input||item.arguments
    const edit=kind==='file'&&/write|edit|patch/i.test(item.name||'')&&(input?.path||input?.file_path)
    const changes=Array.isArray(item.changes)&&item.changes.length?item.changes.slice(0,24):pending?.changes||(edit?[{path:edit,kind:'update'}]:[])
    if(!done&&kind==='file'&&item.type==='file_change'&&!changes.length){
      open.set(key,{kind,changes})
      return
    }
    if(changes.length&&kind==='file'){
      if(done){
        if(pending?.update)pending.update(state)
        open.delete(key)
      }else open.set(key,{kind,changes})
      for(const change of changes){
        if(typeof change?.path!=='string')continue
        const name=path.relative(workspace,path.resolve(workspace,change.path))
        const visible=safeName(name)
        const id=key+'|'+name
        const update=open.get(id)||start('file',visible?name:'Perubahan file')
        if(!done){open.set(id,update);continue}
        open.delete(id)
        sequence=sequence.then(async()=>{
          const patch=change.diff||change.patch||change.unified_diff||(changes.length===1?item.diff:undefined)
          const data=visible&&!failed?await filePreview(workspace,name,before,change.kind,patch).catch(()=>({})):{}
          update(state,data)
        })
      }
      return
    }
    const raw=item.command||item.input?.command||item.arguments?.command
    const command=typeof raw==='string'&&!/[\r\n]/.test(raw)?raw.trim():''
    const label=kind==='terminal'?command||kinds.terminal:kind==='file'?'Operasi file':a.label?.split(' · ')[0]||a.text?.replace(/ (sedang berjalan|selesai|perlu ditinjau)$/,'')||kinds[kind]
    const entry=pending?.update?pending:{update:start(kind,label),kind,command,began:now()}
    if(!done){open.set(key,entry);return}
    open.delete(key)
    const detail={}
    if(kind==='terminal'){
      detail.log=item.aggregated_output??item.content??item.result??''
      if(Array.isArray(detail.log))detail.log=detail.log.filter(v=>v?.type==='text'&&typeof v.text==='string').map(v=>v.text).join('\n')
      if(command&&!entry.command)detail.label=redact(safeLine(command)).slice(0,260)
      if(Number.isInteger(item.exit_code))detail.code=item.exit_code
      const step=require('./tool-library.cjs').commandStep(command||entry.command)
      if(!step||observations.length>=50||item.exit_code!==0)onlyReads=false
      if(step&&observations.length<50)observations.push({step,ok:!failed,ms:Math.max(0,now()-entry.began)})
    }
    entry.update(state,detail)
  }
  const completeReads=()=>onlyReads&&!open.size&&observations.length>=2
  return {start,record,observations,completeReads,async prepare(signal){before=await projectSnapshot(workspace,signal)},async flush(){await sequence;before.clear()}}
}
module.exports={activityLog,history,safeOutput,projectSnapshot,filePreview}
