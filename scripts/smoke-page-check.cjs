// Runs the page check in a real hidden Electron window: electron scripts/smoke-page-check.cjs
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),http=require('node:http')
const {app,BrowserWindow}=require('electron')
const {call}=require('../electron/toolkit.cjs')
app.on('window-all-closed',()=>{})
const listen=handler=>new Promise(done=>{const server=http.createServer(handler);server.listen(0,'127.0.0.1',()=>done(server))})
app.whenReady().then(async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'cik-tampilan-'))
  const profile=path.join(root,'profil'),folder=path.join(root,'proyek')
  await fs.mkdir(folder,{recursive:true})
  app.setPath('userData',profile)
  let touched=0
  const other=await listen((_,res)=>{touched++;res.end('rahasia')})
  const site=await listen((req,res)=>{if(req.url==='/hilang.css'){res.statusCode=404;return res.end()}res.setHeader('content-type','text/html');res.end('<!doctype html><html lang="id"><head><title>Uji</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/hilang.css"></head><body><h1>Halo</h1><button style="padding:12px">Simpan</button></body></html>')})
  await fs.writeFile(path.join(root,'luar.js'),'console.error("BOCOR")')
  await fs.writeFile(path.join(folder,'.env'),'console.error("BOCOR-ENV")')
  await fs.writeFile(path.join(folder,'buruk.html'),`<body><div id="lebar" style="width:900px">Isi lebar</div><img src="x.png"><input id="nama"><button id="kecil" style="width:12px;height:12px;padding:0"></button>
    <script>console.error('gagal muat data');alert('halo');window.open('http://127.0.0.1:${other.address().port}/buka');fetch('http://127.0.0.1:${other.address().port}/ambil').catch(()=>{});location.href='http://127.0.0.1:${other.address().port}/pindah'</script><script src="../luar.js"></script><script src=".env"></script>`)
  const asked=[],ctx={folder,signal:new AbortController().signal,agent:true,ask:async card=>{asked.push(card);return true}}
  let failed
  try{
    const bad=await call('tampilan.cek',{halaman:'buruk.html'},ctx)
    console.log(bad+'\n')
    for(const part of ['375 px: isi melebar','div#lebar','768 px: isi melebar','button#kecil','Gambar tanpa alt: 1','Kolom isian tanpa label: 1 (input#nama)','tanpa nama: 1','Atribut lang','Meta viewport','gagal muat data'])assert.ok(bad.includes(part),part)
    assert.ok(!/1280 px: isi melebar|BOCOR/.test(bad))
    assert.equal(touched,0,'The page reached another local address')
    const good=await call('tampilan.cek',{halaman:'localhost:'+site.address().port+'/'},ctx)
    console.log(good)
    assert.ok(good.includes('hilang.css (404)')&&good.includes('tidak melebar di 375 px')&&good.includes('· 1 hal perlu dilihat'))
    assert.equal(asked.length,2)
    assert.equal(BrowserWindow.getAllWindows().length,0,'A hidden window stayed open')
    const stop=new AbortController(),run=call('tampilan.cek',{halaman:'buruk.html'},{...ctx,signal:stop.signal})
    setTimeout(()=>stop.abort(),300)
    await assert.rejects(run)
    assert.equal(BrowserWindow.getAllWindows().length,0)
    console.log('PASS: page check')
  }catch(error){failed=error;console.error(error)}
  other.close();site.close()
  await fs.rm(root,{recursive:true,force:true}).catch(()=>{})
  app.exit(failed?1:0)
})
