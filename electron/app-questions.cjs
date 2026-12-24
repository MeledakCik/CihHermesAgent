// Finds the built-in answer that an everyday question is about, by comparing it with example questions
// (base-questions.json). Every word that carries meaning has to be known for that answer, so “cara ganti tema
// wordpress” finds nothing. Nothing leaves the laptop and no model is used.
const examples=require('./base-questions.json')
const same=Object.entries({
  sambung:'hubung connect konek koneksi nyambung sambungan pairing',hapus:'delete buang hilangkan hapusin apus',buat:'bikin generate membikin',ganti:'ubah pindah switch tukar mindah',
  unggah:'upload lampir attach unggahan lampiran attachment',unduh:'download donlot ngunduh',simpan:'save nyimpen simpen kesimpen nyimpan tersimpan',lihat:'liat cek ngecek ngeliat periksa tampil',
  kirim:'ngirim kirimin terkirim',gambar:'foto image png jpg jpeg gambaran',jawab:'jawaban balas balasan respon jawabnya',lama:'lambat lemot lelet lamban',cepat:'ngebut cepet',
  gratis:'free gratisan',bayar:'berbayar biaya harga langganan tarif',mati:'matiin nonaktif off',nyala:'aktif hidup idup on nyalain',sandi:'password passwd',perbarui:'update pembaruan upgrade perbarui',
  copot:'uninstall mencopot',pasang:'install instal terpasang',tutup:'close nutup ketutup',internet:'offline online sinyal',baca:'membaca bacain kebaca terbaca deteksi kedetect terdeteksi kebaca',
  suara:'ngomong bicara mikrofon mic voice dikte omong',berhenti:'stop henti batal cancel',chat:'percakapan obrolan pesan',dokumen:'file berkas pdf word docx',akun:'account',masuk:'login signin',
  keluar:'logout signout',hp:'hape handphone ponsel android',laptop:'komputer pc',website:'web situs',skill:'skil',salah:'ngaco ngawur keliru ngarang mengarang halu',pintas:'shortcut pintasan hotkey',
  diam:'diem respons merespons dengar nyaut',semua:'seluruh all',batas:'limit maksimal maks maksimum ukuran',izin:'ijin izinkan persetujuan',belajar:'latih ajar ngajar',ingat:'inget ingatan memori',
  jadwal:'terjadwal jadwalin',ulang:'berulang repeat',kode:'coding koding ngoding',beda:'bedanya perbedaan berbeda mending',terang:'light',gelap:'dark',kontrol:'kendali ngendali remote ngontrol kendaliin ngendaliin mengendalikan',kepakai:'kepake terpakai dipakainya',buka:'ngebuka terbuka kebuka',
  data:'datanya',kuota:'jatah',tulis:'tulisan teks',tambah:'nambah tambahin',jalan:'jalanin berjalan running',edit:'ngedit mengolah olah'}).flatMap(([to,from])=>[[to,to],...from.split(' ').map(word=>[word,to])])
const known=new Map(same)
const skip=new Set(('yang untuk dari dengan dan atau di ke itu ini ya sih dong deh kok nih tuh lah kah aja saja juga lagi udah sudah masih bisa boleh cara gimana bagaimana kenapa mengapa apa apakah berapa mana dimana kemana kapan siapa ada adalah '+
  'aku saya gue gw gua ku kamu lu elo mu anda cik hermes cikhermes sini disini kesini tidak ga gak nggak enggak engga ngga tak mau pengen ingin biar supaya agar kalau kalo pas waktu saat jadi buat terus banget sekali nya si para oleh pada '+
  'harus perlu tolong coba dulu tadi sekarang tiap setiap itu ini lewat pakai pake dipakai dipake makai gunakan sendiri langsung tetap tetep begitu gitu gini bang kak bro min minta kasih tahu tau jelaskan jelasin tentang soal sama per punya dapat dapet ke').split(' '))
