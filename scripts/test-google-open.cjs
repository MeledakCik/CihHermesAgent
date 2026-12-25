// Opening Google and YouTube: a page that moves on by itself is not a failure, a search goes straight to its results,
// an empty Chrome tab has a way out, a slow model is named, and a stopped task says who stopped it.
const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events')
const {loadPage,gate}=require('../electron/page-load.cjs')
const {stopText}=require('../electron/stop-reason.cjs')
const {decisionClock}=require('../electron/decision-clock.cjs')
const {mayRetry}=require('../electron/browser-panel.cjs')
const web=require('../electron/web-agent.cjs'),computer=require('../electron/computer-agent.cjs')
const wait=ms=>new Promise(r=>setTimeout(r,ms)),signal=()=>AbortSignal.timeout(15000)
const aborted=()=>Object.assign(Error('ERR_ABORTED (-3)'),{code:'ERR_ABORTED'})
function fakePage({url='',load,loading=()=>false}){
  const wc=new EventEmitter()
  return Object.assign(wc,{url,stops:0,getURL:()=>wc.url,isDestroyed:()=>false,isLoadingMainFrame:loading,executeJavaScriptInIsolatedWorld:async()=>null,stop(){wc.stops++},loadURL:to=>load(wc,to)})
}
test('a page that goes on to a second address by itself counts as open',async()=>{
  const wc=fakePage({load:async(w,to)=>{w.url=to+'?themeRefresh=1';throw aborted()}})
  await loadPage(wc,'https://www.youtube.com/')
  assert.equal(wc.listenerCount('dom-ready'),0)
})
test('a stopped page, a download and a dead address stay failures',async()=>{
  await assert.rejects(loadPage(fakePage({load:async(w,to)=>{w.url=to;throw aborted()}}),'https://a.id/',{halted:()=>true}),{code:'ERR_ABORTED'})
  await assert.rejects(loadPage(fakePage({url:'https://a.id/',load:async()=>{throw aborted()}}),'https://a.id/berkas.zip'),{code:'ERR_ABORTED'})
  await assert.rejects(loadPage(fakePage({load:async()=>{throw Object.assign(Error('x'),{code:'ERR_NAME_NOT_RESOLVED'})}}),'https://a.id/'),{code:'ERR_NAME_NOT_RESOLVED'})
})
test('a page that never finishes is used once it can be read, or ends with a clear message',async()=>{
  await loadPage(fakePage({load:w=>{w.url='https://a.id/';setTimeout(()=>w.emit('dom-ready'),5);return new Promise(()=>{})}}),'https://a.id/',{grace:20})
  const dead=fakePage({load:()=>new Promise(()=>{})})
  await assert.rejects(loadPage(dead,'https://a.id/',{limit:30}),/belum terbuka/)
  assert.equal(dead.stops,1)
})
test('stopping while a page opens stops at once',async()=>{
  const stop=new AbortController(),wc=fakePage({load:async w=>{w.url='https://a.id/';throw aborted()},loading:()=>true})
  setTimeout(()=>stop.abort(),30);const at=Date.now()
  await assert.rejects(loadPage(wc,'https://a.id/',{signal:stop.signal}),{name:'AbortError'})
  assert.ok(Date.now()-at<1000)
})
test('only search pages with words may be asked again after a dropped connection',()=>{
  const dropped={code:'ERR_NAME_NOT_RESOLVED'}
  assert.equal(mayRetry('https://www.google.com/search?q=cuaca',dropped),true)
  assert.equal(mayRetry('https://www.youtube.com/results?search_query=x',dropped),true)
  assert.equal(mayRetry('https://toko.id/search?q=cuaca',dropped),false)
})
test('a search on Google or YouTube goes straight to its results',()=>{
  const yt='https://www.youtube.com/results?search_query=',google='https://www.google.com/search?q='
  for(const [say,url] of [
    ['buka yt lalu cari lagu montagem vandela lalu jalankan',yt+'lagu+montagem+vandela'],['di youtube cari lagu montagem vandela lalu jalankan',yt+'lagu+montagem+vandela'],
    ['putar romeo dan juliet di youtube',yt+'romeo+dan+juliet'],['buka google dan cari cuaca bandung besok',google+'cuaca+bandung+besok'],['tolong cari harga laptop di google lalu ringkas',google+'harga+laptop'],
    ['cari yang lain di youtube','https://www.youtube.com'],['cari hotel di google maps','https://www.google.com/maps'],['cari tiket di traveloka','https://www.traveloka.com'],
  ])assert.equal(web.goal(say)?.url,url,say)
  assert.equal(web.goal('buka google'),null)
})
test('a robot check or a consent page is handed over, an ordinary page is not',()=>{
  assert.match(gate('https://www.google.com/sorry/index?continue=x'),/bukan robot/)
  assert.match(gate('https://consent.youtube.com/m?continue=x'),/persetujuan/)
  for(const url of ['https://www.google.com/search?q=sorry','https://www.youtube.com/','https://sorry.id/sorry/','',undefined])assert.equal(gate(url),'')
})
test('the browser task names a full minute limit and a slow model',async()=>{
  const said=[],page=fakePage({load:async()=>{}})
  page.url='https://www.google.com/sorry/index'
  await assert.rejects(web.run({task:'cari x di google',url:'https://www.google.com/search?q=x',watchAds:false,models:[{provider:'groq',label:'Groq'}],lane:()=>assert.fail('the model was asked'),
    ctx:{signal:signal(),page:()=>page,open:async()=>{},activity:t=>said.push(t)}}),/bukan robot.*Browser kerja/)
  const clock=decisionClock({signal:signal(),ms:40})
  assert.equal(await clock.turn(async()=>{clock.extend(90);await wait(100);return 'ok'}),'ok')
  const late=decisionClock({signal:signal(),ms:20})
  await assert.rejects(late.turn(async()=>{late.extend(20);await wait(90)}),/terlalu lama/)
})

