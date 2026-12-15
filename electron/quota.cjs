// Remembers until when an account is out of quota, so a request is not sent to a provider that will refuse it.
// Only the account name and two times are kept.
const months={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11}
const units={d:86400000,h:3600000,m:60000,s:1000}
const longest=32*86400000
// Reads the reset time from a provider's own message, for example "try again at Dec 19th, 2026 11:54 AM"
// or "resets in 103h 39m". Returns undefined when the message has no usable time.
function resetAt(text,now=Date.now()){
  const input=String(text||'').slice(-32000)
  const date=/(?:again|resets?|until) (?:at|on) ([a-z]{3})[a-z]* (\d{1,2})(?:st|nd|rd|th)?,? (\d{4}),? (?:at )?(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(input)
  let at
  if(date&&Object.hasOwn(months,date[1].toLowerCase())){
    const hour=date[6]?Number(date[4])%12+(/pm/i.test(date[6])?12:0):Number(date[4])
    at=new Date(Number(date[3]),months[date[1].toLowerCase()],Number(date[2]),hour,Number(date[5])).getTime()
  }else{
    const clock=/(?:again|resets?) (?:at) (\d{1,2}):(\d{2})\s*(am|pm)/i.exec(input)
    const spans=[...input.matchAll(/(?:again|resets?)[^.\n]{0,24}?[ (]in ~?((?:\d+(?:\.\d+)?\s*(?:d(?:ays?)?|h(?:ours?|rs?)?|m(?:in(?:ute)?s?)?|s(?:ec(?:ond)?s?)?)\b[ ,]*)+)/gi)]
    if(spans.length){
      let total=0
      for(const part of spans.at(-1)[1].matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi))total+=Number(part[1])*units[part[2].toLowerCase()]
      at=now+total
    }else if(clock){
      const day=new Date(now)
      day.setHours(Number(clock[1])%12+(/pm/i.test(clock[3])?12:0),Number(clock[2]),0,0)
      at=day.getTime()+(day.getTime()<=now?86400000:0)
    }
  }
  return at>now&&at<now+longest?Math.round(at):undefined
}
// Codex and Hermes can be signed in to the same ChatGPT account, and then they share one quota.
function accountOf(id,hermesProvider=''){
  if(id==='codex'||(id==='hermes'&&hermesProvider==='openai-codex'))return 'chatgpt'
  return id
}
// Hermes keeps its chosen provider in config.yaml. Only that one value is read.
function configuredProvider(text){
  const block=/^model:[ \t]*\r?\n((?:[ \t]+.*(?:\r?\n|$)|\r?\n)*)/m.exec(String(text||''))
  return /^[ \t]+provider:[ \t]*["']?([a-z0-9-]{1,40})["']?[ \t]*\r?$/mi.exec(block?.[1]||'')?.[1]||''
}
const when=at=>new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}).format(at)
// A noted limit is checked with the provider again after a while, since the user may have added credit.
function createQuota({read,write,now=Date.now,recheck=30*60000}){
  let rows
  const load=async()=>rows??=clean(await read().catch(()=>null))
  function clean(value){
    const out={}
    for(const [id,row] of Object.entries(value&&typeof value==='object'?value:{})){
      if(/^[a-z-]{2,30}$/.test(id)&&Number.isFinite(row?.until)&&Number.isFinite(row?.at)&&row.until<now()+longest)out[id]={until:row.until,at:row.at}
    }
    return out
  }
  return {
    async hit(account,text){
      const until=resetAt(text,now())
      if(!until)return
      const all=await load()
      all[account]={until,at:now()}
      await write(all).catch(()=>{})
      return until
    },
    async clear(account){
      const all=await load()
      if(!all[account])return
      delete all[account]
      await write(all).catch(()=>{})
    },
    // Accounts that should be skipped now.
    async busy(){return Object.entries(await load()).filter(([,row])=>row.until>now()&&now()-row.at<recheck).map(([id])=>id)},
    async until(account){const row=(await load())[account];return row?.until>now()?row.until:undefined}
  }
}
module.exports={createQuota,resetAt,accountOf,configuredProvider,when}
