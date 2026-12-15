// Saves training changes to the account by itself. Changes close together go out in one sync, and a lost connection is tried again later.
function createAutosave({save,delay=3000,gap=15000,retry=60000,longest=900000,timer=setTimeout,clear=clearTimeout,now=Date.now}){
  const rows=new Map()
  let stopped=false
  function plan(key,wait){
    const row=rows.get(key)
    if(stopped||!row||row.busy)return
    const at=now()+wait
    if(row.handle){
      if(row.at<=at)return
      clear(row.handle)
    }
    row.at=at
    row.handle=timer(()=>void run(key),wait)
    row.handle?.unref?.()
  }
  async function run(key){
    const row=rows.get(key)
    if(!row||stopped)return
    row.handle=null;row.again=false;row.busy=true;row.ran=now()
    const ok=await Promise.resolve().then(()=>save(row.item)).catch(()=>false)
    row.busy=false
    row.fails=ok===false?(row.fails||0)+1:0
    if(row.fails)plan(key,Math.min(longest,retry*2**(row.fails-1)))
    else if(row.again)plan(key,gap)
    else rows.delete(key)
  }
  return {
    touch(key,item){
      const row=rows.get(key)||{ran:0}
      row.item=item
      rows.set(key,row)
      // Something changed while a sync was running: send the rest afterwards.
      if(row.busy)row.again=true
      else if(!row.fails||!row.handle)plan(key,Math.max(delay,row.ran+gap-now()))
    },
    waiting:()=>rows.size,
    stop(){stopped=true;for(const row of rows.values())if(row.handle)clear(row.handle);rows.clear()}
  }
}
module.exports={createAutosave}
