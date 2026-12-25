// Token use in the account menu and on its own page, with real requests through the app to a stand-in for Groq.
// Run: node scripts/smoke-workbench.cjs --usage-only [--preview]
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const os=require('node:os')
const path=require('node:path')

const sizes={'tentang kuda':[5200,640],'baca catatan.md':[18400,900],'lagu lama':[2100,300]}
let groq
const server=http.createServer((request,response)=>{
  let raw='';request.on('data',d=>{raw+=d}).on('end',()=>{
    if(request.url.endsWith('/models'))return response.end(JSON.stringify({data:[{id:'openai/gpt-oss-120b'},{id:'openai/gpt-oss-20b'}]}))
    const asked=JSON.parse(raw).messages.filter(m=>m.role==='user').at(-1)?.content||''
    const [prompt_tokens,completion_tokens]=sizes[Object.keys(sizes).findLast(word=>asked.toLowerCase().includes(word))]||[100,20]
    // The follow-up in the same chat carries the earlier question along, but asks for no file.
    const read=/catatan\.md/.test(asked)&&!/soal kuda/.test(asked)&&!/"role":"tool"/.test(raw)
    const delta=read?{tool_calls:[{index:0,id:'baca1',type:'function',function:{name:'file_read',arguments:'{"path":"catatan.md"}'}}]}:{content:'Ini jawabannya.'}
    response.writeHead(200,{'content-type':'text/event-stream'})
    response.end([{choices:[{delta,finish_reason:read?'tool_calls':'stop'}]},{choices:[],usage:{prompt_tokens,completion_tokens}}].map(row=>'data: '+JSON.stringify(row)+'\n\n').join('')+'data: [DONE]\n\n')
  })
})
function prepare(root){groq=require(path.join(root,'model-sources.cjs')).sources.groq}
async function run({win,js,until,send,delay,first}){
  const shot=async name=>{
    if(!process.argv.includes('--preview'))return
    win.webContents.invalidate();await delay(700)
    fs.writeFileSync(path.join(process.env.CIKHARMES_LOOK_DIR||os.tmpdir(),'pemakaian-'+name+'.png'),(await win.webContents.capturePage()).toPNG())
  }
  const text=selector=>js('document.querySelector('+JSON.stringify(selector)+')?.innerText||""')
  const menu=async()=>{await js('document.querySelector(".sb-account").click()');await until(()=>js('!!document.querySelector(".use-mini")'),'usage in the menu')}
  await new Promise(done=>server.listen(0,'127.0.0.1',done))
  groq.base='http://127.0.0.1:'+server.address().port
  try{
    win.setSize(1280,900);win.showInactive()
    fs.writeFileSync(path.join(first,'catatan.md'),'# Catatan rapat\n'+'Tim sepakat merilis versi beta setelah semua tes lolos.\n'.repeat(90))
    await js('window.hermes.saveSettings({provider:"auto",cikMode:"flash",apiKeys:{groq:"uji"},workspaceAccess:true,mode:"agent"})')
    win.webContents.reload();await delay(1500)
    await until(()=>js('!!document.querySelector(".options-trigger")'),'reloaded')

    await menu()
    assert.match(await text('.use-mini'),/Minggu ini[\s\S]*Direset \S+ 00[.:]00/)
    await js('document.querySelector(".use-mini button").click()')
    await until(async()=>/Belum ada token/.test(await text('.use')),'empty page')

    const fresh=async()=>{await js('document.querySelector(".new-chat").click()');await until(()=>js('!!document.querySelector(".composer-wrap textarea")&&!document.querySelector(".message")'),'new chat')}
    await fresh()
    await send('ceritakan tentang kuda dalam satu kalimat');await fresh()
    await send('baca catatan.md lalu ringkas isinya');await fresh()
    await send('ceritakan kenapa lagu lama terasa hangat')
    await delay(600)
    const week=await js('window.hermes.usageWeek()')
    console.log(JSON.stringify(week))
    // Nothing is lost between the total and its parts.
    const sum=rows=>rows.reduce((n,row)=>n+row.tokens,0)
    assert.equal(sum(week.chats),week.used);assert.equal(sum(week.tools)+week.talk,week.used);assert.equal(sum(week.models),week.used);assert.equal(week.unknown,0)
    assert.equal(week.used,5840+2*19300+2400)
    assert.deepEqual(week.chats.map(row=>row.tokens),[38600,5840,2400])
    assert.equal(week.tools[0].name,'File & kode');assert.equal(week.tools[0].calls,1)

    await menu();await shot('menu')
    const mini=await text('.use-mini')
    assert.match(mini,/Minggu ini[^%]*\b3%/);assert.match(mini,/Tugas hari ini[\s\S]*%/)
    assert.equal(await js('(()=>{const s=document.querySelector(".sb-menu");return s.scrollWidth<=s.clientWidth+1&&s.getBoundingClientRect().top>=0})()'),true,'the menu fits')
    await js('document.querySelector(".use-mini button").click()')
    await until(()=>js('document.querySelectorAll(".use-rows").length===3'),'usage page')
    const page=await text('.use')
    assert.match(page,/File & kode/);assert.match(page,/Pesan, instruksi, dan jawaban/);assert.match(page,/Groq/);assert.doesNotMatch(page,/dihapus/)
    await shot('halaman')

    // A weekly mark is only a percentage: a request still goes through when it is passed.
    const type=value=>js('(()=>{const el=document.querySelector(".use-target input");el.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,'+JSON.stringify(value)+');el.dispatchEvent(new Event("input",{bubbles:true}));el.blur()})()')
    await type('100.000')
    await until(async()=>/47%/.test(await text('.use-limits')),'weekly percentage')
    await shot('batas');await type('1000')
    await until(async()=>/\d{4}%/.test(await text('.use-limits')),'over the mark')
    await js('document.querySelector(".use-rows button").click()')
    await until(async()=>/catatan\.md/.test(await text('.message.user')),'the chat opens')
    assert.match(await send('ceritakan lagi soal kuda'),/Ini jawabannya/)

    // The same place in the full view.
    await js('document.querySelector(".sb-account").click()');await js('document.querySelector(".sb-mode").click()');await delay(300)
    await menu();await shot('menu-lanjutan')
    console.log('PASS: token use per chat, tool and model adds up; weekly reset, percentage and both views')
  }finally{server.closeAllConnections();server.close()}
}
module.exports={prepare,run}
