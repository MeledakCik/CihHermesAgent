const path=require('node:path')
const {createHash}=require('node:crypto')
// Same value as consentVersion in backend/lib/training.ts. A new policy text asks again.
const version='2026-12-14'
const blank=()=>({granted:false,asked:false,version:'',dirty:false,checked:0,paused:false,turn:0})
// One choice per account. Off until the person switches it on.
function createConsent({root,read,write,serialize,now}){
  return owner=>{
    const file=path.join(root,'training','consent-'+createHash('sha256').update('consent:'+owner).digest('hex').slice(0,32)+'.secure')
    const load=async()=>{
      const s={...blank(),...await read(file,{})}
      return s.granted&&s.version!==version?{...s,granted:false,asked:false}:s
    }
    const change=fn=>serialize(async()=>{const s=await load();fn(s);await write(file,s)})
    return {
      get:()=>owner?load():Promise.resolve(blank()),
      choose:granted=>change(s=>{Object.assign(s,{granted,asked:true,version,dirty:true,turn:s.turn+1})}),
      resume:()=>owner?change(s=>{s.paused=false}):undefined,
      pause:()=>change(s=>{Object.assign(s,{granted:false,asked:true,version,dirty:false,paused:true,checked:now(),turn:s.turn+1})}),
      // Ignore the answer if the person changed their mind while the request was running.
      settle:(answer,sent)=>change(s=>{
        if(s.turn!==sent.turn||!answer||typeof answer.granted!=='boolean')return
        s.checked=now()
        if(answer.at>0)Object.assign(s,{granted:answer.granted&&answer.current===version,asked:true,version,dirty:false})
        // The account's archive was deleted on another device.
        else if(!s.dirty)Object.assign(s,{granted:false})
      })
    }
  }
}
module.exports={createConsent,version}
