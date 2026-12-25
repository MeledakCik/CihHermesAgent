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
// The usage week starts on Monday at 00:00 on this laptop's clock.
const monday=time=>{const d=new Date(time);d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
const later=(date,days)=>{const d=new Date(date);d.setDate(d.getDate()+days);return d}
// Follows one request. Text is estimated until the provider reports its own number for the same step.
function counter(limit){
  let exact=empty(),guess=0,known=false,tools={},taken={...empty(),guess:0}
  return {
    exact(usage){const row=read(usage);if(!row)return false;exact=add(exact,row);known=true;return true},
    guess(text){guess+=estimate(text)},
    // What a tool's result added to the model's input, counted once. No provider reports this, so it is always an estimate.
    tool(name,text){const row=tools[name]??={calls:0,tokens:0};row.calls++;row.tokens+=estimate(text)},
    // A report for the whole run replaces everything that was estimated.
    settle(usage){const row=read(usage);if(!row)return false;exact=row;guess=0;known=true;return true},
    get spent(){return total(exact)+guess},
    get over(){return limit>0&&total(exact)+guess>=limit},
    get left(){return limit>0?Math.max(0,limit-total(exact)-guess):Infinity},
    row(){return {...exact,input:exact.input+guess,exact:known&&!guess,tools}},
    // Only what came in since the last take, for a task that moves from one model to another.
    take(){
      const row={input:exact.input-taken.input+guess-taken.guess,output:exact.output-taken.output,cached:exact.cached-taken.cached,exact:known&&guess===taken.guess,tools}
      taken={...exact,guess};tools={}
      return row
    },
  }
}
// Tools are shown in groups a person recognises. The names come from the app, Hermes and Codex.
const groups=[[/^(?:web|site|browser|fresh)|web_search/,'Web & browser'],[/^(?:komputer|computer|desktop|screenshot|window)/,'Kontrol komputer'],[/^(?:hp|phone|android)/,'HP'],
  [/^(?:shell|script|terminal|port|proses|powershell|execute|process|kode[._]jalankan)/,'Terminal & skrip'],[/^mcp/,'Server MCP'],[/^(?:skill|council)/,'Skill'],
  [/^(?:note|catatan|chat|memory|pengingat|jadwal|todo)/,'Catatan & pengingat'],[/^(?:file|text|code|kode|git|gambar|tampilan|data|read|write|patch|edit|search_files)/,'File & kode']]
const group=name=>groups.find(([test])=>test.test(name))?.[1]||'Alat lain'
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
    // where is the chat's id, or a word such as 'editor' for work outside a chat.
    record:(provider,row,chat=false,where='lain')=>edit(store=>{
      const key=day(now()),id=/^[a-z-]{2,30}$/.test(provider)?provider:'lain'
      const old=(store.days[key]??={})[id]||{requests:0,guessed:0,...empty()}
      store.days[key][id]={requests:old.requests+1,guessed:old.guessed+(row.exact?0:1),chat:whole(old.chat)+(chat?whole(row.input)+whole(row.output):0),...add(old,{input:whole(row.input),output:whole(row.output),cached:whole(row.cached)})}
      const spent=whole(row.input)+whole(row.output)
      if(id!=='local'&&spent){
        const detail=(store.detail??={})[key]??={total:0,chats:{},tools:{}},place=/^[a-z0-9-]{2,40}$/i.test(where)?where:'lain'
        detail.total+=spent
        detail.chats[place]=whole(detail.chats[place])+spent
        // The estimates for the tools never add up to more than the request itself.
        const used=Object.entries(row.tools||{}).filter(([name])=>/^[\w.-]{2,80}$/.test(name)),sum=used.reduce((n,[,t])=>n+t.tokens,0),fit=sum>spent?spent/sum:1
        for(const [name,tool] of used){
          const old=detail.tools[name]||{calls:0,tokens:0}
          detail.tools[name]={calls:old.calls+whole(tool.calls),tokens:old.tokens+Math.floor(tool.tokens*fit)}
        }
      }
      for(const stale of Object.keys(store.days).sort().slice(0,-KEEP)){delete store.days[stale];delete store.detail?.[stale]}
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
    reset:()=>edit(store=>{store.days={};store.extra={};store.detail={}}),
    // Everything since Monday. weekly is only a mark for the bar and never stops a request.
    async week(weekly,daily,names={}){
      const today=await this.check(daily),store=await open(),start=monday(now()),models={},chats={},tools={}
      let tracked=0
      for(let i=0;i<7;i++){
        const key=day(later(start,i)),detail=store.detail?.[key]
        for(const [id,row] of Object.entries(store.days[key]||{})){
          const old=models[id]||{id,name:names[id]||id,requests:0,tokens:0,guessed:false}
          models[id]={...old,requests:old.requests+row.requests,tokens:old.tokens+total(row),guessed:old.guessed||row.guessed>0}
        }
        tracked+=detail?.total||0
        for(const [id,n] of Object.entries(detail?.chats||{}))chats[id]=(chats[id]||0)+n
        for(const [id,t] of Object.entries(detail?.tools||{})){const g=group(id),old=tools[g]||{name:g,calls:0,tokens:0};tools[g]={name:g,calls:old.calls+t.calls,tokens:old.tokens+t.tokens}}
      }
      const order=rows=>rows.sort((a,b)=>b.tokens-a.tokens),online=order(Object.values(models).filter(row=>row.id!=='local'))
      const used=online.reduce((n,row)=>n+row.tokens,0)
      return {start:start.getTime(),resets:later(start,7).getTime(),used,limit:whole(weekly),guessed:online.some(row=>row.guessed),
        local:models.local?.tokens||0,models:online,
        chats:order(Object.entries(chats).map(([id,tokens])=>({id,tokens}))),
        tools:order(Object.values(tools)),talk:Math.max(0,tracked-Object.values(tools).reduce((n,t)=>n+t.tokens,0)),
        // Counted before the app kept chats and tools apart.
        unknown:Math.max(0,used-tracked),
        today:{used:today.used,limit:today.limit,resets:later(new Date(now()).setHours(0,0,0,0),1).getTime()}}
    },
    async view(limit,names={}){
      const state=await this.check(limit),store=await open(),key=day(now())
      const rows=Object.entries(store.days[key]||{}).map(([id,row])=>({id,name:names[id]||id,requests:row.requests,tokens:total(row),cached:row.cached,guessed:row.guessed>0})).sort((a,b)=>b.tokens-a.tokens)
      const days=Array.from({length:7},(_,i)=>{const d=new Date(now());d.setDate(d.getDate()-6+i);return {day:day(d),tokens:sum(store.days[day(d)])+talk(store.days[day(d)])}})
      return {used:state.used,chat:talk(store.days[key]),limit:state.limit,rows,days}
    },
  }
}
module.exports={createMeter,counter,group,estimate,read,total}
