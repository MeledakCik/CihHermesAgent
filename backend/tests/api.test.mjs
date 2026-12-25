import test from 'node:test'
import assert from 'node:assert/strict'
import health from '../.build/api/health.js'
import me from '../.build/api/me.js'
import lessons from '../.build/api/lessons.js'
import usage from '../.build/api/usage.js'
import {overflow} from '../.build/lib/overflow.js'
import {token} from './session.mjs'

const session=token()

function request(path, method='GET', token='', body) {
  const headers = {'content-type':'application/json', origin:'null'}
  if (token) headers.authorization = 'Bearer ' + (token === 'alice' ? session : token)
  return new Request('https://backend.example/api/' + path, {method,headers,body:JSON.stringify(body)})
}
test('health, packaged desktop preflight, and anonymous requests',async()=>{
  assert.equal((await (await health.fetch(request('health'))).json()).status,'ok')
  for (const [route,path,method] of [[me,'me','GET'],[lessons,'lessons','GET'],[usage,'usage','POST']]) {
    const preflight = await route.fetch(request(path,'OPTIONS'))
    assert.equal(preflight.status,204)
    assert.equal(await preflight.text(),'')
    assert.equal(preflight.headers.get('access-control-allow-origin'),'null')
    assert.equal((await route.fetch(request(path,method))).status,401)
  }
  assert.equal((await me.fetch(request('me','POST'))).status,405)
})
test('profile, usage, and lesson operations retain the verified user identity',async t=>{
  process.env.SUPABASE_URL='https://mock.project.example'
  process.env.SUPABASE_PUBLISHABLE_KEY='test-public-key'
  const calls=[]
  let status='active'
  let writeFailure=''
  const alice='a76a2506-cda6-413e-b315-8715e934ce4a'
  t.mock.method(globalThis,'fetch',async (input,init={})=>{
    const req = new Request(input,init)
    const url = new URL(req.url)
    const sent = req.headers.get('authorization')
    assert.equal(req.headers.get('apikey'),'test-public-key')
    if (url.pathname==='/auth/v1/user') {
      if (sent!=='Bearer '+session) return Response.json({message:'invalid token'},{status:401})
      return Response.json({id:alice,aud:'authenticated',email:'alice@example.invalid'})
    }
    assert.equal(sent,'Bearer '+session)
    calls.push({path:url.pathname,params:url.searchParams,method:req.method,body:req.body ? await req.json() : null})
    if (url.pathname.endsWith('/portal_profiles')) return Response.json([{user_id:alice,display_name:'Alice',access_status:status}])
    if (url.pathname.endsWith('/cloud_lessons') && req.method==='POST' && writeFailure)
      return Response.json({code:writeFailure,message:'test database write failure'},{status:500})
    if (req.method==='GET') return Response.json([])
    return new Response(null,{status:204})
  })
  assert.equal((await me.fetch(request('me','GET','invalid'))).status,401)
  const profile = await me.fetch(request('me','GET','alice'))
  assert.equal((await profile.json()).data.userId,alice)
  assert.equal(calls.at(-1).params.get('user_id'),'eq.'+alice)
  assert.equal((await usage.fetch(request('usage','POST','alice',{user_id:'other',provider:'Codex'}))).status,200)
  assert.equal(calls.at(-1).body.user_id,alice)
  assert.equal((await lessons.fetch(request('lessons','POST','alice',{lessons:[{user_id:'other',workspacePath:'A',pattern:'cek',instruction:'cek tugas'}]}))).status,200)
  assert.equal(calls.at(-1).body[0].user_id,alice)
  await lessons.fetch(request('lessons','GET','alice'))
  assert.equal(calls.at(-1).params.get('user_id'),'eq.'+alice)
  assert.equal((await lessons.fetch(request('lessons','DELETE','alice'))).status,400)
  assert.equal((await lessons.fetch(request('lessons?workspace=A','DELETE','alice'))).status,200)
  assert.equal(calls.at(-1).params.get('workspace_path'),'eq.A')
  assert.equal(calls.at(-1).params.get('user_id'),'eq.'+alice)
  assert.equal((await usage.fetch(request('usage','POST','alice',{eventId:'invalid'}))).status,400)
  assert.equal((await usage.fetch(request('usage','POST','alice',{eventId:alice,provider:'MCP'}))).status,200)
  assert.equal(calls.at(-1).body.event_id,alice)
  assert.equal(calls.at(-1).params.get('on_conflict'),'user_id,event_id')
  const write=()=>lessons.fetch(request('lessons','POST','alice',{lessons:[{user_id:'other',workspacePath:'p',pattern:'example',instruction:'demo'}]}))
  writeFailure='53100'
  assert.equal((await write()).status,507)
  process.env.TURSO_DATABASE_URL='libsql://mock.turso.io'
  process.env.TURSO_AUTH_TOKEN='test'
  t.after(()=>{delete process.env.TURSO_DATABASE_URL;delete process.env.TURSO_AUTH_TOKEN})
  const saved=[]
  t.mock.method(overflow(),'save',async rows=>{saved.push(...rows)})
  assert.equal((await (await write()).json()).data.storage,'turso')
  assert.equal(saved[0].user_id,alice)
  writeFailure='42501'
  assert.equal((await write()).status,500)
  assert.equal(saved.length,1)
  for (status of ['waitlist','suspended']) {
    for (const [route,path,method] of [[lessons,'lessons','GET'],[lessons,'lessons','POST'],[usage,'usage','POST']]) {
      const response = await route.fetch(request(path,method,'alice'))
      assert.equal(response.status,403)
      assert.equal((await response.json()).error,status==='suspended'?'account_suspended':'beta_waitlist')
      assert.ok(calls.at(-1).path.endsWith('/portal_profiles'))
    }
  }
})
test('device sessions keep the verified user and never store the raw install id',async t=>{
  process.env.SUPABASE_URL='https://mock.project.example'
  process.env.SUPABASE_PUBLISHABLE_KEY='test-public-key'
  const {default:devices}=await import('../.build/api/devices.js')
  const alice='a76a2506-cda6-413e-b315-8715e934ce4a'
  const install='0f8fad5b-d9cb-469f-a165-70867728950e'
  const calls=[]
  let rows=[]
  t.mock.method(globalThis,'fetch',async (input,init={})=>{
    const req=new Request(input,init)
    const url=new URL(req.url)
    if(url.pathname==='/auth/v1/user')return req.headers.get('authorization')==='Bearer '+session?Response.json({id:alice,aud:'authenticated'}):Response.json({},{status:401})
    calls.push({path:url.pathname,params:url.searchParams,method:req.method,body:req.body?await req.json():null})
    if(url.pathname.endsWith('/portal_profiles'))return Response.json([{access_status:'active'}])
    if(req.method==='GET')return Response.json(rows)
    return new Response(null,{status:204})
  })
  assert.equal((await devices.fetch(request('devices','GET'))).status,401)
  assert.equal((await devices.fetch(request('devices','POST','alice',{deviceId:'bad'}))).status,400)
  const saved=await devices.fetch(request('devices','POST','alice',{deviceId:install,user_id:'other',name:'Laptop',appVersion:'0.11.0',providers:['codex','claude','secret-key-value'],apiKey:'sk-test'}))
  assert.equal(saved.status,200)
  const body=calls.at(-1).body
  assert.equal(body.user_id,alice)
  assert.notEqual(body.hwid_hash,install)
  assert.match(body.hwid_hash,/^[\da-f]{64}$/)
  assert.deepEqual(body.providers,['codex','claude'])
  assert.equal(JSON.stringify(body).includes('sk-test'),false)
  rows=[{id:alice,hwid_hash:body.hwid_hash,name:'Laptop',providers:['codex'],last_seen_at:'2026-12-15T00:00:00Z'},{id:install,hwid_hash:'x',name:'PC',providers:[]}]
  const list=(await (await devices.fetch(request('devices?current='+install,'GET','alice'))).json()).data
  assert.deepEqual(list.map(d=>d.current),[true,false])
  assert.equal(calls.at(-1).params.get('user_id'),'eq.'+alice)
  assert.equal((await devices.fetch(request('devices?id=nope','DELETE','alice'))).status,400)
  assert.equal((await devices.fetch(request('devices?id='+install,'DELETE','alice'))).status,200)
  assert.equal(calls.at(-1).params.get('user_id'),'eq.'+alice)
})
