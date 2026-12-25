// Bounds each decision a model takes during a device task. Steps on the device and waiting for a yes don't count.
function decisionClock({signal,ms=120000,notice=()=>{}}){
  const stop=new AbortController(),both=AbortSignal.any([signal,stop.signal])
  let hint,deadline
  const pause=()=>{clearTimeout(hint);clearTimeout(deadline)}
  function start(){
    pause()
    if(both.aborted)return
    hint=setTimeout(()=>{if(!both.aborted)notice()},12000)
    deadline=setTimeout(()=>stop.abort(Object.assign(Error('Model terlalu lama memilih langkah berikutnya, jadi tugas dihentikan. Coba lagi, atau pilih model lain.'),{fatal:true})),ms)
  }
  // The provider said how long to wait. That time is not the model being slow.
  function extend(more){
    if(both.aborted)return
    pause()
    deadline=setTimeout(()=>start(),more)
  }
  // Runs one step on the device with the clock stopped.
  async function step(work){
    both.throwIfAborted()
    pause()
    try{return await work()}finally{start()}
  }
  // Runs a whole model turn. A model that answers after the deadline is too late.
  async function turn(work){
    start()
    try{const result=await work(both);both.throwIfAborted();return result}
    catch(error){both.throwIfAborted();throw error}
    finally{pause()}
  }
  return {signal:both,step,turn,extend}
}
module.exports={decisionClock}
