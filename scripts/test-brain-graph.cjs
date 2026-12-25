// The base brain graph: complete, true to the code, and without private content.
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {brainGraph,projectGraph,functionsOf,callsOf,flow,stores,clouds}=require('../electron/brain-graph.cjs')
const {catalog}=require('../electron/toolkit.cjs')
const root=path.join(__dirname,'..'),electron=path.join(root,'electron')
const code=fs.readdirSync(electron).filter(n=>n.endsWith('.cjs')),read=name=>fs.readFileSync(path.join(electron,name),'utf8')

test('every flow stage, store and table in the graph exists in the code',{skip:!require('node:fs').existsSync(require('node:path').join(__dirname,'../backend'))&&'backend/ is not here'},()=>{
  for(const [id,,,uses] of flow)for(const name of uses)assert.ok(code.includes(name+'.cjs'),id+' uses '+name)
  for(const [file,,,uses] of stores){
    for(const name of uses)assert.ok(code.includes(name+'.cjs'),file+' uses '+name)
    assert.ok(code.some(name=>name!=='brain-graph.cjs'&&read(name).includes("'"+file+"'")),file)
  }
  // A new encrypted store must be added to the graph too.
  const known=new Set(stores.map(row=>row[0]))
  for(const name of code)for(const [,file] of read(name).matchAll(/'([a-z][a-z-]*\.secure)'/g))assert.ok(known.has(file),file+' from '+name+' is missing in the graph')
  const sql=dir=>fs.readdirSync(dir,{withFileTypes:true}).map(e=>e.isDirectory()?sql(path.join(dir,e.name)):/\.(?:sql|ts)$/.test(e.name)?fs.readFileSync(path.join(dir,e.name),'utf8'):'').join('\n')
  const turso=sql(path.join(root,'backend/lib')),supabase=sql(path.join(root,'backend/supabase'))
  for(const row of clouds)for(const table of row.tables)assert.ok((row.id==='turso'?turso:supabase).includes(table),row.id+' '+table)
})
test('the graph holds every tool and file, and its links point at real parts',async()=>{
  const graph=await brainGraph({catalog,off:['shell.run']}),ids=new Set(graph.nodes.map(n=>n.id))
  assert.equal(ids.size,graph.nodes.length)
  for(const tool of catalog)assert.ok(ids.has('tool:'+tool.id),tool.id)
  for(const name of code)assert.ok(ids.has('kode:'+name),name)
  for(const l of graph.links)assert.ok(ids.has(l.from)&&ids.has(l.to))
  // Each tool leads to the file that runs it.
  assert.ok(graph.links.some(l=>l.from==='tool:code.map'&&l.to==='kode:dev-tools.cjs'))
  assert.ok(graph.links.some(l=>l.from==='kode:main.cjs'&&l.to==='kode:security.cjs'))
  assert.match(graph.nodes.find(n=>n.id==='tool:shell.run').sub,/dimatikan/)
  const audit=graph.nodes.find(n=>n.id==='kode:security.cjs').rows.find(r=>r.name==='auditText')
  assert.ok(audit.line>0&&audit.by.includes('main'))
})
test('each built-in answer leads to the parts it is about, and skills show their guides',async()=>{
  const need=name=>require('../electron/'+name+'.cjs'),{readCatalog}=need('skill-catalog'),knowledge=need('base-brain').mergeKnowledge([])
  const extra=Object.fromEntries(['reminders','scheduled-jobs','site-publish','phone-agent','computer-agent','web-agent'].map(name=>[name,need(name).tools]))
  const graph=await brainGraph({catalog,extra,knowledge,skills:(await readCatalog(path.join(root,'resources/council'))).skills,models:Object.entries(need('cik-hermes').names).map(([id,name])=>({id,name}))})
  const ids=new Set(graph.nodes.map(n=>n.id))
  for(const row of require('../electron/base-knowledge.json')){assert.ok(row.see?.length,row.id);for(const to of row.see)assert.ok(ids.has(to),row.id+' → '+to)}
  assert.ok(graph.links.some(l=>l.from==='tahu:hp-sambung'&&l.to==='kode:adb.cjs'))
  for(const node of graph.nodes.filter(n=>n.id.startsWith('skill:')))assert.ok(node.rows.length,node.id)
  assert.equal(new Set(flow.map(row=>row[0])).size,flow.length)
  assert.ok(!JSON.stringify(graph).includes(root.replaceAll('\\','\\\\')))
})
test('keys typed in lessons and notes are masked, stores show a count only',async()=>{
  const key='sk-proj-'+'a1B2c3D4'.repeat(5)
  const graph=await brainGraph({catalog:[],lessons:[{example:'deploy',instruction:'pakai '+key}],notes:[{text:'kunci '+key}],counts:{'conversations.secure':12}})
  assert.ok(!JSON.stringify(graph).includes(key))
  assert.match(graph.nodes.find(n=>n.id==='data:conversations.secure').sub,/^12 item/)
})
test('functions and calls are read from the usual ways to write them',()=>{
  assert.deepEqual(functionsOf('a.ts','export async function satu(){}\nconst dua=(a)=>a\nconst x=3\nexport class Tiga{}').map(r=>[r.name,r.line]),[['satu',1],['dua',2],['Tiga',4]])
  assert.deepEqual(functionsOf('a.py','def satu():\n  pass').map(r=>r.name),['satu'])
  const calls=callsOf("const {a,b:c}=require('./x.cjs')\nconst y=require('./y.cjs')\ny.go();my.no()\nimport d,{e as f,type G} from './z'\nrequire('./w.cjs').run()")
  assert.deepEqual(Object.fromEntries([...calls].map(([k,v])=>[k,[...v]])),{x:['a','b'],z:['e','G'],y:['go'],w:['run']})
})
test('a project graph skips closed files and stops when the project changes',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brain-graph-'))
  try{
    fs.mkdirSync(path.join(dir,'src'));fs.mkdirSync(path.join(dir,'.cik'))
    fs.writeFileSync(path.join(dir,'src/a.js'),"import {b} from './b'\nb()")
    fs.writeFileSync(path.join(dir,'src/b.js'),'export function b(){}')
    fs.writeFileSync(path.join(dir,'.cik/c.js'),'function hidden(){}')
    const graph=await projectGraph({folder:dir})
    assert.deepEqual(graph.nodes.filter(n=>n.path).map(n=>n.path).sort(),['src/a.js','src/b.js'])
    assert.deepEqual(graph.nodes.find(n=>n.path==='src/b.js').rows,[{name:'b',line:1,by:['a']}])
    await assert.rejects(projectGraph({folder:dir,valid:()=>false}),/berubah/)
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
