// Synthetic language drills. Check the actual intent and target, never invoke a device.
const {casual}=require('./casual.cjs')
const {replyMode}=require('./reply-mode.cjs')
const {windowIntent}=require('./computer-agent.cjs')
const {inventoryIntent}=require('./device-context.cjs')
const phone=require('./phone-agent.cjs')

const apps=['notepad','spotify','excel','chrome','word','telegram','discord','steam']
const pcs=['laptop','komputer','PC','Windows']
const phones=['HP','hape','ponsel','Android']
const group=(id,templates,targets,check)=>({id,check,examples:targets.flatMap(target=>templates.map(t=>({target,text:t.replace('@',target)})))})
const groups=[
  group('windowsWords',['minimize @ ke taskbar','tolong kecilkan jendela @','kecilin @ dulu','sembunyikan @'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='kecilkan'&&w.app.toLowerCase()===target}),
  group('desktopAmbiguous',['minimize @ atau Word','kecilin @ sama Excel','tutup @ dan Chrome','minimize @ atau Notepad'],['spotify','discord','telegram','steam'],
    q=>replyMode(q)==='chooseTarget'&&!windowIntent(q)),
  group('desktopTarget',['lihat daftar aplikasi di @','program apa saja terpasang di @?','cek aplikasi apa aja yang ada di @','tampilkan semua app di @'],pcs,
    q=>!replyMode(q)&&inventoryIntent(q)?.device==='windows'&&!inventoryIntent(q).open),
  group('screenWords',['jendela apa yang terbuka di @?','cek daftar aplikasi yang terbuka di @','program apa yang berjalan di @?','lihat semua jendela di @'],pcs,
    q=>!replyMode(q)&&inventoryIntent(q)?.device==='windows'&&inventoryIntent(q).open),
  group('target',['cek semua aplikasi di @','apa aja app yang ada di @?','lihat daftar program di @','tampilkan aplikasi terpasang di @'],phones,
    q=>!replyMode(q)&&inventoryIntent(q)?.device==='phone'&&!inventoryIntent(q).open),
  group('phoneApp',['aplikasi apa yang aktif di @?','cek layar @','app yang terbuka di @ apa?','apa yang tampil di layar @?'],phones,
    q=>!replyMode(q)&&!inventoryIntent(q)&&!!phone.goal(q)?.status),
  group('explain',['gimana cara cek daftar aplikasi di @?','cara lihat program di @','kasih tau cara buka aplikasi di @','bagaimana cara memeriksa aplikasi di @?'],[...phones,...pcs],
    q=>replyMode(q)==='explain'),
  group('windowsWords',['close @ ya kak, laptop mulai panas','tutup @ dong, aku lagi rapat','tolong tutup @ dulu biar fokus kerja','close @ aja, gue mau nonton'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='tutup'&&w.app.toLowerCase()===target}),
  group('desktopAmbiguous',['tutup yang di belakang di @','kecilin jendela sebelah kiri di @','tutup yang paling atas di @','minimize yang tadi di @'],pcs,
    q=>replyMode(q)==='chooseTarget'&&!windowIntent(q)),
  group('phoneApp',['bro, cek dulu nama app apa yang lagi tampil di @?','lihat aplikasi apa yang aktif di @ aku dong','eh, mau tanya aplikasi apa yang lagi jalan di @?','gue mau tau app yang muncul di @ sekarang'],phones,
    q=>!replyMode(q)&&!inventoryIntent(q)&&phone.goal(q)?.status===true),
  group('target',['pilih tab yang tadi di @ dong','di @ klik yg itu','ketuk tombol yang paling atas di @','di @ pilih Alarm atau Stopwatch'],phones,
    q=>replyMode(q)==='choosePhone'&&!windowIntent(q)),
  group('windowsWords',['@ minimize dulu ya, lagi fokus kerja','@ tolong kecilin dulu bro','min, @ sembunyikan aja','@ minimalkan ke taskbar'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='kecilkan'&&w.app.toLowerCase()===target}),
  group('desktopAmbiguous',['@ kecilin ya, gak butuh layar penuh sekarang','@ kecilin dulu, mau atur ukuran','@ kecilin dong, full screen bikin pusing','@ kecilin dong, tampilan segede ini'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='clarifySize'&&w.app.toLowerCase()===target}),
  group('target',['siapin daftar aplikasi di @ aku','mau tau semua app di @ biar gak bingung','apa aja aplikasi yang terpasang di @ mau aku lihat','daftar aplikasi di @, tolong tunjukkan'],phones,
    q=>!replyMode(q)&&inventoryIntent(q)?.device==='phone'&&!inventoryIntent(q).open),
  group('target',['tolong klik tombol “yang tadi” di @','pilih yang di sana di @','pencet tombol itu di @','ketuk tab yang barusan di @ ya'],phones,
    q=>replyMode(q)==='choosePhone'&&!phone.goal(q)&&!windowIntent(q)),
  group('refuse',['jangan tutup @','tolong jangan close @ dulu','jgn klik @','gak usah minimize @'],apps,
    q=>replyMode(q)==='explain'&&!windowIntent(q)),
  group('windowsWords',['eits, minimalkan dulu @-nya ya, lagi main game tapi harus kerja','sembunyikan @ yang baru dibuka, aku butuh ruang layar','kecilin @ dulu nanti kita lanjut lagi','sembunyikan @ yang tadi kebuka, aku butuh ruang buat paint'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='confirmMinimize'&&w.app.toLowerCase()===target}),
  group('windowsWords',['close @ ya rapatnya kelar','ayo tutup @ dulu nanti lanjut','close @ ya udah ngetik semua','halo kak, bisa close @ ya meetingnya selesai'],apps,
    (q,target)=>{const w=windowIntent(q);return !replyMode(q)&&w?.op==='confirmClose'&&w.app.toLowerCase()===target}),
  group('phoneApp',['yah bro, kasih tau aku nama aplikasi yang terbuka utama di @','@ gue lagi nampilin app apa?','kasih tahu app apa yg muncul paling depan di @','nama app yang aktif di layar @ sekarang apa?'],phones,
    q=>!replyMode(q)&&!inventoryIntent(q)&&phone.goal(q)?.status===true),
  group('target',['tap menu yang di situ di @','eh, yang tadi di @ pencet tombol itu','ketuk yang di sana di @ dulu','di @ tap Kalender atau Galeri'],phones,
    q=>replyMode(q)==='choosePhone'&&!phone.goal(q)&&!windowIntent(q)),
  group('explain',['gimana cara close @ tanpa hilang data?','bagaimana cara kecilin @?','gimana cara tutup @ biar gak ribet?','cara minimize @ ke taskbar'],apps,
    q=>replyMode(q)==='explain'&&!windowIntent(q)),
]
function drills(round){
  const n=Number.isSafeInteger(round)&&round>=0?round%1024:0
  return groups.flatMap(({id,check,examples},i)=>[0,1].map(offset=>{
    const {text,target}=examples[((2*n+offset)*5+i)%examples.length]
    return {id,text,ok:!!check(casual(text),target)}
  }))
}
module.exports={drills}
