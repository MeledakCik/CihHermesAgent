const {createHash}=require('node:crypto')
// Changing, adding or disabling a server must never show an older list.
function signature(servers,scope='',resolve=value=>value){
  // Only the final digest is used as a cache key. Changing an account or
  // resolving a new credential must invalidate the previous tool listing.
  const fields=obj=>Object.keys(obj||{}).sort().map(key=>[key,resolve(obj[key])])
  const rows=servers.map(s=>[s.id,s.name,s.transport,s.url,s.command,s.args,s.cwd,s.sourceProvider,fields(s.env),fields(s.headers)])
    .sort((a,b)=>String(a[0]).localeCompare(String(b[0])))
  return createHash('sha256').update(JSON.stringify([scope,rows])).digest('hex')
}
function reason(error){
  const text=String(error?.message||'')+' '+String(error?.code||'')
  if(/timed? ?out|-32001/i.test(text))return 'Tidak merespons dalam batas waktu.'
  if(/\b(?:401|403)\b|unauthorized|forbidden/i.test(text))return 'Perlu login atau token yang valid.'
  if(/ENOENT|not recognized/i.test(text))return 'Perintah server tidak ditemukan di perangkat ini.'
  if(/ECONNREFUSED|ENOTFOUND|fetch failed/i.test(text))return 'Server tidak dapat dijangkau.'
  return 'Koneksi belum berhasil.'
}
async function allTools(client,options,limit=20){
  const tools=[],seen=new Set()
  let cursor
  for(let page=0;page<limit;page++){
    const part=await client.listTools(cursor?{cursor}:undefined,options)
    tools.push(...(part.tools||[]))
    cursor=part.nextCursor
    if(!cursor||seen.has(cursor))break
    seen.add(cursor)
  }
  return {tools}
}
// One broken or slow server must not hide the others.
async function catalog(servers,connect,announce=()=>{}){
  const rows=await Promise.all(servers.map(async server=>{
    announce(server)
    try{
      const connection=await connect(server)
      try{
        const tools=connection.result.tools.map(tool=>tool.name)
        return {ok:true,text:'**'+server.name+'** · '+tools.length+' tool\n'+(tools.join(', ')||'Belum ada tool')}
      }finally{await connection.close().catch(()=>{})}
    }catch(error){return {ok:false,text:'**'+server.name+'** · '+reason(error)}}
  }))
  return {complete:rows.every(r=>r.ok),text:rows.map(r=>r.text).join('\n\n')}
}
module.exports={signature,reason,allTools,catalog}
