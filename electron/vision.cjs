const path=require('node:path')
const {spawn}=require('node:child_process')
const {readFileSync}=require('node:fs')
const {setTimeout:delay}=require('node:timers/promises')
function visualQuery(text){
  const match=/^(?:(?:tolong|coba) )?(?:sorot|temukan|tunjukkan|cari) (?:teks|tulisan) ["“]?([\p{L}][\p{L} \d.-]{0,60}?)["”]? di (layar(?: [1-9])?|browser kerja)[.!]?$/iu.exec(text.trim())
  if(!match)return
  if(/(?:password|sandi|token|rekening|otp|pin\b|\d{5}|secret|api key)/i.test(match[1]))return {op:'private'}
  return {op:'locate',label:match[1],display:/^layar/i.test(match[2]),...(match[2].includes(' ')&&/^layar/i.test(match[2])?{monitor:Number(match[2].split(' ')[1])}:{})}
}
async function locate(png,term,signal){
  signal?.throwIfAborted()
  if(!png?.length||png.length>16000000)throw Error('Gambar tidak tersedia atau terlalu besar.')
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  const code=readFileSync(path.join(__dirname,'locate-text.ps1'),'utf8')
  const input=JSON.stringify({png:png.toString('base64'),term:Buffer.from(term).toString('base64')})
  return new Promise((resolve,reject)=>{
    const proc=spawn(ps,['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(code,'utf16le').toString('base64')],{windowsHide:true,timeout:12000,signal,stdio:['pipe','pipe','ignore']})
    const fail=()=>reject(Error('OCR Windows belum siap. Periksa paket bahasa Windows.'))
    let out=''
    proc.once('error',fail)
    proc.stdin.on('error',fail)
    proc.stdout.on('data',v=>{if(out.length<8192)out+=v})
    proc.on('close',status=>{
      if(status!==0)return fail()
      try{const results=JSON.parse(out.trim());if(!Array.isArray(results))return fail();resolve(results)}catch{fail()}
    })
    proc.stdin.end(input)
  })
}
function mapBox(box,frame,area){
  const {left,top,width,height}=box
  if(![left,top,width,height].every(Number.isFinite)||left<0||top<0||width<=0||height<=0||left+width>frame.width||top+height>frame.height)return
  const sx=area.width/frame.width,sy=area.height/frame.height
  return {x:area.x+(left+width/2)*sx,y:area.y+(top+height/2)*sy,width:width*sx+10,height:height*sy+8,preview:true}
}
async function highlight(term,capture,ctx){
  const check=()=>{ctx.signal.throwIfAborted();if(!ctx.valid())throw Error('Proyek atau sesi berubah.')}
  check()
  const a=await capture()
  check()
  const icon=typeof term!=='string'
  const boxes=icon?require('./icons.cjs').find(a.frame,term):await locate(a.frame.toPNG(),term,ctx.signal)
  check()
  if(!boxes.length)return icon?'Ikon belum terlihat. Coba potongan dengan ukuran dan tema yang sama.':'Teks belum terlihat. Perbesar tampilan atau gulir ke bagian yang dimaksud.'
  if(boxes.length!==1)return 'Ada beberapa hasil. Gunakan frasa yang lebih spesifik.'
  const rect=boxes[0],size=a.frame.getSize(),point=mapBox(rect,size,a.area)
  if(!point)throw Error('Posisi di luar layar.')
  const crop={x:Math.floor(rect.left),y:Math.floor(rect.top),width:Math.max(1,Math.floor(rect.width)),height:Math.max(1,Math.floor(rect.height))}
  const b=await capture()
  check()
  if(JSON.stringify(a.area)!==JSON.stringify(b.area)||!a.frame.crop(crop).toBitmap().equals(b.frame.crop(crop).toBitmap()))
    throw Error('Tampilan berubah. Coba sorot kembali.')
  ctx.point(point)
  await delay(1450,undefined,{signal:ctx.signal})
  return 'Satu kecocokan disorot di perangkat. Tidak ada tombol yang ditekan.'
}
function chooseDisplay(screen,monitor){
  if(!monitor)return screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const screens=screen.getAllDisplays().slice().sort((a,b)=>a.bounds.x-b.bounds.x||a.bounds.y-b.bounds.y)
  if(!Number.isInteger(monitor)||!screens[monitor-1])throw Error('Nomor layar tidak tersedia. Terdeteksi '+screens.length+' layar, dari kiri ke kanan.')
  return screens[monitor-1]
}
async function displayText(term,ctx,monitor){
  const {desktopCapturer,screen}=require('electron')
  const display=chooseDisplay(screen,monitor)
  ctx.activity(typeof term==='string'?'Mencari teks di layar secara lokal':'Mencocokkan ikon di layar secara lokal','desktop')
  await ctx.indicatorReady()
  return highlight(term,async()=>{
    const current=screen.getAllDisplays().find(d=>d.id===display.id)
    if(!current||JSON.stringify(current.bounds)!==JSON.stringify(display.bounds)||current.scaleFactor!==display.scaleFactor)throw Error('Konfigurasi monitor berubah. Ulangi pencarian.')
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:typeof term==='string'?{width:1920,height:Math.round(1920*display.size.height/display.size.width)}:{width:Math.round(display.size.width*display.scaleFactor),height:Math.round(display.size.height*display.scaleFactor)}})
    const frame=sources.find(s=>s.display_id===String(display.id))?.thumbnail
    if(!frame||frame.isEmpty())throw Error('Layar belum tersedia.')
    return {area:display.bounds,frame}
  },ctx)
}
module.exports={chooseDisplay,visualQuery,highlight,mapBox,locate,displayText}
