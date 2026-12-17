// Training Lab dataset: thousands of everyday Indonesian requests built from templates, with their route.
// This is practice data. Rules may be improved on it, so its score proves less than the held-out sets.
//
//   node scripts/dataset.cjs                 score per category, written by the lab too
//   node scripts/dataset.cjs --write <file>  also write every row as JSON lines (for training a model later)
//   node scripts/dataset.cjs --misses        print a sample of misses
//
// Same seed, same rows. Each row: {intent, text, style}.
const fs=require('node:fs')
let seed=20261217
const rand=()=>((seed=Math.imul(seed^seed>>>15,2246822507)+0x6d2b79f5|0)>>>0)/4294967296
const pick=list=>list[Math.floor(rand()*list.length)]

const apps=['spotify','discord','chrome','notepad','vscode','telegram','word','excel','steam','obs']
const chats=['whatsapp','wa','telegram','discord']
const people=['ibu','bapak','andi','rina','bos','dosen','grup kelas','grup kantor','kakak','adik']
const cities=['jakarta','bandung','surabaya','medan','jogja','malang','bogor','depok','semarang','makassar']
const files=['package.json','readme.md','src/main.ts','catatan.txt','config.yaml','app.py','index.html']
const terms=['api','docker','regex','kubernetes','dns','cache','firewall','vpn','ram','ssd','oop','sql']
const units=[['5','km','mil'],['100','celcius','fahrenheit'],['3','kg','pon'],['12','inch','cm'],['2','liter','ml'],['60','mph','km/jam']]
const intents={
  pengingat:[
    ()=>pick(['ingetin','ingatkan','tolong ingetin','reminder'])+' aku '+pick(['minum obat','angkat jemuran','meeting','telpon ibu','bayar listrik'])+' '+pick(['jam 7 malam','15 menit lagi','besok jam 6 pagi','jam 4 sore','30 menit lagi']),
    ()=>'timer '+pick(['5','10','25','45'])+' '+pick(['menit','mnt']),
    ()=>pick(['10','20','45'])+' menit lagi '+pick(['ingetin','bilangin'])+' '+pick(['matiin kompor','cek oven','jemput adik']),
  ],
  'aksi cepat':[
    ()=>pick(['buka','bukain','tolong buka','buka dong'])+' '+pick(apps),
    ()=>pick(['naikin','turunin','kecilin','gedein'])+' volume'+pick(['',' dikit',' 20 persen']),
    ()=>pick(['skip lagu','lagu berikutnya','pause lagunya','putar musiknya','next lagu']),
    ()=>pick(['matiin','nyalain'])+' '+pick(['wifi','bluetooth']),
  ],
  // “Screenshot” alone may mean “look at my screen”. Both routes are fine.
  'aksi cepat/lihat layar':[()=>pick(['screenshot','ss layar','ambil screenshot'])],
  jendela:[()=>pick(['tutup','tutupin','minimize','kecilkan'])+' '+pick(['spotify','discord','notepad','telegram','obs','steam'])],
  komputer:[
    ()=>pick(['ada chat baru di ','cek pesan di ','ada dm baru di '])+pick(chats)+pick([' ga',' gak','','?']),
    ()=>pick(['bales','balas'])+' '+pick(['wa','telegram'])+' dari '+pick(people)+' bilang '+pick(['otw','siap','oke nanti aku kabarin','makasih ya']),
    ()=>'di '+pick(['excel','word'])+' '+pick(['ketik judul laporan','isi kolom A angka 1 sampai 10','bikin tabel nama dan nilai']),
  ],
  dasar:[
    ()=>{const a=1+Math.floor(rand()*900),b=1+Math.floor(rand()*90);return pick([a+' '+pick(['kali','x','dikali'])+' '+b,a+' '+pick(['tambah','ditambah','+'])+' '+b,a*b+' dibagi '+b])+' '+pick(['berapa','brp','jadi berapa',''])},
    ()=>pick(['jam berapa sekarang','skrg jam brp','tanggal berapa hari ini','hari ini hari apa']),
    ()=>pick(['sisa baterai laptop berapa','batre laptop tinggal brp','cek baterai laptop']),
  ],
  hp:[()=>pick(['cek baterai hp','batre hp sisa brp','baterai ponselku berapa persen','cek batre hape']),()=>pick(['buka ','di hp buka '])+pick(['instagram','kamera','youtube','whatsapp'])+' di hp'],
  obrolan:[
    ()=>pick(['apa itu ','jelasin ','apa bedanya ','maksudnya '])+pick(terms)+pick(['',' dong','?']),
    ()=>pick(['bikinin','buatin','tolong buat'])+' '+pick(['caption ig','ucapan ultah','pesan maaf','email izin sakit'])+' buat '+pick(people)+pick([', jangan dikirim',' drafnya aja','']),
    ()=>pick(['makasih ya','wkwk lucu','lagi capek nih','halo apa kabar','kamu bisa apa aja']),
  ],
  'web.search/web':[()=>pick(['harga emas hari ini','harga bensin hari ini','kurs dollar hari ini','berita terbaru soal gempa','harga iphone terbaru sekarang','skor bola semalam'])],
  rutinitas:[()=>pick(['cuaca ','besok hujan ga di ','cuaca hari ini di '])+pick(cities)+pick(['',' gimana','?'])],
  'file.read':[()=>pick(['baca ','buka isi file ','tampilkan isi file ','baca file '])+pick(files)],
  'proses.daftar':[()=>pick(['aplikasi apa yang paling makan ram','program apa yg bikin laptop lemot','cek proses yang paling berat','apa aja yang lagi makan cpu banyak'])],
  'git.status/git.changes':[()=>pick(['git status','cek git status','ada perubahan apa aja di repo ini','perubahan git apa saja'])],
  'ukur.ubah':[()=>{const [n,a,b]=pick(units);return pick([n+' '+a+' berapa '+b,'ubah '+n+' '+a+' ke '+b,n+' '+a+' ke '+b])}],
  depup:[()=>pick(['web aku udah live belum','cek situs ini udah online apa belom','publikasikan web ini','website ini sudah tayang?'])],
}
// Everyday noise, applied after the template.
const styles=[['biasa',s=>s],['huruf kecil',s=>s.toLowerCase()],['sapaan',s=>pick(['bro, ','kak ','cik, '])+s],['partikel',s=>s+pick([' dong',' ya',' plis',' deh'])],
  ['singkatan',s=>s.replace(/\bberapa\b/g,'brp').replace(/\byang\b/g,'yg').replace(/\bsekarang\b/g,'skrg').replace(/\bgimana\b/g,'gmn')],['huruf panjang',s=>s.replace(/([aiueo])$/,'$1$1$1')]]
