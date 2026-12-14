// Explicit live check. Uses the desktop's own authenticated bridge, never reads session data.
const {app,BrowserWindow}=require('electron')
const {setTimeout:delay}=require('node:timers/promises')
const {Client}=require('@modelcontextprotocol/sdk/client/index.js')
const {StdioClientTransport}=require('@modelcontextprotocol/sdk/client/stdio.js')
const assert=require('node:assert/strict')
const path=require('node:path')
if(!process.argv.includes('--live'))throw Error('Requires --live and a closed desktop.')
app.setPath('userData',path.join(app.getPath('appData'),'cikharmes-agent'))
app.setAsDefaultProtocolClient=()=>true
app.setLoginItemSettings=()=>{}
Object.defineProperty(app,'isPackaged',{value:true})
require('../electron/main.cjs')
async function run(){
  const deadline=Date.now()+60000
  let state
  const panel=async(op)=>{
    const win=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/dist/index.html'))
    if(!win || win.webContents.isLoading())return
    return win.webContents.executeJavaScript('window.hermes.trainingPanel('+JSON.stringify(op)+')')
  }
  while(Date.now()<deadline){
    await delay(800)
    state=await panel('view')
    if(state && !['local','pending','syncing'].includes(state.status))break
  }
  console.log('Desktop → Vercel',state?.status,'backup',state?.backup,'queued',state?.queue)
  assert.ok(['supabase','turso'].includes(state?.status))
  assert.equal(state.backup,'ready')
  if(!process.argv.includes('--propose'))return
  const config=JSON.parse(state.mcp).mcpServers['cikharmes-training']
  const client=new Client({name:'training-acceptance',version:'1.0.0'})
  const command=process.env.CIKHARMES_MCP_APP||process.execPath
  if(command!==process.execPath)config.args[0]=path.join(path.dirname(command),'resources','app.asar','electron','training-mcp.cjs')
  const transport=new StdioClientTransport({...config,command})
  const tool=process.argv.includes('--workflow')?{trigger:'ringkas proyek',action:'workflow',steps:['project.files','cli.versions']}:process.argv.includes('--lms-shortcut')?{trigger:'cek jadwal kuliah',action:'timeline'}:{trigger:'cek koneksi mcp',action:'catalog'}
  try {
    await client.connect(transport)
    const result=await client.callTool({name:'propose_tool',arguments:tool})
    assert.ok(!result.isError)
  }finally{await client.close()}
  const pending=await panel('view')
  console.log('MCP queue before sync (proposal and usage)',pending.queue)
  const synced=await panel('sync')
  assert.equal(synced.queue,0)
  assert.ok(synced.rows.some(x=>x.tool.trigger===tool.trigger&&x.source==='MCP'))
  const verified=await panel('sync')
  assert.ok(verified.cloudCount>=state.cloudCount && verified.cloudCount>0)
  if(tool.action==='workflow'){
    const item=verified.rows.find(x=>x.tool.trigger===tool.trigger && x.source==='MCP')
    assert.deepEqual(item.tool.steps,tool.steps)
    if(!state.rows.some(x=>x.id===item.id))assert.ok(verified.cloudCount>state.cloudCount)
  }
  console.log('PASS: live MCP proposal read back from account',verified.status,'backup',verified.backup)
}
app.whenReady().then(run).then(()=>app.quit()).catch(e=>{console.error(e.message);app.exit(1)})