const chromeLink=(state,seen=[])=>query=>({close(){},inspect:async()=>{
  seen.push(query)
  if(query.action==='apps'||query.action==='list')return {apps:[{name:'Google Chrome',title:'Tab Baru'}]}
  if(state.url==='')return {error:'page'}
  const url=new URL(state.url)
  return {handle:1,surface:state.url,title:'Halaman',host:url.host,url:state.url,text:'isi halaman yang cukup',items:[{key:'t1',kind:'tautan',label:'MONTAGEM VANDELA',value:'',state:''}]}
}})
function chromeHands(state,task,extra={}){
  const opened=[],asked=[]
  const ctx={signal:signal(),task,where:'x',valid:()=>true,activity(){},ask:async c=>{asked.push(c.title);return extra.yes!==false},link:chromeLink(state),
    openSite:async url=>{opened.push(url);setTimeout(()=>{state.url=extra.land||url},50)},inventory:{open:[{Name:'Google Chrome'}],installed:[]}}
  return {hands:computer.createHands(ctx),opened,asked}
}
test('Chrome on an empty tab opens the search by its address',async()=>{
  const {hands,opened}=chromeHands({url:''},'buka chrome, di youtube cari lagu montagem vandela lalu jalankan')
  const text=await hands.perform('komputer.alamat',{alamat:'https://www.youtube.com/results?search_query=montagem'})
  assert.match(text,/www\.youtube\.com terbuka/);assert.match(text,/MONTAGEM VANDELA/);assert.equal(opened.length,1)
})
test('an address the person did not name asks first, and sign-in, bank and other schemes never open',async()=>{
  const no=chromeHands({url:'https://www.google.com/'},'cari resep di chrome',{yes:false})
  assert.match(await no.hands.perform('komputer.alamat',{alamat:'https://jahat.example/?data=isi'}),/Dibatalkan/)
  assert.deepEqual(no.opened,[]);assert.match(no.asked[0],/jahat\.example/)
  for(const alamat of ['https://accounts.google.com/signin/x','file:///C:/x','javascript:alert(1)','https://a:b@google.com/','https://klikbca.com/'])await assert.rejects(no.hands.perform('komputer.alamat',{alamat}),undefined,alamat)
  assert.deepEqual(no.opened,[])
})
test('a robot check in Chrome ends the task without a click',async()=>{
  const {hands}=chromeHands({url:''},'cari cuaca di google pakai chrome',{land:'https://www.google.com/sorry/index?q=1'})
  await assert.rejects(hands.perform('komputer.alamat',{alamat:'cuaca'}),error=>error.fatal&&/bukan robot.*Chrome/.test(error.message))
})
test('a stopped task says who stopped it, where, and how to go on',()=>{
  const text=stopText('bar',{step:'Membaca seluruh halaman',device:true})
  assert.match(text,/Ambil alih/);assert.match(text,/Membaca seluruh halaman/);assert.match(text,/Jalankan lagi/)
  assert.match(stopText('chat',{}),/^Kamu menghentikan tugas ini\.$/)
  assert.doesNotMatch(stopText('security',{device:true}),/Jalankan lagi/)
  assert.equal(stopText(undefined,{}),'Tugas ini dihentikan.')
})