const stems=new Map()
function stem(word){
  if(known.has(word))return known.get(word)
  if(stems.has(word))return stems.get(word)
  let out=word
  const forms=new Set([word]),ends=/(?:nya|kan|in|ku|mu|an|i)$/
  for(let i=0;i<2;i++)for(const form of [...forms]){const cut=form.replace(ends,'');if(cut.length>2)forms.add(cut)}
  for(const form of [...forms])for(const [head,back] of [[/^(?:di|ter|ke|se|ber|nge|ng|per)/,''],[/^me(?:ng|n|m)?/,''],[/^me/,''],[/^meny/,'s'],[/^ny/,'s'],[/^mem/,'p'],[/^men/,'t'],[/^meng/,'k'],[/^(?:mem|di)per/,'']]){
    const cut=form.replace(head,back);if(cut!==form&&cut.length>2)forms.add(cut)
  }
  const hit=[...forms].find(form=>known.has(form))
  if(hit)out=known.get(hit)
  else out=word.replace(/(?:nya|kan|in|ku|mu)$/,'').replace(/^(?:di|ter)(?=\w{4})/,'')||word
  if(stems.size<5000)stems.set(word,out)
  return out
}
const split=text=>String(text).toLowerCase().replace(/hai cik/g,'haicik').replace(/cik[ -]?(base|flash|pro)(?:[ -]?v1)?/g,'model$1').replace(/\b(?:aplikasi|app)(?:nya)? (?=ini\b|cik\b)|\bapp\b/g,' ').replace(/api key|kunci api/g,'apikey').replace(/mode gelap|dark mode|mode malam/g,'gelap').replace(/latar belakang|background/g,'latarbelakang').match(/[a-z0-9]+/g)||[]
const words=text=>{const all=split(text);return new Set(all.filter((word,i)=>!skip.has(word)||word==='buat'&&/^(?:gambar|ppt|skill|file|pdf|alarm|presentasi)/.test(all[i+1]||'')).map(stem).filter(word=>word.length>1&&!skip.has(word)))}
// Says that the question is about this app and not about something with the same name.
const anchor=/\bcik ?hermes\b|\baplikasi ini\b|\bapp ini\b|\b(?:kamu|lu|elo)\b|\b(?:di|ke) ?sini\b|\b(?:jawaban|dari|respon|suara|pikiran)mu\b|\bcik\b/i
const asking=/\?|\b(?:cara(?:nya)?|gimana|bagaimana|kenapa|mengapa|kok|apa(?:kah)?|berapa|(?:di ?|ke ?)?mana|kapan|siapa|bisa(?:kah)?|boleh|kalau|kalo|jelas(?:kan|in)|mending|ngawur|ngaco|kena|habis|beda(?:nya)?|diem|diam|error|gagal|hilang|putus|biar|supaya|ga sih|daftar)\b|\b(?:ga|gak|nggak|enggak|tidak)\s*$/i
const why=/\b(?:kenapa|mengapa|kok|knp)\b/i
// “Skill apa saja yang ada” wants a list, “cara bikin skill” wants steps. The same words, another answer.
// “Apa itu skill” and “cara bikin skill”, or “hapus chat lama” and “chat lama tidak terhapus”, differ as well.
const meaning=/\bapa(?:kah)? (?:itu|sih|guna\w*)\b|\bitu apa\b|\bguna(?:nya)?\b/i,not=/\b(?:tidak|ga|gak|nggak|enggak|jangan)\s+(?!sih\b|ya\b|di sini\b|sini\b|kamu\b)\w+/i
const list=/\bapa (?:aja|saja|lagi|sih yang)\b/i,towards=/\bke ?mana\b/i
const rows=Object.entries(examples).flatMap(([id,questions])=>questions.map(text=>({id,words:words(text),anchored:anchor.test(text),why:why.test(text),meaning:meaning.test(text),not:not.test(text),list:list.test(text),towards:towards.test(text)})))
const count=new Map(),vocabulary=new Map()
for(const row of rows){
  const all=vocabulary.get(row.id)||vocabulary.set(row.id,new Set()).get(row.id)
  for(const word of row.words)all.add(word)
}
for(const all of vocabulary.values())for(const word of all)count.set(word,(count.get(word)||0)+1)
const weight=word=>Math.log(1+vocabulary.size/(count.get(word)||.5))
const total=set=>[...set].reduce((sum,word)=>sum+weight(word),0)
function similar(text,entries,{least=.66}={}){
  if(typeof text!=='string'||text.length>120||/[\r\n]/.test(text)||!asking.test(text))return null
  const query=words(text)
  if(!query.size||query.size>7)return null
  // One word is only enough for the same short question.
  if(query.size===1)least=.95
  const here=anchor.test(text),reason=why.test(text),many=list.test(text),means=meaning.test(text),denied=not.test(text),target=towards.test(text),size=total(query),live=new Map(entries.map(row=>[row.id,row]))
  let best=null
  for(const row of rows){
    if(!live.has(row.id)||row.anchored&&!here||row.list!==many||row.towards!==target||!row.words.size)continue
    const all=vocabulary.get(row.id)
    if([...query].some(word=>!all.has(word)))continue
    const common=total(new Set([...query].filter(word=>row.words.has(word))))
    const score=2*common/(size+total(row.words))*(reason===row.why?1:.88)*(means===row.meaning?1:.88)*(denied===row.not?1:.9)
    if(score>=least&&(!best||score>best.score))best={score,id:row.id}
  }
  return best?live.get(best.id):null
}
module.exports={similar,words}
