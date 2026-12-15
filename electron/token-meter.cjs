// Counts the tokens each request really uses, per provider and per day. Providers report their own numbers when
// they can; otherwise the length of the text is used. Only counts are kept, never text.
const day=time=>{const d=new Date(time),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
// Indonesian text and code come out near 3.6 characters per token.
const estimate=text=>Math.ceil((typeof text==='number'?text:String(text||'').length)/3.6)
const whole=value=>Number.isFinite(Number(value))?Math.max(0,Math.min(1e9,Math.round(Number(value)))):0
// Input that the provider read from its cache is kept apart: it is the same text sent again in a later step, and
// it barely counts towards a quota.
function read(usage){
  if(!usage||typeof usage!=='object')return null
  // Hermes already leaves cached input out of its input count.
  if('input' in usage)return whole(usage.input)+whole(usage.output)?{input:whole(usage.input),output:whole(usage.output),cached:whole(usage.cache_read)}:null
  const all=whole(usage.prompt_tokens??usage.input_tokens),output=whole(usage.completion_tokens??usage.output_tokens)
  if(!all&&!output)return null
  const cached=Math.min(all,whole(usage.prompt_tokens_details?.cached_tokens??usage.input_tokens_details?.cached_tokens??usage.cached_input_tokens))
  return {input:all-cached,output,cached}
}
const empty=()=>({input:0,output:0,cached:0})
const add=(a,b)=>({input:a.input+b.input,output:a.output+b.output,cached:a.cached+b.cached})
const total=row=>row.input+row.output
// Follows one request. Text is estimated until the provider reports its own number for the same step.
function counter(limit){
  let exact=empty(),guess=0,known=false
  return {
    exact(usage){const row=read(usage);if(!row)return false;exact=add(exact,row);known=true;return true},
    guess(text){guess+=estimate(text)},
    // A report for the whole run replaces everything that was estimated.
    settle(usage){const row=read(usage);if(!row)return false;exact=row;guess=0;known=true;return true},
    get spent(){return total(exact)+guess},
    get over(){return limit>0&&total(exact)+guess>=limit},
    get left(){return limit>0?Math.max(0,limit-total(exact)-guess):Infinity},
    row(){return {...exact,input:exact.input+guess,exact:known&&!guess}},
  }
}
const KEEP=31
function createMeter({read:load,write,now=Date.now}){
  let queue=Promise.resolve()
  const clean=value=>value?.version===2&&value.days&&typeof value.days==='object'?value:{version:2,days:{},extra:{}}
  const open=async()=>clean(await load().catch(()=>null))
  const edit=change=>{
    const result=queue.then(async()=>{const store=await open();const value=change(store);await write(store);return value})
    queue=result.catch(()=>{})
    return result
  }
  // The daily limit is for tasks. Plain chat is counted apart, and a model on this laptop costs nothing.
  const add2=(rows,count)=>Object.entries(rows||{}).reduce((n,[id,row])=>n+(id==='local'?0:count(row)),0)
  const sum=rows=>add2(rows,row=>total(row)-whole(row.chat)),talk=rows=>add2(rows,row=>whole(row.chat))
  return {
    record:(provider,row,chat=false)=>edit(store=>{
      const key=day(now()),id=/^[a-z-]{2,30}$/.test(provider)?provider:'lain'
      const old=(store.days[key]??={})[id]||{requests:0,guessed:0,...empty()}
      store.days[key][id]={requests:old.requests+1,guessed:old.guessed+(row.exact?0:1),chat:whole(old.chat)+(chat?whole(row.input)+whole(row.output):0),...add(old,{input:whole(row.input),output:whole(row.output),cached:whole(row.cached)})}
      for(const stale of Object.keys(store.days).sort().slice(0,-KEEP))delete store.days[stale]
      store.extra=store.extra?.day===key?store.extra:{}
    }),
    // limit 0 means no daily limit.
    async check(limit,next=0){
      await queue
      const store=await open(),key=day(now()),used=sum(store.days[key])
      const allowed=limit>0?limit+(store.extra?.day===key?whole(store.extra.tokens):0):0
      return {used,limit:allowed,over:allowed>0&&used+next>allowed,share:allowed?used/allowed:0}
    },
    // The person agreed to go on today: half of the daily limit is added until midnight.
    extend:(limit,next=0)=>edit(store=>{
      const key=day(now()),old=store.extra?.day===key?whole(store.extra.tokens):0
      store.extra={day:key,tokens:Math.max(old,sum(store.days[key])+next-limit)+Math.ceil(limit/2)}
    }),
    reset:()=>edit(store=>{store.days={};store.extra={}}),
    async view(limit,names={}){
      const state=await this.check(limit),store=await open(),key=day(now())
      const rows=Object.entries(store.days[key]||{}).map(([id,row])=>({id,name:names[id]||id,requests:row.requests,tokens:total(row),cached:row.cached,guessed:row.guessed>0})).sort((a,b)=>b.tokens-a.tokens)
      const days=Array.from({length:7},(_,i)=>{const d=new Date(now());d.setDate(d.getDate()-6+i);return {day:day(d),tokens:sum(store.days[day(d)])+talk(store.days[day(d)])}})
      return {used:state.used,chat:talk(store.days[key]),limit:state.limit,rows,days}
    },
  }
}
module.exports={createMeter,counter,estimate,read,total}
