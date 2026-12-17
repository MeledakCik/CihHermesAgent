// Publishing a website through Depup: which sentences start it, which files go along, the cards and the sign-in.
// Nothing here reaches the internet: depup.cloud is played by the small server below.
const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),zlib=require('node:zlib')
const {createHash}=require('node:crypto')
const {createDepup}=require('../electron/depup-account.cjs')
const {createPublisher,publishIntent,splitPublish,findSite,collect,batches,tools}=require('../electron/site-publish.cjs')

const signal=new AbortController().signal
function project(t,files){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'cik-situs-'))
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}))
  for(const [name,body] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(folder,name)),{recursive:true});fs.writeFileSync(path.join(folder,name),body)}
  return folder
}
const memory=(value={})=>({read:async()=>value,write:async next=>{value=next},get value(){return value}})
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}})
// Plays depup.cloud: sign-in with PKCE, then the connector's website tools.
function cloud({expire=false}={}){
  const sites=new Map(),calls=[],state={challenge:'',keys:0,busy:0,revoked:false,expire}
  const unpack=f=>f.encoding==='gzip+base64'?zlib.gunzipSync(Buffer.from(f.content,'base64')):Buffer.from(f.content,'base64')
  const tool={
    list_websites:()=>({sites:[...sites.values()].map(s=>({id:s.id,url:s.url,expiresAt:s.expiresAt,views:2})),maxSites:3}),
    inspect_website:a=>({files:[...sites.get(a.site_id).files].map(([p,b])=>({path:p,size:b.length}))}),
    deploy_website:a=>{const id=a.name+'-'+(sites.size+1),s={id,url:'https://'+id+'.contoh.test/',files:new Map(),expiresAt:Date.now()+a.ttl_hours*36e5,spa:a.spa};for(const f of a.files)s.files.set(f.path,unpack(f));assert.ok(s.files.has('index.html'));sites.set(id,s);return {...s,warnings:[]}},
    update_website:a=>{const s=sites.get(a.site_id);for(const p of a.delete_paths||[])s.files.delete(p);for(const f of a.files||[])s.files.set(f.path,unpack(f));for(const f of a.append_files||[])s.files.set(f.path,Buffer.concat([s.files.get(f.path)||Buffer.alloc(0),unpack(f)]));return {...s,warnings:[]}},
    delete_website:a=>{sites.delete(a.site_id);return {id:a.site_id}},
  }
  async function request(url,init={}){
    if(String(url).endsWith('.contoh.test/'))return new Response('ok')
    assert.ok(String(url).startsWith('https://depup.cloud/'),'only depup.cloud: '+url)
    if(url.endsWith('/register'))return reply({client_id:'klien-'+JSON.parse(init.body).redirect_uris[0]},201)
    if(url.endsWith('/token')){
      const body=Object.fromEntries(init.body)
      if(body.grant_type==='authorization_code')assert.equal(createHash('sha256').update(body.code_verifier).digest('base64url'),state.challenge)
      else if(state.revoked)return reply({error:'invalid_grant'},400)
      return reply({access_token:'akses-'+ ++state.keys,refresh_token:'segar-'+state.keys,expires_in:3600})
    }
    if(init.headers.authorization!=='Bearer akses-'+state.keys||state.revoked)return reply({error:'invalid_token'},401)
    const {params}=JSON.parse(init.body)
    if(state.busy-->0)return reply({result:{isError:true,content:[{type:'text',text:'Upload sebelumnya masih diproses. Tunggu sebentar.'}]}})
    calls.push({name:params.name,args:params.arguments,bytes:init.body.length})
    return reply({result:{structuredContent:tool[params.name](params.arguments),content:[]}})
  }
  // The browser: the person signs in and presses Izinkan.
  const open=async address=>{
    const q=new URL(address).searchParams
    state.challenge=q.get('code_challenge')
    const back=extra=>fetch(q.get('redirect_uri')+'?'+new URLSearchParams({code:'kode',state:q.get('state'),iss:'https://depup.cloud',...extra}))
    assert.equal((await back({state:'palsu'})).status,404)
    assert.equal((await back({iss:'https://lain.test'})).status,404)
    void back({})
  }
  return {sites,calls,state,request,open}
}
function setup(t,files,options){
  const folder=project(t,files),web=cloud(options),login=memory(),saved=memory(),cards=[]
  const depup=createDepup({...login,read:login.read,write:login.write,open:web.open,request:web.request,pause:async()=>{}})
  const publisher=createPublisher({depup,read:saved.read,write:saved.write,request:web.request})
  const ctx={folder,signal,agent:true,yes:()=>true,ask:async card=>{cards.push(card);return ctx.yes(card)}}
  return {folder,web,login,saved,cards,depup,publisher,ctx}
}
const page='<!doctype html><title>Kopi</title><link rel=stylesheet href=gaya.css><script src="app.js"></script><h1>Kopi</h1>'

