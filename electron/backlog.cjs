const {randomUUID}=require('node:crypto')
const crew=require('./crew.cjs')
const pending=row=>['waiting','running'].includes(row.state)
const keyOf=row=>row.kind||'project'
const transient=error=>['EBUSY','EMFILE','EAGAIN','ETIMEDOUT','EINTR'].includes(error?.code)
function createBacklog(current,review=crew.evaluate,notify=()=>{},now=Date.now){
  let active
  const currentFor=scope=>current()?.learning.scope===scope
  const publicJob=({id,kind='project',state,created,due,checkpoint,report,error,finished,retries})=>({
    id,kind,title:crew.tasks.get(kind),state,created,due:due||created,step:report?3:checkpoint?.completed||0,report,error,finished,retries:retries||0
  })
  async function view(learning){
    const rows=await learning.queue()
    if(!currentFor(learning.scope))throw Error('Proyek berubah.')
    return rows.map(publicJob)
  }
  const kick=()=>setImmediate(()=>tick().catch(()=>{}))
  async function tick(){
    const ctx=current()
    if(active||!ctx?.ready)return
    const {learning}=ctx,{scope}=learning
    const controller=new AbortController()
    active={controller,scope}
    const valid=()=>currentFor(scope)&&current().ready&&!controller.signal.aborted
    let advance=false
    try{
      const job=(await learning.queue()).findLast(row=>pending(row)&&(row.due||0)<=now())
      if(!job||!valid())return
      active.id=job.id
      const change=fn=>learning.editQueue(rows=>{
        const row=rows.find(r=>r.id===job.id)
        if(!row||!pending(row)||!valid())return false
        fn(row)
        return publicJob(row)
      })
      if(!await change(row=>{row.state='running'}))return
      let result
      try{
        const report=await review({folder:ctx.folder,kind:keyOf(job),signal:controller.signal,valid},job.checkpoint,async progress=>{
          if(!await change(row=>{row.checkpoint=progress}))throw Error('Pemeriksaan dijeda.')
        })
        result=await change(row=>{row.state='done';row.report=report;row.finished=now();delete row.checkpoint})
      }catch(error){
        if(!valid())return
        result=await change(row=>{
          delete row.checkpoint
          if(transient(error)&&!row.retries){
            row.retries=1;row.state='waiting';row.due=now()+5000
          }else{
            row.state='failed';row.finished=now()
            row.error='Periksa folder, izin baca dan konfigurasi proyek, lalu coba lagi.'
          }
        })
      }
      advance=true
      if(result&&valid()&&!pending(result))notify(result,scope)
    }finally{active=null;if(advance)kick()}
  }
  async function enqueue(learning,kind='project',delay=0){
    if(!crew.tasks.has(kind)||![0,5,15,60].includes(delay))throw Error('Jenis atau jadwal tugas tidak valid.')
    const status=await learning.editQueue(rows=>{
      if(!currentFor(learning.scope))throw Error('Proyek berubah.')
      const dup=rows.find(r=>pending(r)&&keyOf(r)===kind&&(delay? r.delay===delay&&r.due>now():(r.due||0)<=now()))
      if(dup)return {added:false,job:publicJob(dup)}
      if(rows.length>=10){
        const i=rows.findLastIndex(r=>['done','failed'].includes(r.state))
        if(i<0)throw Error('Antrean penuh. Hapus atau selesaikan satu tugas.')
        rows.splice(i,1)
      }
      const created=now()
      const job={id:randomUUID(),kind,state:'waiting',created,delay,due:created+delay*60000}
      rows.unshift(job)
      return {added:true,job:publicJob(job)}
    })
    kick()
    return status
  }
  async function action(learning,op,id){
    if(!currentFor(learning.scope))throw Error('Proyek berubah.')
    if(op==='add')await enqueue(learning)
    else if(op!=='view'){
      await learning.editQueue(rows=>{
        if(!currentFor(learning.scope))throw Error('Proyek berubah.')
        const row=rows.find(r=>r.id===id)
        if(!row)throw Error('Tugas tidak ditemukan.')
        if(op==='pause'&&pending(row))row.state='paused'
        else if(op==='resume'&&['paused','failed'].includes(row.state)){
          if(rows.some(r=>pending(r)&&keyOf(r)===keyOf(row)&&(r.due||0)<=now()))throw Error('Pemeriksaan serupa sedang berjalan.')
          row.state='waiting';row.due=now();delete row.error;delete row.finished
        }else if(op==='remove')rows.splice(rows.indexOf(row),1)
        else throw Error('Status tugas sudah berubah.')
        if(active?.id===id)active.controller.abort()
      })
      kick()
    }
    return view(learning)
  }
  return {action,enqueue,tick,stop:()=>active?.controller.abort()}
}
module.exports={createBacklog}
