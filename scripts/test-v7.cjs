const test=require('node:test')
const assert=require('node:assert/strict')
const {mcpIntent}=require('../electron/phrasing.cjs')
const mcp=require('../electron/mcp-catalog.cjs')
const {nativeIntent}=require('../electron/native-control.cjs')
const {visionIntent}=require('../electron/visual-control.cjs')
const {parseRemote}=require('../electron/remote-actions.cjs')
const {query}=require('../electron/project-scan.cjs')

test('everyday wording reaches the same computer control',()=>{
  for(const s of ['klik tombol Detail di Chrome','pencet tombol Detail di Chrome','pencetin Detail di chrome dong','tolong klik Detail di Chrome ya'])
    assert.deepEqual([nativeIntent(s)?.app,nativeIntent(s)?.action,nativeIntent(s)?.label],['chrome','click','Detail'],s)
  assert.equal(nativeIntent('tombol apa aja di chrome').action,'list')
  for(const s of ['screenshot layar','liat layar aku','lihat layar dong'])assert.equal(visionIntent(s)?.op,'screen',s)
  for(const s of ['aplikasi apa saja yang terbuka','apa aja aplikasi yang lagi kebuka'])assert.equal(parseRemote(s)?.op,'apps',s)
  assert.equal(parseRemote('pindah ke vs code').target,'vs code')
  assert.equal(parseRemote('gulir ke bawah dikit').op,'scroll')
  assert.equal(parseRemote('refresh browser kerja').op,'reload')
})
test('typed text is never rewritten by wording rules',()=>{
  assert.equal(nativeIntent('ketik "pencet liat dong ya" di Notepad dong').content,'pencet liat dong ya')
  assert.equal(nativeIntent('ketik di kolom Catatan di Chrome: makasih ya').content,'makasih ya')
})
test('negated, explanatory and chained requests stay out of local control',()=>{
  for(const s of ['jangan klik tombol Detail di Chrome','jangan pencet Detail di Chrome','cara klik tombol Detail di Chrome','jangan scroll ke bawah','pindah ke vs code lalu hapus file','fokus ke pekerjaan']){
    assert.equal(nativeIntent(s),null,s)
    assert.equal(visionIntent(s),null,s)
    assert.equal(parseRemote(s),null,s)
  }
  assert.ok(nativeIntent('pencet tombol Token di Chrome').error)
})
test('file counts accept natural word order without widening the filter',()=>{
  for(const s of ['file js ada berapa','berapa sih file js nya','total file JavaScript ada berapa?'])
    assert.deepEqual(query(s),{source:'files',filter:'suffix',value:'.js',mode:'count',order:'asc'},s)
  for(const s of ['jumlah file ts di semua subfolder berapa','hitung semua file typescript di subfolder'])assert.equal(query(s)?.source,'tree',s)
  for(const s of ['jangan hitung file js','hapus file js','file js ada berapa lalu hapus','hitung file env'])assert.equal(query(s),undefined,s)
})
test('MCP questions are recognised but changes are not',()=>{
  for(const s of ['cek mcp','mcp apa aja yang aktif','lihat server mcp','tools mcp apa saja','daftar tools MCP','coba liat mcp dong'])assert.ok(mcpIntent(s),s)
  for(const s of ['apa itu mcp','mcp','hapus mcp','cek mcp lalu hapus','buat server mcp'])assert.ok(!mcpIntent(s),s)
})
test('MCP listing survives a broken server, reads every page and hides raw errors',async()=>{
  const servers=[{id:'a',name:'Baik'},{id:'b',name:'Rusak'}]
  let closed=0
  const client={async listTools(input){return input?.cursor?{tools:[{name:'dua'}]}:{tools:[{name:'satu'}],nextCursor:'x'}}}
  const result=await mcp.catalog(servers,async s=>{
    if(s.id==='b')throw Error('401 Unauthorized Bearer rahasia-123')
    return {result:await mcp.allTools(client),close:async()=>{closed++}}
  })
  assert.equal(result.complete,false)
  assert.equal(closed,1)
  assert.match(result.text,/Baik\*\* · 2 tool\nsatu, dua/)
  assert.match(result.text,/Rusak\*\* · Perlu login/)
  assert.doesNotMatch(result.text,/rahasia/)
  const loop={calls:0,async listTools(){this.calls++;return {tools:[],nextCursor:'sama'}}}
  await mcp.allTools(loop)
  assert.equal(loop.calls,2)
})
test('an MCP list is never reused after the server set changes',()=>{
  const a={id:'a',name:'A',url:'https://a.test'},b={id:'b',name:'B',url:'https://b.test'}
  assert.equal(mcp.signature([a,b]),mcp.signature([b,a]))
  assert.notEqual(mcp.signature([a,b]),mcp.signature([a]))
  assert.notEqual(mcp.signature([a]),mcp.signature([{...a,url:'https://c.test'}]))
  const config={...a,headers:{Authorization:'$AUTH'},env:{B:'beta',A:'alpha'}}
  const first=mcp.signature([config],'account-a',v=>v==='$AUTH'?'one':v)
  assert.equal(first,mcp.signature([{...config,env:{A:'alpha',B:'beta'}}],'account-a',v=>v==='$AUTH'?'one':v))
  assert.notEqual(first,mcp.signature([config],'account-b',v=>v==='$AUTH'?'one':v))
  assert.notEqual(first,mcp.signature([config],'account-a',v=>v==='$AUTH'?'two':v))
  assert.match(first,/^[a-f0-9]{64}$/)
})
