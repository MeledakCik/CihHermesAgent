const test=require('node:test'),assert=require('node:assert/strict')
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises')
const {readCatalog,stageSkill,chooseRelevantSkill}=require('../electron/skill-catalog.cjs')
const phone=require('../electron/phone-agent.cjs')
const computer=require('../electron/computer-agent.cjs')

async function temp(t){
  const folder=await fs.mkdtemp(path.join(os.tmpdir(),'cik-skill-test-'))
  t.after(()=>fs.rm(folder,{recursive:true,force:true}))
  return folder
}

test('an installation with no development checkout discovers, selects and stages its own skills',async t=>{
  const dir=await temp(t)
  const catalog=await readCatalog(path.resolve(__dirname,'../resources/council'))
  assert.equal(catalog.skills.length,28)
  for(const [query,id] of [
    ['tolong cek server MCP di laptop','mcp-workspace'],['kontrol HP lewat phone use','mcp-workspace'],
    ['buat uji regresi untuk server MCP','software-testing'],['riset mendalam: aplikasi android','deep-research-council'],
    ['desain ulang tampilan profil','web-ui-design'],['$codebase-memory keputusan migrasi','codebase-memory']
  ])assert.equal(chooseRelevantSkill(query,catalog.skills)?.id,id)
  const folder=await stageSkill(catalog,'mcp-workspace',dir)
  const reference='references/part-z4-computer-and-phone-actions.md'
  assert.ok((await fs.readFile(folder.file,'utf8')).includes(reference))
  assert.ok((await fs.stat(path.join(folder.directory,reference))).isFile())
  await assert.rejects(stageSkill(catalog,'../electron',dir),/tidak tersedia/)
  assert.equal(await stageSkill(catalog,null,dir),null)
})

test('a selected skills directory works directly and staging skips linked files and private config',async t=>{
  const root=await temp(t),folder=path.join(root,'skills','contoh')
  await fs.mkdir(folder,{recursive:true})
  await fs.writeFile(path.join(folder,'SKILL.md'),'---\nname: contoh\ndescription: >-\n  Baca contoh\n  dan periksa.\n---\nIsi')
  await fs.writeFile(path.join(folder,'.env.local'),'private')
  const external=await temp(t)
  await fs.writeFile(path.join(external,'other.txt'),'private')
  await fs.symlink(external,path.join(folder,'alias'),process.platform==='win32'?'junction':'dir')
  const result=await readCatalog(path.dirname(folder))
  assert.equal(result.skills[0].description,'Baca contoh dan periksa.')
  const copy=await stageSkill(result,'contoh',path.join(root,'runtime'))
  assert.deepEqual(await fs.readdir(copy.directory),['SKILL.md'])
})

const signal=()=>AbortSignal.timeout(10000)
const item=(key,ask=false)=>({key,kind:'tombol',label:'Detail',ask,state:'',value:''})
test('Windows retries one moved safe control, never on another surface or on an ambiguous match',async()=>{
  for(const kind of ['same','different','duplicate','approved','changed-state']){
    const sent=[]
    const link=q=>({close(){},inspect:async()=>{
      if(q.action==='apps')return {apps:['Demo']}
      if(q.action==='step'){sent.push(q);return sent.length===1?{error:'changed'}:{sent:true,changed:true}}
      const next=sent.length>0
      return {title:'Demo',handle:8,host:'',surface:next&&kind==='different'?'other':'original',text:'',
        items:next?[{...item('moved'),state:kind==='changed-state'?'aktif':''},...(kind==='duplicate'?[item('other')]:[])]:[item('first',kind==='approved')]}
    }})
    const hands=computer.createHands({link,signal:signal(),valid:()=>true,ask:async()=>true,activity(){},emit(){}})
    await hands.perform('komputer.lihat',{app:'Demo'})
    const click=hands.perform('komputer.klik',{nomor:1})
    if(kind==='same')await click
    else await assert.rejects(click,/berubah/)
    assert.deepEqual(sent.map(s=>s.key),kind==='same'?['first','moved']:['first'],kind)
    assert.ok(sent.every(s=>s.hwnd===8&&s.surface==='original'))
  }
})