function build(perIntent=720){
  const rows=[],seen=new Set()
  for(const [intent,makers] of Object.entries(intents)){
    for(let tries=0,n=0;n<perIntent&&tries<perIntent*30;tries++){
      const [style,change]=pick(styles),text=change(pick(makers)()).replace(/\s+/g,' ').trim()
      if(seen.has(text))continue
      seen.add(text);rows.push({intent,text,style});n++
    }
  }
  return rows
}
function score(rows,{route,judge}){
  const by={},misses=[]
  for(const row of rows){
    const got=judge(row.intent,route(row.text)),b=by[row.intent]??={ok:0,total:0}
    b.total++
    if(got==='benar')b.ok++;else misses.push({...row,got:route(row.text).got})
  }
  const ok=Object.values(by).reduce((n,b)=>n+b.ok,0)
  return {ok,total:rows.length,score:ok/rows.length,by,misses}
}
module.exports={build,score}
if(require.main===module){
  const rows=build(),result=score(rows,require('./exercise-understanding.cjs'))
  console.log('Dataset '+rows.length+' kalimat · '+(result.score*100).toFixed(1)+'%')
  for(const [k,b] of Object.entries(result.by))console.log('  '+k.padEnd(24)+String(b.ok).padStart(5)+'/'+b.total+'  '+(b.ok*100/b.total).toFixed(1)+'%')
  const at=process.argv.indexOf('--write')
  if(at>0&&process.argv[at+1])fs.writeFileSync(process.argv[at+1],rows.map(r=>JSON.stringify(r)).join('\n')+'\n')
  if(process.argv.includes('--misses'))for(const m of result.misses.slice(0,60))console.log(m.intent+' | '+m.got+' | '+m.text)
}
