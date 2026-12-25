// What a person with Postman, Burp Suite or a bot can try. Everything here runs on this computer: the real server
// over HTTP, a pretend session service and a throwaway database.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {readdirSync} from 'node:fs'
import {createClient} from '@libsql/client'
import {createArchive} from '../.build/lib/training.js'
import {blockedFor,strike,strikes,tokenState} from '../.build/lib/guard.js'
import {readJson} from '../.build/lib/cloud.js'
import {token} from './session.mjs'

const alice='a76a2506-cda6-413e-b315-8715e934ce4a',bob='b76a2506-cda6-413e-b315-8715e934ce4b'
const aliceSession=token(alice),bobSession=token(bob)
async function start(t){
  const seen=[]
  const people=new Map([[aliceSession,{id:alice,status:'active'}],[bobSession,{id:bob,status:'waitlist'}]])
  const supabase=createServer((req,res)=>{
    const sent=(req.headers.authorization||'').slice(7),who=people.get(sent),path=req.url.split('?')[0]
    seen.push(req.method+' '+path)
    const reply=(status,body)=>res.writeHead(status,{'content-type':'application/json'}).end(JSON.stringify(body))
    if(path==='/auth/v1/user')return who?reply(200,{id:who.id,aud:'authenticated'}):reply(403,{code:403,error_code:'bad_jwt',msg:'invalid JWT: secret detail'})
    if(path.endsWith('/portal_profiles'))return reply(200,[{user_id:who.id,access_status:who.status}])
    if(path.endsWith('/cloud_usage_events'))return reply(500,{code:'XX000',message:'relation public.cloud_usage_events detail',hint:'internal hint'})
    reply(200,[])
  }).listen(0,'127.0.0.1')
  await once(supabase,'listening')
  const env={...process.env,PORT:'0',SUPABASE_URL:'http://127.0.0.1:'+supabase.address().port,SUPABASE_PUBLISHABLE_KEY:'test-public-key'}
  for(const name of ['TURSO_DATABASE_URL','TURSO_AUTH_TOKEN','CIK_TRAINING_KEY'])delete env[name]
  const server=spawn(process.execPath,['scripts/dev.mjs'],{cwd:new URL('..',import.meta.url),env,stdio:['ignore','pipe','inherit']})
  t.after(()=>{server.kill();supabase.close();supabase.closeAllConnections()})
  const [line]=await once(server.stdout,'data')
  const base=/http:\/\/127\.0\.0\.1:\d+/.exec(String(line))[0]
  const call=(path,{ip='203.0.113.1',auth,...init}={})=>fetch(base+path,{...init,headers:{'x-real-ip':ip,...(auth?{authorization:'Bearer '+auth}:{}),...init.headers}})
  return {call,seen}
}
const routes=readdirSync(new URL('../api/',import.meta.url)).map(f=>f.replace('.ts','')).filter(f=>f!=='health')

