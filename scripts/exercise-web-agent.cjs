// Drives the browser agent's hands on a real Chromium page, hidden, with a scripted model in place of a real one.
//   npx electron scripts/exercise-web-agent.cjs [folder for screenshots]
// Checks: typing reaches the field, Enter submits, a click opens the result, the cursor is drawn on the page,
// a sending button asks first, and a password field is refused.
const {app,BrowserWindow}=require('electron')
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const web=require('../electron/web-agent.cjs')

const page=`<!doctype html><meta charset=utf-8><title>Toko Contoh</title>
<style>body{font:16px system-ui;margin:24px;background:#f6f7fb}input,button{font:inherit;padding:8px}#hasil a{display:block;margin:10px 0}</style>
<h1>Toko Contoh</h1>
<form id=f onsubmit="event.preventDefault();cari()"><input id=q type=search placeholder="Cari barang" aria-label="Cari barang"><button>Cari</button></form>
<div id=hasil></div>
<p><label>Sandi <input type=password aria-label="Sandi"></label> <button id=kirim onclick="document.title='terkirim'">Kirim pesanan</button></p>
<script>
function cari(){const q=document.getElementById('q').value;document.getElementById('hasil').innerHTML=
 ['Laptop A 7 juta','Laptop B 9 juta'].filter(x=>x.toLowerCase().includes(q.toLowerCase().split(' ')[0])).map((x,i)=>'<a href="#'+i+'" onclick="document.getElementById(\\'detail\\').textContent=\\'Detail: '+x+'\\'">'+x+'</a>').join('')}
</script><p id=detail></p>`

app.whenReady().then(async()=>{
  const out=process.argv.find((a,i)=>i>1&&!a.startsWith('-')&&!a.endsWith('.cjs'))
  const win=new BrowserWindow({show:false,width:900,height:700,webPreferences:{sandbox:true,contextIsolation:true,backgroundThrottling:false,offscreen:true}})
  const file=path.join(app.getPath('temp'),'cik-web-agent-test.html')
  fs.writeFileSync(file,page)
  const asked=[]
  const ctx={signal:new AbortController().signal,page:()=>win.webContents,open:async()=>{await win.loadFile(file)},emit(){},activity(){},
    ask:async card=>{asked.push(card.title);return false}}
  const hands=web.createHands(ctx)
  const num=(text,label)=>Number(new RegExp('\\[(\\d+)\\][^\\n]*'+label,'m').exec(text)?.[1])
  const shot=async name=>{if(out){fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,name),(await win.webContents.capturePage()).toPNG())}}
  try{
    let view=await hands.perform('web.buka',{alamat:'https://toko.contoh.test'})
    assert.match(view,/Toko Contoh/)
    assert.match(view,/\] kolom terkunci \(diisi pengguna sendiri\)\n/)
    await shot('1-awal.png')
    view=await hands.perform('web.ketik',{nomor:num(view,'kolom cari Cari barang'),teks:'laptop murah',enter:true})
    assert.match(view,/Diketik lalu Enter/)
    assert.match(view,/tautan Laptop A 7 juta/)
    view=await hands.perform('web.klik',{nomor:num(view,'tautan Laptop A')})
    assert.match(view,/Detail: Laptop A 7 juta/)
    await shot('2-sesudah-klik.png')
    const cursor=await win.webContents.executeJavaScript('!!document.getElementById("cik-hermes-cursor")')
    assert.equal(cursor,true,'cursor drawn')
    const refuse=await hands.perform('web.ketik',{nomor:num(view,'kolom terkunci'),teks:'rahasia'})
    assert.match(refuse,/Kolom sandi diisi sendiri/)
    const send=await hands.perform('web.klik',{nomor:num(view,'tombol Kirim pesanan')})
    assert.match(send,/menolak/)
    assert.equal(asked.length,1)
    assert.notEqual(win.webContents.getTitle(),'terkirim')
    console.log('PASS: ketik + Enter, klik hasil, kursor terlihat, kolom sandi ditolak, tombol kirim ditanyakan dulu ('+hands.rows.length+' langkah)')
  }catch(error){console.error('FAIL',error.message);process.exitCode=1}
  finally{app.quit()}
})
