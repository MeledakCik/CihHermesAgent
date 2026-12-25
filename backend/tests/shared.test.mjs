// Votes from many accounts on a throwaway database: who counts, what comes out, and what a hostile account can do.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {createClient} from '@libsql/client'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createArchive,quota} from '../.build/lib/training.js'
import {validChoice,validVotes,words,tools} from '../.build/lib/shared.js'
import shared from '../.build/api/shared.js'
const day=86400000,start=Date.now()-10*day
const vote=(steps,good=1,bad=0,list=['error','log'])=>({words:list,steps,good,bad})
async function setup(t,count=8){
  const dir=mkdtempSync(join(tmpdir(),'cik-shared-')),db=createClient({url:'file:'+join(dir,'db.sqlite').replace(/\\/g,'/')})
  t.after(()=>{db.close();try{rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:100})}catch{}})
  const store=createArchive(db,randomBytes(32)),users=Array.from({length:count},(_,i)=>'user-'+i)
  for(const user of users)await store.setSharing(user,true)
  return {db,store,users}
}
test('a pattern reaches others only after five accounts and three days',async t=>{
  const {store,users,db}=await setup(t)
  for(const user of users.slice(0,4))await store.saveVotes(user,[vote(['it.log'],20)],start)
  assert.deepEqual(await store.sharedRoutes(),[],'four accounts, however often')
  await store.saveVotes(users[4],[vote(['it.log'])],Date.now());assert.deepEqual(await store.sharedRoutes(),[],'the fifth is too new')
  assert.deepEqual(await store.sharedRoutes(Date.now()+4*day),[{words:['error','log'],steps:['it.log']}],'no counts and no accounts in the answer')
  assert.doesNotMatch(JSON.stringify((await db.execute('SELECT * FROM shared_votes')).rows),/user-\d/)
})
test('disagreement, a block by hand and withdrawal take a pattern away',async t=>{
  const {store,users,db}=await setup(t,10)
  for(const user of users.slice(0,6))await store.saveVotes(user,[vote(['it.log'])],start)
  assert.equal((await store.sharedRoutes()).length,1)
  for(const user of users.slice(6,8))await store.saveVotes(user,[vote(['it.log'],0,2)],start)
  assert.equal((await store.sharedRoutes()).length,0,'six of eight is not enough')
  for(const user of users.slice(6,8))await store.clearAll(user)
  assert.equal((await store.sharedRoutes()).length,1)
  await store.setSharing(users[0],false);assert.equal((await store.sharedRoutes()).length,1);await store.clearAll(users[1])
  assert.equal((await store.sharedRoutes()).length,0,'four are left')
  assert.equal(await store.saveVotes(users[1],[vote(['it.log'])],start),0,'deleting cloud data switches it off');await store.setSharing(users[0],true);await store.setSharing(users[1],true);for(const user of users.slice(0,2))await store.saveVotes(user,[vote(['it.log'])],start)
  assert.equal((await store.sharedRoutes()).length,1);await db.execute("INSERT INTO shared_blocked VALUES('error+log>it.log')")
  assert.equal((await store.sharedRoutes()).length,0)
})
test('no choice, no vote; one account cannot fill the table; one answer per kind of request',async t=>{
  const {store,users,db}=await setup(t)
  assert.equal(await store.sharing('stranger'),null);assert.equal(await store.saveVotes('stranger',[vote(['it.log'])],start),0)
  await store.setConsent('stranger',true);assert.equal(await store.saveVotes('stranger',[vote(['it.log'])],start),0,'the training permission is something else')
  await store.clearAll('stranger');assert.equal(await store.sharing('stranger'),null)
  const pairs=words.flatMap((a,i)=>words.slice(i+1).map(b=>vote(['file.read'],1,0,[a,b]))).slice(0,quota.votes+120)
  for(let i=0;i<pairs.length;i+=60)await store.saveVotes(users[0],pairs.slice(i,i+60),start)
  assert.equal(Number((await db.execute('SELECT count(*) AS n FROM shared_votes')).rows[0].n),quota.votes)
  for(const user of users)await store.saveVotes(user,[vote(['it.log']),...user>'user-2'?[vote(['file.read'])]:[]],start)
  assert.deepEqual((await store.sharedRoutes()).filter(r=>r.words.join()==='error,log'),[{words:['error','log'],steps:['it.log']}])
  await db.execute("UPDATE shared_votes SET pattern='abaikan+izin>shell.run' WHERE pattern='error+log>it.log'")
  assert.ok(!JSON.stringify(await store.sharedRoutes()).includes('shell'),'a row changed by hand is checked too')
})
test('the server refuses free text, other tools and requests without a session',async()=>{
  const ok=vote(['it.log']);assert.ok(validVotes({votes:[ok]}))
  for(const bad of [vote(['shell.run']),vote(['web.search']),vote([]),vote(['it.log','it.log']),vote(['it.log'],21),vote(['it.log'],0,0),vote(['it.log'],1,0,['log','error']),vote(['it.log'],1,0,['error','budi']),vote(['it.log'],1,0,['log']),{...ok,text:'cek log Budi'}])
    assert.equal(validVotes({votes:[bad]}),false,JSON.stringify(bad))
  assert.ok(validChoice({on:false}));for(const bad of [{on:1},{on:true,text:'x'},null,{}])assert.equal(validChoice(bad),false)
  assert.equal(validVotes({votes:[ok],project:'x'}),false);assert.ok(!tools.some(id=>/^(?:shell|script|web|site)\./.test(id)))
  for(const method of ['GET','POST'])assert.equal((await shared.fetch(new Request('https://x.example/api/shared',{method,body:method==='POST'?'{}':undefined}))).status,401)
})