test('every route refuses a request without a real session, and an answer never explains the inside',async t=>{
  const {call,seen}=await start(t)
  let ip=0
  for(const route of routes)for(const method of ['GET','POST','PUT','DELETE','PATCH']){
    for(const auth of [undefined,'x','null',token(alice)+'x','e30.e30.e30',token('admin')]){
      const res=await call('/api/'+route,{method,auth,ip:'198.51.100.'+(++ip%200),...(method==='GET'?{}:{body:'{}'})})
      const text=await res.text()
      assert.ok([401,405].includes(res.status),route+' '+method+' '+res.status)
      assert.doesNotMatch(text,/JWT|detail|hint|stack|supabase|turso|at \w+ \(/i)
    }
  }
  // Only the token with a real shape cost a call to the session service. No data table was touched.
  assert.deepEqual([...new Set(seen)],['GET /auth/v1/user'])
  assert.equal((await call('/api/%2e%2e/lib/cloud')).status,404)
  assert.equal((await call('/api/me',{auth:bobSession})).status,200)
  for(const [route,method] of [['lessons','GET'],['base','GET'],['tools','GET'],['usage','POST'],['learned','POST']])
    assert.equal((await call('/api/'+route,{method,auth:bobSession,...(method==='POST'?{body:'{}'}:{})})).status,403,'an account on the waiting list: '+route)
  const failed=await call('/api/usage',{method:'POST',auth:aliceSession,body:'{"provider":"x"}'})
  assert.deepEqual([failed.status,await failed.json()],[500,{error:'usage_write_failed'}])
})
test('a website cannot use the API from a visitor browser, the app can',async t=>{
  const {call}=await start(t)
  const bad=await call('/api/me',{auth:aliceSession,headers:{origin:'https://jahat.example'}})
  assert.equal(bad.status,403);assert.equal(bad.headers.get('access-control-allow-origin'),null)
  assert.equal((await call('/api/me',{method:'OPTIONS',headers:{origin:'https://jahat.example'}})).status,403)
  for(const origin of ['null','file://']){
    const res=await call('/api/me',{auth:aliceSession,headers:{origin}})
    assert.equal(res.status,200);assert.equal(res.headers.get('access-control-allow-origin'),origin)
  }
  const plain=await call('/api/me',{auth:aliceSession})
  assert.equal(plain.status,200);assert.equal(plain.headers.get('access-control-allow-origin'),'*')
  assert.match(plain.headers.get('content-security-policy'),/default-src 'none'/)
})
test('guessing tokens gets the address blocked, others go on',async t=>{
  const {call,seen}=await start(t)
  for(let i=0;i<strikes.max;i++)assert.equal((await call('/api/me',{ip:'203.0.113.50',auth:'tebak-'+i})).status,401)
  const res=await call('/api/me',{ip:'203.0.113.50',auth:aliceSession})
  assert.equal(res.status,429);assert.ok(Number(res.headers.get('retry-after'))>600)
  assert.equal(seen.length,0,'nothing reached the session service')
  assert.equal((await call('/api/me',{ip:'203.0.113.51',auth:aliceSession})).status,200)
  // A laptop that wakes up with an old session is not an attack.
  const old=token(alice,Math.floor(Date.now()/1000)-7200)
  for(let i=0;i<strikes.max+5;i++)assert.equal((await call('/api/me',{ip:'203.0.113.52',auth:old})).status,401)
  assert.equal((await call('/api/me',{ip:'203.0.113.52',auth:aliceSession})).status,200)
})
test('broken, huge and endless bodies are refused',async t=>{
  const {call}=await start(t)
  const post=body=>call('/api/devices',{method:'POST',auth:aliceSession,body,...(body instanceof ReadableStream?{duplex:'half'}:{})})
  assert.equal((await post('{')).status,400)
  assert.equal((await post('[]')).status,400)
  assert.equal((await post('null')).status,400)
  assert.equal((await post('{"a":"'+'x'.repeat(5000)+'"}')).status,413)
  // No content-length here, and the reader stops instead of collecting everything.
  let given=0
  const endless=new Request('https://x.example',{method:'POST',duplex:'half',body:new ReadableStream({pull(c){given++;c.enqueue(new Uint8Array(1000))}})})
  assert.equal((await readJson(endless,4000)).status,413);assert.ok(given<20)
})
test('token shapes and the end of a block',async()=>{
  assert.equal(tokenState(token(alice)),'check')
  assert.equal(tokenState(token(alice,1)),'expired')
  const part=v=>Buffer.from(JSON.stringify(v)).toString('base64url'),body=part({sub:alice,exp:9e9})
  for(const bad of ['','a.b','a.b.c',part({alg:'none'})+'.'+body+'.x',part({alg:'HS256'})+'.'+part({sub:alice})+'.x',part({alg:'HS256'})+'.'+body+'.'+'x'.repeat(9000)])assert.equal(tokenState(bad),'bad',bad.slice(0,40))
  const from=ip=>new Request('https://x.example',{headers:{'x-real-ip':ip}}),now=1e12
  for(let i=0;i<strikes.max;i++)await strike(from('192.0.2.1'),now)
  assert.equal(blockedFor(from('192.0.2.1'),now),strikes.block/1000)
  assert.equal(blockedFor(from('192.0.2.1'),now+strikes.block),0)
  await strike(from('192.0.2.1'),now+strikes.block)
  assert.equal(blockedFor(from('192.0.2.1'),now+strikes.block),0,'counting starts again')
})
test('the attack log holds no address or account, changes code daily and forgets after 30 days',async t=>{
  const db=createClient({url:'file::memory:?cache=shared'});t.after(()=>db.close())
  const store=createArchive(db,randomBytes(32)),day=86_400_000,now=Date.UTC(2026,11,25)
  await store.saveSignal('token','203.0.113.9',now);await store.saveSignal('token','203.0.113.9',now+1)
  await store.saveSignal('account',alice,now);await store.saveSignal('token','203.0.113.9',now+day)
  const rows=(await db.execute('SELECT * FROM attack_signals')).rows
  assert.deepEqual(Object.keys(rows[0]),['day','kind','source','hits','last'])
  assert.doesNotMatch(JSON.stringify(rows),/203\.0|a76a2506/)
  assert.equal(new Set(rows.filter(r=>r.kind==='token').map(r=>r.source)).size,2)
  assert.deepEqual(await store.listSignals(),[{day:'2026-12-26',kind:'token',sources:1,hits:1},{day:'2026-12-25',kind:'account',sources:1,hits:1},{day:'2026-12-25',kind:'token',sources:1,hits:2}])
  await store.saveSignal('size','203.0.113.9',now+40*day)
  assert.equal((await store.listSignals()).length,1)
  await assert.rejects(store.saveSignal('lain','x'))
})
