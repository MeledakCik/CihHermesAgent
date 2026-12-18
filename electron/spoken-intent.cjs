// Train a tiny TF-IDF index on curated everyday requests, once per process.
// It can only *offer* read tools. It never supplies arguments or an approval.
const examples={
  'proses.daftar':[
    'apa yang bikin laptop gue ngelag','app mana yang bikin pc lamban','cek kenapa komputer lelet','apaan yang bikin laptop berat',
    'cek aplikasi mana paling nguras ram','proses mana paling nyedot cpu','program yang makan banyak memory','ram banyak kepake apa',
    'siapa yang ngabisin ram di komputer','software mana paling boros memori','ada aplikasi yang bikin laptop lambat','apa yang bikin pc ngadat',
    'aplikasi yang lagi jalan di background','tunjukin daftar program aktif','siapa yang bikin cpu penuh','cek pemakaian ram aplikasi',
    'app apa bikin laptop panas pas kerja','program mana paling bikin laptop lemot','cek proses yang bikin laptop panas dan boros baterai','cek kenapa laptop jadi lag','kasih tahu aplikasi apa bikin komputer berat','aplikasi background bikin laptop slow','cek kenapa laptopku ngadat','app mana yang banyak pakai ram','ram laptop gue habis buat apa','ada yang nguras ram','cek aplikasi mana nguras memori laptop','cek ram siapa yang ngabisin','cek laptop apa yang nyedot ram',
  ],
  'chat.cari':[
    'tolong temukan chat kita dulu','cari lagi obrolan kita tentang tugas','tunjukkan lagi percakapan kita sebelumnya',
    'kamu ingat tidak chat kita soal kerjaan','temukan diskusi kita yang kemarin','tampilkan riwayat obrolan lama','cek lagi obrolan kita','topik apa yang kita bahas di chat terakhir',
    'ingat obrolan kita sebelumnya tentang kuliah','mana chat kita waktu itu','bisa munculkan chat lama','coba cek percakapan terdahulu',
  ],
  'skill.daftar':['skill apa yang kamu punya','opsi skill yang tersedia','skill apa aja yang ada','sebutkan semua skillmu','punya skill apa','list skill bawaan'],
  'port.list':['port 3000 dipakai siapa','cek port 8080 yang lagi kepake','apa yang jalan di port 5000','yang pakai port 9000 proses apa','program mana pakai port 3000'],
  // Negative neighbours keep definitions, complaints and general advice out.
  chat:['apa itu memori komputer','ram laptop bagusnya berapa','apa penyebab laptop lemot','cara supaya pc tidak lambat','berapa harga ram laptop',
    'tips atasi laptop ngelag','aplikasi untuk mempercepat komputer','cara membuka chat lama','lupa chat kemarin','cara membuat skill baru','apa itu port'],
}
const synonyms={
  pc:'laptop',komputer:'laptop',laptopku:'laptop',laptopnya:'laptop',pcku:'laptop',
  memory:'ram',memori:'ram',ramnya:'ram',processor:'cpu',prosesor:'cpu',
  apps:'app',aplikasi:'app',software:'app',program:'app',proses:'app',
  ngelag:'lemot',slow:'lemot',lemotnya:'lemot',lag:'lemot',lelet:'lemot',lamban:'lemot',lambat:'lemot',ngadat:'lemot',berat:'lemot',
  nguras:'boros',nyedot:'boros',makan:'boros',ngabisin:'boros',kepake:'pakai',kepakai:'pakai',dipake:'pakai',make:'pakai',dipakai:'pakai',
  obrolan:'chat',diskusi:'chat',percakapan:'chat',chatku:'chat',kemaren:'kemarin',inget:'ingat',
  tunjukin:'tampilkan',tunjukkan:'tampilkan',temuin:'cari',temukan:'cari',carikan:'cari',apaan:'apa',cekin:'cek',panas:'lemot',macet:'lemot',nyangkut:'lemot',temukanlah:'cari',beratnya:'lemot',munculin:'tampilkan',membuat:'bikin',skillmu:'skill',
}
const ignore=new Set('tolong dong yang gue gua gw aku ku saya dan di untuk coba bantu dong ya ga gak kamu nih ini itu deh sih lah banget lagi skrg saat sekarang pengen tau tahu ingin bisa'.split(' '))
function tokens(text){
  return (text.toLowerCase().match(/[a-z]+|\d+/g)||[]).filter(w=>!ignore.has(w)).map(w=>Object.hasOwn(synonyms,w)?synonyms[w]:/^\d+$/.test(w)?'#':w)
}
function train(source){
  const rows=Object.entries(source).flatMap(([id,lines])=>lines.map(s=>({id,terms:new Set(tokens(s))})))
  const df=new Map()
  for(const {terms} of rows)for(const token of terms)df.set(token,1+(df.get(token)||0))
  const weights=new Map([...df].map(([term,n])=>[term,1+Math.log((1+rows.length)/(1+n))]))
  const norm=terms=>Math.sqrt([...terms].reduce((n,t)=>n+(weights.get(t)||0)**2,0))
  for(const row of rows)row.size=norm(row.terms)
  return words=>{
    const terms=new Set(words.filter(t=>weights.has(t))),size=norm(terms)
    if(terms.size<2||!size)return ''
    const scores=new Map()
    for(const row of rows){
      let product=0
      for(const t of row.terms)if(terms.has(t))product+=weights.get(t)**2
      const score=product/(row.size*size)
      if(score>(scores.get(row.id)||0))scores.set(row.id,score)
    }
    const [[id='',best=0]=[],[,second=0]=[]]=[...scores].sort((a,b)=>b[1]-a[1])
    return best>=0.56&&best-second>=0.08?id:''
  }
}
const predict=train(examples)
function readHint(text){
  if(typeof text==='string')text=text.replace(/\s+(?:tapi )?(?:jangan|tanpa)(?: perlu)? (?:di[- ]?|nge[- ]?)?(?:stop|close|tutup|mati|henti)\w*\b[^.!?]{0,55}[.!?]*$/i,'')
  if(typeof text!=='string'||text.length>150||/[\r\n:/\\@="“]|\b(?:jangan|tanpa|ga usah|gak usah|cara\w*|tutorial|panduan|tips|kenapa biasanya|penyebab\w*|solusi|apa itu|jelas\w*|harga|rekomendasi|beli|upgrade|tutup\w*|paksa|hapus\w*|berhenti\w*|kirim\w*|edit|buatkan|bikin\w* file|buka|lalu|kemudian|terus|sekalian|hp|hape|ponsel|android|game|server|situs|website|browser|wa|whatsapp|email|telegram|discord|grup|dm)\b/i.test(text))return ''
  const words=tokens(text),has=(...choices)=>choices.some(w=>words.includes(w))
  if(words.length>15||!has('laptop','app','cpu','ram','chat','skill','port'))return ''
  const id=predict(words)
  if(id==='proses.daftar'&&has('laptop','app','cpu','ram')&&has('lemot','boros','penuh','jalan','pakai','pemakaian','aktif','habis')&&has('apa','mana','cek','siapa','ada','tampilkan','daftar','pakai','paling'))return id
  if(id==='chat.cari'&&has('chat')&&has('kita','lama','riwayat','terakhir','sebelumnya','terdahulu')&&has('cari','mana','ingat','cek','tampilkan','munculkan'))return id
  if(id==='skill.daftar'&&has('skill')&&has('apa','tersedia','sebutkan','list'))return id
  if(id==='port.list'&&has('port')&&/\bport\s+(\d{1,5})\b/i.test(text)&&has('pakai','jalan','cek','siapa'))return id
  return ''
}
module.exports={readHint,exampleCount:Object.values(examples).flat().length}
