const fs=require('node:fs/promises')
const http=require('node:http')
const path=require('node:path')
const {randomUUID}=require('node:crypto')
const previews=new Set()
function closeShops(){for(const close of [...previews])close()}
async function serve(html,signal){
  const endpoint='/'+randomUUID()+'/'
  let address
  const server=http.createServer((req,res)=>{
    if(req.method!=='GET'||req.url!==endpoint||req.headers.host!==address){
      res.writeHead(404);return res.end()
    }
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
      'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"})
    res.end(html)
  })
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok))
  address='127.0.0.1:'+server.address().port
  const close=()=>{
    clearTimeout(timer)
    signal.removeEventListener('abort',close)
    previews.delete(close)
    server.close();server.closeAllConnections()
  }
  const timer=setTimeout(close,30*60000)
  timer.unref()
  previews.add(close)
  if(previews.size>4)previews.values().next().value()
  signal.addEventListener('abort',close,{once:true})
  if(signal.aborted){close();signal.throwIfAborted()}
  return {url:'http://'+address+endpoint,close}
}
function shopTask({folder,browser,open,output,restore}){
  let page,html,site,filename
  return async(key,{signal,activity,ask})=>{
    signal.throwIfAborted()
    if(key==='shopCreate'){
      const base='toko-sepatu'
      const name=await fs.lstat(path.join(folder,base)).then(()=>base+'-'+randomUUID().slice(0,6),e=>{if(e.code==='ENOENT')return base;throw e})
      filename=path.join(name,'index.html')
      if(!await ask({kind:'desktop',title:'Buat demo toko sepatu?',info:path.join(folder,filename),
        detail:'Satu file HTML dengan katalog dan keranjang. Pratinjau lokal berjalan selama 30 menit. Tanpa instalasi atau pembayaran.',button:'Buat dan uji'}))return 'Pembuatan situs dibatalkan.'
      signal.throwIfAborted()
      activity('Menyiapkan katalog lokal','agent')
      html=await fs.readFile(path.join(__dirname,'storefront.html'),'utf8')
      const dir=path.join(folder,name)
      await fs.mkdir(dir)
      signal.throwIfAborted()
      if(!(await fs.lstat(dir)).isDirectory())throw Error('Folder tujuan berubah.')
      await fs.writeFile(path.join(folder,filename),html,{flag:'wx',signal})
      output(filename)
      return '**Demo toko sepatu** tersimpan di '+filename+'. Buka index.html untuk memakainya kembali.'
    }
    if(key==='shopLaunch'){
      if(restore&&!html){
        if(!/^toko-sepatu(?:-[a-f0-9]{6})?$/.test(restore))throw Error('Folder pratinjau tidak valid.')
        const root=path.join(folder,restore),target=path.join(root,'index.html')
        const expected=await fs.readFile(path.join(__dirname,'storefront.html'),'utf8')
        const meta=await fs.lstat(target)
        if(!(await fs.lstat(root)).isDirectory()||!meta.isFile()||meta.size!==Buffer.byteLength(expected)||await fs.readFile(target,'utf8')!==expected)
          throw Error('Berkas demo berubah. Pratinjau otomatis dihentikan.')
        html=expected
      }
      activity('Membuka situs di Browser kerja','browser')
      await open()
      site=await serve(html,signal)
      try{
        await browser.open(folder,site.url,signal)
        page=browser.current(folder)
        if(!page||page.getURL()!==site.url)throw Error('Tab pratinjau berubah.')
        page.once('destroyed',site.close)
        return 'Pratinjau lokal tersedia 30 menit. Katalog ini memakai produk contoh.'
      }catch(e){site.close();throw e}
    }
    if(key!=='shopCheck'||!page||page.isDestroyed()||page!==browser.current(folder)||page.getURL()!==site.url)throw Error('Tab pratinjau berubah. Pemeriksaan dihentikan.')
    activity('Menguji produk dan keranjang contoh','browser')
    const result=await page.executeJavaScriptInIsolatedWorld(1001,[{code:'('+verify.toString()+')()'}])
    if(!result)throw Error('Katalog atau keranjang belum lolos pemeriksaan.')
    return 'Tiga produk tampil. Menambah dan menghapus produk dari keranjang berhasil diuji.'
  }
}
// Exercise only a fresh, bundled demo. Do not modify any cart the user has touched.
function verify(){
  const root=document.querySelector('main[data-demo="lintas"]')
  const count=document.querySelector('#count')
  if(!root||root.querySelectorAll('article').length!==3||count?.innerText!=='0')return false
  root.querySelector('[data-add]').click()
  if(count.innerText!=='1')return false
  document.querySelector('[data-remove]')?.click()
  return count.innerText==='0'
}
module.exports={shopTask,closeShops}