test('only clear sentences publish',()=>{
  for(const text of ['publikasikan web ini','tolong publish website ini dong','deploy web ini ke depup','Tayangkan situsnya','onlinekan landing page ini','jadiin url public','jadikan web ini link publik','bikin link publik buat web ini','deploy ke depup','terbitkan proyek ini sekarang'])
    assert.deepEqual(publishIntent(text),{op:'publish'},text)
  assert.deepEqual(publishIntent('publikasikan folder Toko/Web selama 3 hari'),{op:'publish',folder:'Toko/Web',hours:72})
  assert.deepEqual(publishIntent('publikasikan web ini dengan nama warung kopi'),{op:'publish',name:'warung-kopi'})
  assert.deepEqual(publishIntent('apakah web ini sudah online'),{op:'list',current:true})
  assert.deepEqual(publishIntent('daftar website publik'),{op:'list'})
  assert.deepEqual(publishIntent('turunkan website publik 2'),{op:'remove',number:2})
  assert.deepEqual(publishIntent('sambungkan akun depup'),{op:'connect'})
  for(const text of ['deploy','cara deploy web','gimana cara publish website','publish artikel ke wordpress','deploy web ini ke vercel','deploy backend ke railway','publikasikan ke play store','hapus website','buat website kopi','jangan publikasikan web ini','publish npm package','daftar situs berita','commit lalu deploy'])
    assert.equal(publishIntent(text),null,text)
  assert.deepEqual(splitPublish('Buatkan website warung kopi dengan menu, lalu publikasikan ke depup'),{build:'Buatkan website warung kopi dengan menu. Simpan hasilnya sebagai file di folder proyek ini.',publish:{op:'publish'}})
  assert.deepEqual(splitPublish('bikin landing page toko bunga terus deploy'),{build:'bikin landing page toko bunga. Simpan hasilnya sebagai file di folder proyek ini.',publish:{op:'publish'}})
  assert.ok(splitPublish('Tolong buatkan web portofolio. Kalau sudah jadi publikasikan ya'))
  for(const text of ['buatkan website kopi','buat artikel lalu publikasikan','bikin web kopi lalu deploy ke vercel','jelaskan website ini lalu publikasikan','jadwalkan tiap hari jam 7 update website lalu publikasikan','ingatkan aku ubah website lalu publikasikan'])assert.equal(splitPublish(text),null,text)
})
test('finds the folder a visitor should see',async t=>{
  const at=async(files,...rest)=>path.relative(fs.realpathSync.native(files),(await findSite(files,...rest)).dir).replace(/\\/g,'/')
  const build=JSON.stringify({scripts:{build:'vite build'}})
  assert.equal(await at(project(t,{'index.html':page})),'')
  assert.equal(await at(project(t,{'package.json':build,'index.html':'<script type="module" src="/src/main.tsx"></script>','dist/index.html':page})),'dist')
  assert.equal(await at(project(t,{'toko/index.html':page,'catatan/a.txt':'a'})),'toko')
  await assert.rejects(findSite(project(t,{'package.json':build,'index.html':'<script type="module" src="/src/main.js"></script>'})),/di-build dulu/)
  const two=project(t,{'satu/index.html':page,'dua/index.html':page})
  await assert.rejects(findSite(two),/beberapa website/)
  // After a model built one of them, the new one is meant.
  fs.utimesSync(path.join(two,'dua/index.html'),1,1)
  assert.equal(await at(two,'',{since:1e12}),'satu')
  await assert.rejects(findSite(two,'',{since:Date.now()+1e6}),/Belum ada website/)
  const nested=project(t,{'index.html':page,'gaya.css':'h1{}','toko/index.html':page}),old=(...names)=>names.forEach(name=>fs.utimesSync(path.join(nested,name),1,1))
  old('index.html','gaya.css')
  assert.equal(await at(nested,'',{since:1e12}),'toko')
  old('toko/index.html')
  await assert.rejects(findSite(nested,'',{since:1e12}),/Belum ada file website yang berubah/)
  fs.writeFileSync(path.join(nested,'gaya.css'),'h1{color:red}')
  assert.equal(await at(nested,'',{since:1e12}),'')
  const built=project(t,{'package.json':build,'dist/index.html':page,'src/main.js':'1'})
  fs.utimesSync(path.join(built,'dist/index.html'),1,1)
  await assert.rejects(findSite(built,'',{since:1e12}),/di-build dulu/)
  assert.equal(await at(two,'dua'),'dua')
  await assert.rejects(findSite(two,'..'),/di dalam proyek/)
  await assert.rejects(findSite(project(t,{'a.txt':'a'})),/Belum ada website/)
})
test('private and unused files stay on the laptop, and real keys stop it',async t=>{
  const files={'index.html':page,'gaya.css':'h1{}','app.js':'fetch("menu.json")','menu.json':'[]','server.js':'x','nilai-siswa.csv':'Ani','.env':'A=1','kunci.pem':'x','db.sqlite':'x','robots.txt':'x','foto.png':'x','node_modules/a/index.js':'x','.git/config':'x'}
  const folder=project(t,files),{files:sent,left}=await collect(await findSite(folder),signal)
  assert.deepEqual([...sent.keys()].sort(),['app.js','foto.png','gaya.css','index.html','menu.json','robots.txt'])
  for(const name of ['server.js','nilai-siswa.csv','.env','kunci.pem','db.sqlite'])assert.ok(left.includes(name),name)
  const long='x'.repeat(30000)+' "AKIA'+'ABCDEFGHIJKLMNOP" '+'y'.repeat(30000)
  await assert.rejects(findSite(project(t,{'index.html':page,'app.js':long})).then(site=>collect(site,signal)),/kunci akses rahasia di app\.js/)
  const jwt=role=>'const k="'+['{"alg":"HS256","typ":"JWT"}',JSON.stringify({role,iss:'supabase-contoh'}),'tandatangan-contoh'].map(x=>Buffer.from(x).toString('base64url')).join('.')+'"'
  assert.deepEqual((await collect(await findSite(project(t,{'index.html':page,'app.js':jwt('anon')})),signal)).doubt,['app.js'])
  await assert.rejects(findSite(project(t,{'index.html':page,'app.js':jwt('service_role')})).then(site=>collect(site,signal)),/kunci akses/)
})
test('signs in, publishes, keeps the link on an update, and removes it',async t=>{
  const s=setup(t,{'index.html':page,'gaya.css':'h1{}','app.js':'1','lama.html':'lama'})
  const first=await s.publisher.run({op:'publish',name:'Warung Kopi'},s.ctx)
  assert.match(first,/sudah tayang: https:\/\/warung-kopi-1\.contoh\.test\//)
  assert.deepEqual(s.cards.map(c=>c.title),['Sambungkan akun Depup?','Publikasikan website ini?'])
  assert.match(s.cards[1].info,/Siapa pun yang punya link.*“warung-kopi”.*7 hari/);assert.match(s.cards[1].detail,/4 file/)
  assert.ok(s.cards.every(c=>!/akses-|segar-/.test(JSON.stringify(c))))
  fs.rmSync(path.join(s.folder,'lama.html'));fs.writeFileSync(path.join(s.folder,'index.html'),page+'baru')
  assert.match(await s.publisher.tool('situs.terbitkan',{},s.ctx),/link yang sama: https:\/\/warung-kopi-1/)
  const site=[...s.web.sites.values()][0]
  assert.equal(s.web.sites.size,1);assert.equal(site.files.get('index.html').toString(),page+'baru');assert.ok(!site.files.has('lama.html'))
  assert.match(await s.publisher.run({op:'list'},s.ctx),/1\. https:\/\/warung-kopi-1/)
  const start=s.web.calls.length
  const status=publishIntent('cek web ini masih online')
  assert.match(await s.publisher.run(status,s.ctx),/warung-kopi-1/)
  assert.doesNotMatch(await s.publisher.run(status,{...s.ctx,folder:project(t,{'index.html':page})}),/warung-kopi-1/)
  assert.deepEqual(s.web.calls.slice(start).map(c=>c.name),['list_websites','list_websites'])
  assert.match(await s.publisher.tool('situs.hapus',{nomor:1},s.ctx),/sudah dimatikan/)
  assert.equal(s.web.sites.size,0);assert.deepEqual(s.saved.value.sites,{})
})
test('a no on either card sends nothing',async t=>{
  const s=setup(t,{'index.html':page})
  s.ctx.yes=()=>false
  assert.match(await s.publisher.run({op:'publish'},s.ctx),/^Dibatalkan\./);assert.equal(s.web.state.keys,0)
  s.ctx.yes=card=>/Sambungkan/.test(card.title)
  assert.match(await s.publisher.run({op:'publish'},s.ctx),/^Dibatalkan\./)
  assert.ok(!s.web.calls.some(c=>/deploy|update/.test(c.name)))
  await assert.rejects(s.publisher.run({op:'publish'},{...s.ctx,agent:false}),/mode Agent/)
})
test('a busy server is tried again, an ended permission asks to sign in again',async t=>{
  const s=setup(t,{'index.html':page})
  await s.depup.connect();s.web.state.busy=2
  assert.match(await s.publisher.run({op:'list'},s.ctx),/Belum ada website/)
  s.web.state.revoked=true
  s.ctx.yes=()=>{s.web.state.revoked=false;return true}
  assert.match(await s.publisher.run({op:'list'},s.ctx),/Belum ada website/)
  assert.equal(s.cards.length,1)
  assert.deepEqual(await s.depup.disconnect(),{connected:false,expired:false,waiting:false});assert.deepEqual(s.login.value,{})
})
test('a full account is explained before anything is sent',async t=>{
  const s=setup(t,{'index.html':page})
  for(const id of ['a','b','c'])s.web.sites.set(id,{id,url:'https://'+id+'.contoh.test/',files:new Map(),expiresAt:Date.now()})
  await assert.rejects(s.publisher.run({op:'publish'},s.ctx),/3 dari 3 link/)
  assert.deepEqual(s.cards.map(c=>c.title),['Sambungkan akun Depup?'])
})
test('a large site goes in pieces Depup accepts and arrives whole',async t=>{
  const noise=n=>require('node:crypto').randomBytes(n),video=noise(6e6),photo=noise(1e6)
  const s=setup(t,{'index.html':page,'video.mp4':video,'foto.jpg':photo})
  await s.publisher.run({op:'publish'},s.ctx)
  const site=[...s.web.sites.values()][0]
  assert.ok(site.files.get('video.mp4').equals(video)&&site.files.get('foto.jpg').equals(photo))
  for(const call of s.web.calls)assert.ok(call.bytes<4.5*1024*1024,call.name+' '+call.bytes)
  const list=batches(new Map([['index.html',noise(3e6)],['a.css',Buffer.alloc(0)]]),true)
  assert.ok(!list[0].append_files&&list[0].files[0].path==='index.html')
})
test('the tools have names every provider accepts',()=>{
  for(const tool of tools){assert.match(tool.id,/^[a-z]+\.[a-z]+$/);assert.equal(tool.schema.additionalProperties,false)}
})
