// A laptop with only an API key: no Hermes, Codex, Copilot, Docker or account. The app itself answers, reads the project
// with its own tools, and says plainly what a choice that does need Hermes is missing. The provider is a stand-in here.
const assert=require('node:assert/strict')
const fs=require('node:fs'),http=require('node:http'),path=require('node:path')
const seen=[]
let base,sources
const stream=(response,delta,finish)=>{response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta,finish_reason:finish}]})+'\n\ndata: [DONE]\n\n')}
const server=http.createServer((request,response)=>{
  let raw='';request.on('data',d=>{raw+=d}).on('end',()=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'},{id:'gemini-3.5-flash'},{id:'gemini-3.5-pro'}]}))
    const body=JSON.parse(raw);seen.push({url:request.url,tools:(body.tools||[]).map(t=>t.function.name),body})
    if(body.tools?.length&&!/"role":"tool"/.test(raw)){
      const read=body.tools.find(t=>/^file_read$/.test(t.function.name))
      if(read)return stream(response,{tool_calls:[{index:0,id:'baca1',type:'function',function:{name:'file_read',arguments:JSON.stringify({path:'catatan.md'})}}]},'tool_calls')
    }
    stream(response,{content:/kode-jeruk-7/.test(raw)?'Isinya kode-jeruk-7.':'Jawaban langsung dari penyedia.'},'stop')
  })
})
function prepare(root,tmp){
  require('./exercise-crisis.cjs').prepare(root,tmp)
  sources=require(path.join(root,'model-sources.cjs')).sources
}
async function run({js,send,first}){
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  base='http://127.0.0.1:'+server.address().port
  for(const id of ['groq','gemini','openai'])sources[id].base=base+'/'+id
  fs.writeFileSync(path.join(first,'catatan.md'),'Rahasia proyek: kode-jeruk-7')
  const set=async patch=>{await js('window.hermes.saveSettings('+JSON.stringify(patch)+')');await js('location.reload()').catch(()=>{});await new Promise(done=>setTimeout(done,1200))}
  const failed=()=>js('!!document.querySelector(".message.assistant:last-child .error-box")')
  const last=()=>seen.at(-1)
  try{
    for(const id of ['groq','gemini']){
      await set({provider:'auto',cikMode:'flash',mode:'agent',modelProvider:'default',modelId:'',sandbox:'docker',workspaceAccess:true,apiKeys:{groq:'',gemini:'',[id]:'uji'}})
      assert.match(await send('jelaskan apa itu fotosintesis'),/Jawaban langsung/);assert.ok(last().url.startsWith('/'+id))
      const text=await send('baca file catatan.md di proyek ini lalu sebutkan isinya')
      assert.match(text,/kode-jeruk-7/,id+' reads the project')
      const before=seen.length
      const big=await send('audit arsitektur proyek ini secara menyeluruh, periksa semua modul, cari kelemahan keamanan, lalu susun rencana refactor bertahap yang lengkap dengan risikonya untuk tiap bagian. '.repeat(3))
      assert.ok(!await failed(),big);assert.ok(seen.length>before&&last().url.startsWith('/'+id))
      assert.ok(seen.slice(before).some(row=>row.tools.length),'the big task gets tools')
      console.log('PASS: '+id+' key alone: chat, project file and a big task')
    }
    await set({provider:'hermes',modelProvider:'openai',modelId:'gpt-uji',apiKeys:{openai:'uji'}})
    assert.match(await send('jelaskan apa itu gravitasi'),/Jawaban langsung/);assert.equal(last().body.model,'gpt-uji')
    await set({provider:'hermes',modelProvider:'openai',modelId:''})
    assert.match(await send('jelaskan apa itu magnet'),/Pilih dulu model OpenAI/)
    await set({provider:'hermes',modelProvider:'default',modelId:''})
    assert.match(await send('jelaskan apa itu listrik'),/perlu Hermes Agent/)
    console.log('PASS: a picked model works, and a missing choice is named')
  }finally{server.close();server.closeAllConnections()}
}
module.exports={prepare,run}
