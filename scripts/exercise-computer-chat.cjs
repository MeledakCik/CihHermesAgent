// The whole way through the app: a task typed in the chat, the permission cards, the live steps, Stop, and a real window.
// The model is a small stand-in that follows the window it is shown, unless CIKHARMES_BRAIN_ROOT names the real one.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path')
const {execFileSync,spawn}=require('node:child_process')
const real=process.env.CIKHARMES_BRAIN_ROOT
let base,hang=false
const say=(response,delta,finish)=>{response.writeHead(200,{'content-type':'text/event-stream'});response.end('data: '+JSON.stringify({choices:[{delta,finish_reason:finish}]})+'\n\ndata: [DONE]\n\n')}
const server=http.createServer((request,response)=>{
  let raw='';request.on('data',d=>{raw+=d}).on('end',()=>{
    const {messages}=JSON.parse(raw),all=messages.map(m=>m.content||'').join('\n'),task=messages[1].content.split('\n')[0],done=messages.filter(m=>m.role==='tool').length
    const find=name=>Number(new RegExp('\\[(\\d+)\\] \\S+ '+name).exec(all)?.[1])
    const plan=/hapus/i.test(task)?[['klik',{nomor:find('Hapus data')}]]:[['ketik',{nomor:find('Nama'),teks:'Budi Santoso'}],['klik',{nomor:find('Garut')}],['klik',{nomor:find('Periksa data')}]]
    const next=plan[done]
    if(hang&&done)return
    if(!next)return say(response,{content:/Dibatalkan/.test(all)?'Oke, datanya tidak kuhapus.':'Nama, kota, dan pemeriksaan sudah beres.'},'stop')
    say(response,{tool_calls:[{index:0,id:'c'+done,function:{name:'komputer_'+next[0],arguments:JSON.stringify(next[1])}}]},'tool_calls')
  })
})
function prepare(root){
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
  try{
    await js('window.hermes.saveSettings({mode:"agent",workspaceAccess:true})')
    await open()
    let live=[]
    const first=await send('isi nama Budi Santoso di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',async()=>{
      await wait()
      if(process.argv.includes('--device-analysis'))await until(()=>js('document.querySelector(".message.assistant:last-child .work-now")?.innerText.includes("Menunggu izin")'),'waiting in chat')
      assert.match(await card(),/Pakai LatihanForm untuk tugas ini\?[\s\S]*tetap di laptop ini/);await shot('izin');await answer(true)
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
    await open()
    const refused=await send('hapus data di aplikasi latihan form',async()=>{
      await wait();await answer(true);await until(async()=>{if(/Hapus data/.test(await card()))return true;await inProgress()},'card for an important step');await shot('penting');await answer(false)
    })
    console.log('ditolak:',refused.slice(0,200));assert.doesNotMatch(seen,/klik=hapus/)
    if(!real){
      // Stop in the middle: nothing more happens in the window.
      await open();hang=true
      const stopped=send('isi nama Budi Santoso di aplikasi latihan form, pilih kota Garut, lalu periksa datanya',async()=>{
        await wait();await answer(true);await until(()=>seen.includes('Nama='),'first step');await js('document.querySelector(".stop-button").click()')
      })
      await stopped;hang=false;await delay(1500)
      assert.doesNotMatch(seen,/Kota=|klik=/);console.log('PASS: Stop ends the work in the window')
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
    if(process.argv.includes('--device-analysis')){
      const firstRound=await send('latihan agent')
      const nextRound=await send('latihan agent')
      for(const report of [firstRound,nextRound]){
        assert.match(report,/41\/41 lulus/)
        assert.match(report,/32\/32 lulus/)
      }
      const round=text=>Number(/putaran (\d+)/.exec(text)?.[1])
      assert.equal(round(nextRound),round(firstRound)+1)
      console.log('PASS: two practice rounds from chat, 41/41 groups with 32/32 rotating prompts each')
    }
  }finally{form?.kill();server.closeAllConnections();server.close();await delay(300);fs.rmSync(dir,{recursive:true,force:true,maxRetries:8,retryDelay:250})}
}
module.exports={prepare,run}
