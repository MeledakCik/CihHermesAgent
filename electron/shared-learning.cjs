// Learning from everyone, without anyone's words. A finished task leaves a vote: which general words the request had,
// which look-up tools were used, and whether it worked. Words and tools come from two fixed lists (shared-terms.json),
// so a sentence, a name, a file or a path has no place in a vote. What enough accounts agree on comes back as a hint
// about which look-up tools to offer first. It never runs anything, never adds a tool that writes, sends or opens the
// web, and never touches a permission card.
const terms=require('./shared-terms.json')
const {casual}=require('./casual.cjs')
const {privateText}=require('./privacy.cjs')
const {mood}=require('./conversation.cjs')
const concepts=new Map(Object.entries(terms.words).flatMap(([id,forms])=>forms.map(form=>[form,id])))
const ids=new Set(Object.keys(terms.words)),tools=new Set(terms.tools)
const complaint=/^\s*(?:bukan|salah|ngaco|ngawur|kok malah|maksud(?:ku|nya)|(?:masih|tetap|tetep) (?:salah|gagal|error)|(?:ga|gak|nggak|tidak) (?:sesuai|cocok|nyambung))\b/i
const LIMIT=300,WAIT=600000

function wordsOf(text){
  if(typeof text!=='string'||text.length>300||/[\r\n]/.test(text))return []
  const found=new Set()
  for(const token of casual(text).toLowerCase().match(/[\p{L}]+/gu)||[]){
    const id=concepts.get(token)||concepts.get(token.replace(/(?:nya|kan|in|ku)$/,''))
    if(id)found.add(id)
  }
  return found.size>=2&&found.size<=5?[...found].sort():[]
}
const validRoute=row=>!!row&&Array.isArray(row.words)&&row.words.length>=2&&row.words.length<=5&&row.words.every(id=>ids.has(id))&&
  Array.isArray(row.steps)&&row.steps.length>=1&&row.steps.length<=3&&new Set(row.steps).size===row.steps.length&&row.steps.every(id=>tools.has(id))
const keyOf=({words,steps})=>[...words].sort().join('+')+'>'+steps.join('+')
const parse=key=>{const [left,right]=key.split('>');return {words:left.split('+'),steps:right.split('+')}}

function createSharedLearning({read,write,now=Date.now}){
  let state,ready,pending=null,queue=Promise.resolve()
  const pair=v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=20)
  const open=()=>ready??=Promise.resolve(read()).then(s=>{state={owner:typeof s?.owner==='string'?s.owner:'',at:Number(s?.at)||0,
    votes:Object.fromEntries(Object.entries(s?.votes||{}).filter(([key,v])=>validRoute(parse(key))&&pair(v)).slice(-LIMIT)),
    dirty:(Array.isArray(s?.dirty)?s.dirty:[]).filter(key=>typeof key==='string'),routes:(Array.isArray(s?.routes)?s.routes:[]).filter(validRoute)}}).catch(error=>{ready=null;throw error})
  const edit=fn=>{const result=queue.then(async()=>{await open();const before=structuredClone(state);try{const value=fn(state);await write({version:1,...state});return value}catch(error){state=before;throw error}});queue=result.catch(()=>{});return result}
  // Votes belong to one account. Another person on this laptop starts with none.
  const own=(s,owner)=>{if(s.owner!==owner)Object.assign(s,{owner,votes:{},dirty:[]})}
  const settle=async bad=>{
    const vote=pending;pending=null
    if(!vote||!vote.owner)return
    await edit(s=>{
      own(s,vote.owner)
      const key=keyOf(vote),[good,wrong]=s.votes[key]||[0,0],failed=bad||!vote.ok
      if(good+wrong>=20)return
      delete s.votes[key];s.votes[key]=failed?[good,wrong+1]:[good+1,wrong]
      const keys=Object.keys(s.votes);for(const old of keys.slice(0,Math.max(0,keys.length-LIMIT)))delete s.votes[old]
      s.dirty=[...new Set([...s.dirty.filter(item=>s.votes[item]),key])]
    })
  }
  return {
    // The end of a task. It counts only after the next message, which may say that the answer was wrong.
    async done({owner,text,worked=[],failed=[]}){
      await settle(false)
      const words=wordsOf(text)
      if(!owner||!words.length||privateText(text)||['crisis','venting'].includes(mood(text)))return false
      const clean=list=>[...new Set(list)].filter(id=>tools.has(id)).slice(0,3)
      const steps=clean(worked),wrong=clean(failed)
      if(!steps.length&&!wrong.length)return false
      pending={owner,words,steps:steps.length?steps:wrong,ok:steps.length>0,at:now()}
      return true
    },
    next:text=>settle(!!pending&&now()-pending.at<WAIT&&complaint.test(String(text||''))),
    async hint(text){
      await open().catch(()=>{})
      const words=new Set(wordsOf(text))
      if(!state||!words.size)return []
      // The most specific agreement wins. What failed for this person is not suggested to them again.
      return state.routes.filter(row=>row.words.every(id=>words.has(id))&&!((state.votes[keyOf(row)]||[0,0])[1]>(state.votes[keyOf(row)]||[0,0])[0]))
        .sort((a,b)=>b.words.length-a.words.length)[0]?.steps||[]
    },
    // call(method,body) talks to the server. allowed is the person's own permission to add votes.
    async sync({owner,allowed,call}){
      await open()
      if(!owner)return
      if(!allowed){
        if(pending?.owner===owner)pending=null
        if(state.owner===owner&&Object.keys(state.votes).length)await edit(s=>{s.votes={};s.dirty=[]})
      }else if(state.owner===owner)for(;;){
        const sent=state.dirty.filter(key=>state.votes[key]).slice(0,60).map(key=>[key,...state.votes[key]])
        if(!sent.length)break
        await call('POST',{votes:sent.map(([key,good,bad])=>({...parse(key),good,bad}))})
        await edit(s=>{if(s.owner===owner)s.dirty=s.dirty.filter(key=>!sent.some(([k,good,bad])=>k===key&&s.votes[key]?.[0]===good&&s.votes[key]?.[1]===bad))})
      }
      if(now()-state.at<86400000)return
      const back=await call('GET')
      if(!Array.isArray(back?.routes))throw Error('offline')
      await edit(s=>{s.routes=back.routes.slice(0,300).filter(validRoute).map(({words,steps})=>({words,steps}));s.at=now()})
    },
    forget:()=>{pending=null;return edit(s=>{s.votes={};s.dirty=[]})},
    async view(){await open();return {votes:structuredClone(state.votes),routes:structuredClone(state.routes),dirty:state.dirty.length}},
  }
}
module.exports={createSharedLearning,wordsOf,validRoute}
