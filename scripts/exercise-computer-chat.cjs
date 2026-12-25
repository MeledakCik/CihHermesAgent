// The whole way through the app: a task typed in the chat, the permission cards, the live steps, Stop, and a real window.
// The model is a small stand-in that follows the window it is shown, unless CIKHARMES_BRAIN_ROOT names the real one.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const {execFileSync,spawn}=require('node:child_process')
const real=process.env.CIKHARMES_BRAIN_ROOT
let base,hang=false,handset
const say=(response,delta,finish)=>{response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta,finish_reason:finish}]})+'\n\ndata: [DONE]\n\n')}
const server=http.createServer((request,response)=>{
  let raw='';request.on('data',d=>{raw+=d}).on('end',async()=>{
    const {messages}=JSON.parse(raw),all=messages.map(m=>m.content||'').join('\n'),task=messages[1].content.split('\n')[0],done=messages.filter(m=>m.role==='tool').length
    const find=name=>Number(new RegExp('\\[(\\d+)\\] \\S+ '+name).exec(all)?.[1])
    const plan=/hapus/i.test(task)?[['klik',{nomor:find('Hapus data')}]]:[['ketik',{nomor:find('Nama'),teks:'Budi Santoso'}],['klik',{nomor:find('Garut')}],['klik',{nomor:find('Periksa data')}]]
    const next=plan[done]
    if(hang&&done)return
    if(!next)return say(response,{content:/Dibatalkan/.test(all)?'Oke, datanya tidak kuhapus.':'Nama, kota, dan pemeriksaan sudah beres.'},'stop')
    if(!done&&process.argv.includes('--device-analysis'))await new Promise(resolve=>setTimeout(resolve,2300))
    say(response,{tool_calls:[{index:0,id:'c'+done,function:{name:'komputer_'+next[0],arguments:JSON.stringify(next[1])}}]},'tool_calls')
  })
})
function prepare(root){
  if(real&&process.argv.includes('--device-analysis')){
    const adb=require(path.join(root,'adb.cjs'))
    handset=require('./phone-training/standin-adb.cjs').createStandin({speed:0.015,overlay:false})
    adb.locate=()=>__filename
    adb.createAdb=()=>handset
  }
  const local=require(path.join(root,'local-brain.cjs')),make=local.createLocalBrain
  local.createLocalBrain=options=>real?make({...options,root:real}):{state:()=>({state:'ready',progress:1,size:1,name:'Uji',error:''}),ready:()=>true,stop(){},use:task=>task({base,key:'x',model:'cik-lokal'})}
}
async function run({win,js,until,send,delay}){
  await new Promise(done=>server.listen(0,'127.0.0.1',done));base='http://127.0.0.1:'+server.address().port
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cik-chat-')),exe=path.join(dir,'LatihanForm.exe')
  execFileSync(path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe'),['/nologo','/target:winexe','/codepage:65001','/out:'+exe,path.join(__dirname,'fixtures','LatihanForm.cs')])
  let seen='',form
  const open=async()=>{form?.kill();await delay(300);seen='';form=spawn(exe,[],{stdio:['ignore','pipe','ignore']});form.stdout.on('data',d=>{seen+=d});await until(()=>seen.includes('ready'),'practice window');await delay(500)}
  const shot=async name=>{if(!process.argv.includes('--preview'))return;win.show();win.setSize(1280,900);win.webContents.invalidate();await delay(600);fs.writeFileSync(path.join(os.tmpdir(),'cikharmes-'+name+'-preview.png'),(await win.webContents.capturePage()).toPNG())}
  const card=()=>js('document.querySelector(".operation")?.innerText||""'),steps=()=>js('[...document.querySelectorAll(".task-plan li")].map(li=>li.innerText+"|"+li.dataset.state)')
  const answer=yes=>js('document.querySelector('+(yes?'".accept-operation"':'".operation footer button"')+').click()')
  const inProgress=async()=>{
    const end=await js('!document.querySelector("[aria-label=\'Hentikan agent\']") && document.querySelector(".message.assistant:last-child .markdown-body, .message.assistant:last-child .error-box")?.innerText')
    if(end)throw Error('Form response ended early: '+end.slice(0,210))
  }
  const wait=()=>until(()=>js('!!document.querySelector(".accept-operation")'),'permission card')
  const focus=process.argv.includes('--device-analysis')
  const mode=async(name,index)=>{
    await js('document.querySelector(".access-select .app-select-trigger").click()')
    await until(()=>js('document.querySelectorAll(".access-select [role=option]").length===3'),'access modes')
    if(index===2)await shot('mode')
    await js('document.querySelectorAll(".access-select [role=option]")['+index+'].click()')
    await until(()=>js('document.querySelector(".access-select .app-select-value").innerText==='+JSON.stringify(name)),'selected mode')
  }
  try{
    await js('window.hermes.saveSettings({mode:"agent",workspaceAccess:true})')
    if(focus){
      await mode('Rencana',0)
      const denied=await send('buatkan saya file ppt tentang dunia ini')
      assert.match(denied,/mode Agent/i)
      await mode('Agent',1)
      await js('document.querySelector(".topbar-actions .secondary-button[aria-expanded=false]")?.click()')
      await until(()=>js('!!document.querySelector(".progress-panel")'),'progress')
    }
    if(!process.argv.includes('--media-only')){
    await open()
    let live=[]
    const first=await send('isi nama Budi Santoso di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',async()=>{
      await wait()
      if(process.argv.includes('--device-analysis'))await until(()=>js('document.querySelector(".message.assistant:last-child .work-now")?.innerText.includes("Menunggu izin")'),'waiting in chat')
      assert.match(await card(),/Pakai LatihanForm untuk tugas ini\?[\s\S]*tetap di laptop ini/);await shot('izin');await answer(true)
      if(focus){
        await until(async()=>{await inProgress();return js('!!document.querySelector(".preview-screen img")?.naturalWidth')},'window preview')
        assert.match(await js('document.querySelector(".preview-bar").innerText'),/LatihanForm/i)
        await shot('remote')
        console.log('PASS: live window preview after consent')
      }
      live=await until(async()=>{const rows=await steps();if(rows.length<3)await inProgress();return rows.length>=3&&rows},'live steps')
      if(process.argv.includes('--device-analysis')){
        const status=await js('document.querySelector(".message.assistant:last-child .work-now")?.innerText')
        assert.match(status,/LatihanForm.*terbaca/i)
        assert.doesNotMatch(status,/Budi Santoso/)
        assert.match(status,/Hentikan/)
        console.log('PASS: in-chat permissions, observation count and stop control during plan')
      }
      await shot('langkah')
    })
    console.log('jawaban:',first.slice(0,200),'\nlangkah:',live.join(' > '),'\nnyata:',seen.replace(/\r?\n/g,' ; '))
    for(const want of ['Nama=Budi Santoso','Kota=Garut','klik=periksa'])assert.ok(seen.includes(want),want)
    await shot('selesai')
    if(focus){
      assert.equal(await js('!!document.querySelector(".progress-preview")'),false)
      await mode('Akses penuh',2)
    }
    await open()
    const refused=await send('hapus data di aplikasi latihan form',async()=>{
      if(!focus){await wait();await answer(true)}
      await until(async()=>{assert.doesNotMatch(await card(),/Pakai LatihanForm/);if(/Hapus data/.test(await card()))return true;await inProgress()},'card for an important step');await shot('penting');await answer(false)
    })
    console.log('ditolak:',refused.slice(0,200));assert.doesNotMatch(seen,/klik=hapus/)
    if(focus){
      console.log('PASS: full mode skipped routine permission and retained delete confirmation')
      await mode('Agent',1)
    }
    if(!real){
      // Stop in the middle: nothing more happens in the window.
      await open();hang=true
      const stopped=send('isi nama Budi Santoso di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',async()=>{
        await wait();await answer(true);await until(()=>seen.includes('Nama='),'first step');await js('document.querySelector(".stop-button").click()')
      })
      await stopped;hang=false;await delay(1500)
      assert.doesNotMatch(seen,/Kota=|klik=/);console.log('PASS: Stop ends the work in the window')
      // The bar on the screen stops it too, and the chat then says so and offers to run it again.
      await open();hang=true
      await send('isi nama Budi Santoso di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',async()=>{
        await wait();await answer(true);await until(()=>seen.includes('Nama='),'first step')
        const bar=require('electron').BrowserWindow.getAllWindows().find(w=>w.getTitle()==='Kontrol remote Cik Hermes');assert.ok(bar,'control bar')
        await bar.webContents.executeJavaScript('document.getElementById("stop").click()')
      });hang=false
      const why=await js('document.querySelector(".message.assistant:last-child").innerText')
      assert.match(why,/Ambil alih[\s\S]*Langkah terakhirnya[\s\S]*Jalankan lagi/);assert.doesNotMatch(why,/Remote dihentikan/)
      await open()
      await js('[...document.querySelectorAll(".retry-row button")].find(b=>b.innerText.includes("Jalankan lagi")).click()')
      await wait();await answer(true)
      await until(()=>seen.includes('klik=periksa'),'the task ran again')
      await until(()=>js('!document.querySelector("[aria-label=\'Hentikan agent\']")'),'completed response')
      console.log('PASS: the bar names who stopped it, and Jalankan lagi does the task again')
    }
    if(process.argv.includes('--device-analysis')){
      const inventory=await send('aplikasi apa aja yang terbuka di Windows?')
      assert.match(inventory,/Terbuka di Windows/i)
      assert.match(inventory,/Latihan ?Form/i)
      assert.doesNotMatch(inventory,/Budi Santoso|Data Warga|Garut/i)
      const vague=await send('minimize app ini ke taskbar please')
      assert.match(vague,/mana yang mau diminimalkan/i)
      assert.match(vague,/Latihan ?Form/i)
      const devicePrompt=await send('app apa yang muncul di layar?')
      assert.match(devicePrompt,/HP atau di laptop/i)
      const onLaptop=await send('laptop aja')
      assert.match(onLaptop,/sedang aktif|Fokus Windows belum terbaca/i)
      console.log('PASS: short reply continues only a screen question')
      const unclear=await send('pilih tab yang tadi di HP dong')
      assert.match(unclear,/belum menyentuh HP/i)
      const cancelled=await send('lagi rapat, jangan tutup aplikasi latihan form dulu')
      assert.match(cancelled,/tidak menjalankan tindakan/i)
      console.log('PASS: unclear phone target and cancelled close answered without action')
      const point=await send('klik dulu yang tadi kan ada di situ, jangan sampai salah ya')
      assert.match(point,/yang mana/i)
      const shrunk=await send('Edge kecilin ya, gak butuh layar penuh sekarang')
      assert.match(shrunk,/zoom isi.*ukuran jendela.*taskbar/i)
      const cancelWindow=await send('Word jangan ditutup')
      assert.match(cancelWindow,/tidak menjalankan tindakan/i)
      console.log('PASS: withheld unnamed click, asked about size and respected a trailing refusal')
      const minimized=await send('aplikasi latihan form minimize dulu ya, lagi fokus kerja di Word')
      assert.match(minimized,/sudah dikecilkan/i)
      console.log('PASS: local inventory, ambiguous target, minimized only practice window')
    }
    const closed=await send('tutup aplikasi latihan form',async()=>{await wait();await answer(true)})
    console.log('tutup:',closed);assert.match(closed,/sudah ditutup/)
    console.log('PASS: task from the chat done in a real window, permissions asked, steps shown, refusal respected, app closed')
    }
    if(process.argv.includes('--device-analysis')){
      const confirm=await send('eits, sembunyikan Word yang tadi baru dibuka, aku butuh ruang layar buat Spotify')
      assert.match(confirm,/minimalkan Word ke taskbar/i)
      const clarify=await send('Halo kak, bisa close Zoom ya meetingnya selesai')
      assert.match(clarify,/tutup jendela Zoom/i)
      const phoneTarget=await send('di HP tap Kalender atau Galeri')
      assert.match(phoneTarget,/mana/i)
      console.log('PASS: conversational window targets and two possible phone controls requested clarification')
      if(real){
        await mode('Akses penuh',2)
        const phoneResult=await send('tolong di hape buka Jam lalu ketuk tab Stopwatch ya',async()=>{
          await until(()=>js('!!document.querySelector(".stop-button")'),'phone submitted')
          await until(async()=>{
            await inProgress()
            assert.doesNotMatch(await card(),/Kendalikan/)
            return js('!!document.querySelector(".progress-phone img")?.naturalWidth')
          },'phone frame')
          await shot('phone')
        })
        assert.match(phoneResult,/Stopwatch.*sudah dipilih/i)
        assert.equal(handset.phone.clockTab,'Stopwatch')
        assert.equal(handset.sent.filter(r=>r[0]==='tap').length,1)
        assert.equal(await js('!!document.querySelector(".progress-phone")'),false)
        console.log('PASS: full access, simulated phone, real Qwen, live preview and one verified tap')
        await mode('Agent',1)
        const folder=process.env.CIKHARMES_WORKSPACE
        const deck=await send('buatkan saya file ppt tentang dunia ini',async()=>{
          await until(()=>js('!!document.querySelector(".stop-button")'),'presentation submitted')
          await until(async()=>{if(await js('!!document.querySelector(".accept-operation")'))return true;await inProgress()},'card for an important step')
          assert.match(await card(),/Simpan 5 slide ke proyek/)
          await shot('slide')
          await answer(true)
        })
        const name=deck.match(/Presentasi-\d+\.pptx/)?.[0]
        assert.ok(name,deck.slice(0,200))
        const file=path.join(folder,name)
        const archive=await require('jszip').loadAsync(fs.readFileSync(file),{checkCRC32:true})
        const slides=archive.file(/^ppt\/slides\/slide\d+\.xml$/)
        assert.equal(slides.length,5)
        const content=(await Promise.all(slides.map(s=>s.async('text')))).join('\n')
        assert.match(content,/bumi|dunia|planet|alam semesta/i)
        console.log('PASS: real model wrote a verified five-slide PPTX directly from chat')
        if(process.argv.includes('--preview'))fs.copyFileSync(file,path.join(os.tmpdir(),'cikharmes-slide-preview.pptx'))
      }
      const firstRound=await send('latihan agent')
      const nextRound=await send('latihan agent')
      for(const report of [firstRound,nextRound]){
        assert.match(report,/41\/41 lulus/)
        assert.match(report,/42\/42 lulus/)
      }
      const round=text=>Number(/putaran (\d+)/.exec(text)?.[1])
      assert.equal(round(nextRound),round(firstRound)+1)
      console.log('PASS: two practice rounds from chat, 41/41 groups with 42/42 rotating prompts each')
    }
  }finally{form?.kill();server.closeAllConnections();server.close();await delay(300);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250})}
}
module.exports={prepare,run}