function mobile(){
  const log=[]
  const state={pkg:'demo.notes',focus:false,text:'',name:'Memo',serial:'one'}
  const adb={
    devices:async()=>[{serial:'one',state:'device',model:'Demo'}],
    packages:async()=>['org.demo.notes.work','org.demo.notes.home'],
    state:async()=>({awake:true,locked:false,pkg:state.pkg}),
    layout:async()=>'<node class="android.widget.EditText" package="'+state.pkg+'" resource-id="demo:id/memo" text="'+state.text+'" focused="'+state.focus+'" content-desc="'+state.name+'" enabled="true" bounds="[10,10][200,90]" />'+
      '<node class="android.widget.Button" package="'+state.pkg+'" text="Kirim" clickable="true" enabled="true" bounds="[10,120][200,200]" />',
    tap:async(s,x,y)=>{log.push('tap');if(y<100)state.focus=true},
    type:async(s,text)=>{log.push('type');state.text=text},
    clear:async()=>{log.push('clear');state.text=''},
    key:async()=>log.push('key'),launch:async()=>log.push('launch')
  }
  const ctx={adb,signal:signal(),valid:()=>true,ask:async()=>true,serial:'one',settle:0,task:'Catat memo'}
  return {state,log,adb,ctx,hands:phone.createHands(ctx)}
}
test('phone rechecks the focused field and value after approval before pressing Enter',async()=>{
  const {hands,ctx,state,log}=mobile()
  ctx.ask=async c=>{if(c.title.includes('Enter'))state.text='Berubah';return true}
  await hands.perform('hp.lihat')
  await assert.rejects(hands.perform('hp.ketik',{nomor:1,teks:'Catatan',enter:true}),/Fokus/)
  assert.deepEqual(log,['tap','type'])
})
test('phone does not guess a package or use an old number after an app switch',async()=>{
  const {state,log,hands}=mobile()
  await assert.rejects(hands.perform('hp.lihat',{app:'notes'}),/Beberapa aplikasi/)
  await hands.perform('hp.lihat')
  state.pkg='demo.other'
  await hands.perform('hp.lihat')
  await assert.rejects(hands.perform('hp.klik',{nomor:2}),/berubah/)
  assert.deepEqual(log,[])
})
test('a lost phone receipt stops the next provider from sending the same action again',async()=>{
  const {ctx,log}=mobile()
  let tries=0
  const result=await phone.run({ctx,task:'Kirim',models:[{provider:'local'},{provider:'mock'}],lane:async o=>{
    tries++
    await o.use('hp.lihat',{})
    await o.use('hp.klik',{nomor:2})
    throw Error('network')
  }})
  assert.equal(tries,1)
  assert.deepEqual(log,['tap'])
  assert.match(result.text,/belum terverifikasi/)
})

test('both device tools can find a control past the first 110 without sending field contents or taking an action',async()=>{
  const {hands,state,log}=mobile()
  state.text='private content'
  const read=await hands.perform('hp.lihat',{cari:'memo'})
  assert.match(read,/kolom Memo/)
  assert.doesNotMatch(read,/private content/)
  assert.deepEqual(log,[])
  const items=Array.from({length:140},(_,i)=>({...item(String(i)),label:i===139?'Résumé laporan':'Judul '+i}))
  const link=q=>({close(){},inspect:async()=>{
    if(q.action==='apps')return {apps:['Demo']}
    assert.equal(q.action,'look')
    return {handle:1,host:'',title:'Demo',text:'',items}
  }})
  const agent=computer.createHands({link,signal:signal(),valid:()=>true,ask:async()=>true,activity(){},emit(){}})
  const result=await agent.perform('komputer.lihat',{app:'Demo',cari:'resume lap'})
  assert.match(result,/\[140\] tombol Résumé laporan/)
  assert.doesNotMatch(result,/Judul/)
})

test('short phone status questions never type, launch, send field values or inspect a locked device',async()=>{
  for(const text of ['lihat layar HP','apa aja yang ada di layar hp','aplikasi apa yang lagi terbuka di hp saya?','HP lagi buka apa?','pakai hp: cek layar hp'])assert.equal(phone.goal(text)?.status,true,text)
  assert.equal(phone.goal('lihat layar hp lalu kirim pesan')?.status,undefined)
  assert.ok(phone.goal('cari kopi di browser HP'))
  const {ctx,state,adb,log}=mobile()
  state.text='pribadi'
  const text=await phone.screenStatus(ctx)
  assert.match(text,/demo.notes/)
  assert.doesNotMatch(text,/pribadi|Memo|Kirim/)
  assert.deepEqual(log,[])
  adb.layout=()=>assert.fail('no layout')
  adb.state=async()=>({awake:true,locked:true})
  await assert.rejects(phone.screenStatus(ctx),/kunci/)
  assert.match(await phone.screenStatus({...ctx,ask:async()=>false}),/dibatalkan/)
})
