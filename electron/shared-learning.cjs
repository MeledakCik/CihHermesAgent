// Learning from everyone, without anyone's words. A finished task leaves a vote: which general words the request had,
// which look-up tools were used, and whether it worked. Words and tools come from two fixed lists (shared-terms.json),
// so a sentence, a name, a file or a path has no place in a vote. What enough accounts agree on comes back as a hint
// about which look-up tools to offer first. It never runs anything, never adds a tool that writes, sends or opens the
// web, and never touches a permission card.
// The switch “Belajar bersama” is on from the start, but nothing leaves the laptop before the person was told: after
// “Oke”, or a day after the notice was shown. The choice belongs to the account, so off on one laptop is off on all.
const terms=require('./shared-terms.json')
const {casual}=require('./casual.cjs')
const {privateText}=require('./privacy.cjs')
const {mood}=require('./conversation.cjs')
const concepts=new Map(Object.entries(terms.words).flatMap(([id,forms])=>forms.map(form=>[form,id])))
const ids=new Set(Object.keys(terms.words)),tools=new Set(terms.tools)
const complaint=/^\s*(?:bukan|salah|ngaco|ngawur|kok malah|maksud(?:ku|nya)|(?:masih|tetap|tetep) (?:salah|gagal|error)|(?:ga|gak|nggak|tidak) (?:sesuai|cocok|nyambung))\b/i
const LIMIT=300,WAIT=600000,DAY=86400000
const fresh=()=>({on:null,seen:0,dirty:false,checked:0,turn:0})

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
    dirty:(Array.isArray(s?.dirty)?s.dirty:[]).filter(key=>typeof key==='string'),routes:(Array.isArray(s?.routes)?s.routes:[]).filter(validRoute),
    choices:Object.fromEntries(Object.entries(s?.choices||{}).filter(([,c])=>c&&typeof c==='object').slice(-20).map(([owner,c])=>[owner,{on:typeof c.on==='boolean'?c.on:null,seen:Number(c.seen)||0,dirty:c.dirty===true,checked:Number(c.checked)||0,turn:Number(c.turn)||0}]))}}).catch(error=>{ready=null;throw error})
  const edit=fn=>{const result=queue.then(async()=>{await open();const before=structuredClone(state);try{const value=fn(state);await write({version:1,...state});return value}catch(error){state=before;throw error}});queue=result.catch(()=>{});return result}
  // Votes belong to one account. Another person on this laptop starts with none.
  const own=(s,owner)=>{if(s.owner!==owner)Object.assign(s,{owner,votes:{},dirty:[]})}
  const choice=owner=>state.choices[owner]||fresh()
  const active=owner=>{const c=choice(owner);return c.on===true||c.on===null&&c.seen>0}
  const choose=(owner,on)=>edit(s=>{
    const c=choice(owner)
    s.choices[owner]={...c,on,seen:c.seen||now(),dirty:true,turn:c.turn+1}
    if(!on&&s.owner===owner){s.votes={};s.dirty=[]}
    if(!on&&pending?.owner===owner)pending=null
  })
  const settle=async bad=>{
    const vote=pending;pending=null
    if(!vote||!vote.owner)return
    await edit(s=>{
      if(!active(vote.owner))return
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
      await open()
      if(!owner||!active(owner)||!words.length||privateText(text)||['crisis','venting'].includes(mood(text)))return false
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
    async status(owner){await open();const c=choice(owner);return {on:c.on!==false,notice:!!owner&&c.on===null&&c.checked>0,pending:c.dirty}},
    choose:(owner,on)=>owner?choose(owner,on):Promise.reject(Error('Masuk terlebih dahulu.')),
    // The notice was on screen.
    async seen(owner){await open();if(owner&&choice(owner).on===null&&!choice(owner).seen)await edit(s=>{s.choices[owner]={...choice(owner),seen:now()}})},
    // call(method,body) talks to the server. allowed is “Simpan ke akun”: without it only a choice still goes out.
    async sync({owner,allowed,call}){
      await open()
      if(!owner)return
      if(choice(owner).dirty){
        const sent=choice(owner)
        await call('POST',{on:sent.on})
        await edit(s=>{if(choice(owner).turn===sent.turn)s.choices[owner]={...choice(owner),dirty:false}})
      }
      if(!allowed)return
      if(now()-Math.min(state.at,choice(owner).checked)>=DAY){
        const {turn}=choice(owner),back=await call('GET')
        if(!Array.isArray(back?.routes)||![true,false,null].includes(back.on))throw Error('offline')
        await edit(s=>{
          s.routes=back.routes.slice(0,300).filter(validRoute).map(({words,steps})=>({words,steps}));s.at=now()
          const c=choice(owner)
          s.choices[owner]={...c,checked:now(),...(c.turn===turn&&!c.dirty&&back.on!==null?{on:back.on}:{}),...(c.on===true&&back.on===null?{dirty:true}:{})}
          if(s.choices[owner].on===false&&s.owner===owner){s.votes={};s.dirty=[]}
        })
      }
      // Told a day ago and not switched off.
      const c=choice(owner)
      if(c.on===null&&c.seen&&now()-c.seen>=DAY)await choose(owner,true)
      if(choice(owner).dirty){
        const sent=choice(owner)
        await call('POST',{on:sent.on})
        await edit(s=>{if(choice(owner).turn===sent.turn)s.choices[owner]={...choice(owner),dirty:false}})
      }
      while(choice(owner).on===true&&!choice(owner).dirty&&state.owner===owner){
        const sent=state.dirty.filter(key=>state.votes[key]).slice(0,60).map(key=>[key,...state.votes[key]])
        if(!sent.length)break
        try{await call('POST',{votes:sent.map(([key,good,bad])=>({...parse(key),good,bad}))})}catch(error){
          // Switched off on another laptop: ask again next time.
          if(error.message==='sharing_off')await edit(s=>{s.choices[owner]={...choice(owner),checked:0}})
          throw error
        }
        await edit(s=>{if(s.owner===owner)s.dirty=s.dirty.filter(key=>!sent.some(([k,good,bad])=>k===key&&s.votes[key]?.[0]===good&&s.votes[key]?.[1]===bad))})
      }
    },
    // “Hapus data cloud”: the server deleted the counts and switched the account off.
    forget:owner=>{pending=null;return edit(s=>{s.votes={};s.dirty=[];if(owner)s.choices[owner]={...choice(owner),on:false,seen:choice(owner).seen||now(),dirty:true,turn:choice(owner).turn+1}})},
    async view(){await open();return {votes:structuredClone(state.votes),routes:structuredClone(state.routes),dirty:state.dirty.length}},
  }
}
module.exports={createSharedLearning,wordsOf,validRoute}
