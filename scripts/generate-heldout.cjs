// Writes a NEW held-out sentence set with the laptop's own model, so the author of the routing rules is not
// the author of the test. Runs on the processor (no graphics card) and listens on 127.0.0.1 only.
//
//   node scripts/generate-heldout.cjs <app data folder> <output file> [per batch]
//
// Each category is described to the model in plain words, never by tool name. The label comes from the category,
// so read the output and drop sentences that do not fit before measuring. Never tune rules on the result.
const fs=require('node:fs')
const path=require('node:path')
const {createLocalBrain}=require('../electron/local-brain.cjs')

const [root,out,per='8']=process.argv.slice(2)
if(!root||!out){console.error('Pakai: node scripts/generate-heldout.cjs <folder data aplikasi> <file keluaran> [jumlah]');process.exit(2)}
const categories=[
  ['pengingat','minta diingatkan pada jam tertentu atau beberapa menit lagi, atau minta pasang timer'],
  ['aksi cepat','minta membuka satu aplikasi di laptop, mengatur volume suara, memutar, menjeda atau melewati lagu, menyalakan atau mematikan wifi'],
  ['jendela','minta menutup atau mengecilkan (minimize) jendela satu aplikasi yang disebut namanya'],
  ['komputer','minta membaca atau membalas chat di WhatsApp, Telegram atau Discord di laptop, atau mengerjakan sesuatu di dalam Excel atau Word'],
  ['dasar','menanyakan hasil hitungan angka sederhana, jam atau tanggal sekarang, atau sisa baterai laptop'],
  ['hp','menanyakan sisa baterai HP, atau minta membuka aplikasi di HP'],
  ['obrolan','bertanya arti atau penjelasan suatu istilah, minta dibuatkan draf pesan atau caption tanpa dikirim, atau sekadar ngobrol santai'],
  ['web.search/web','menanyakan informasi terbaru hari ini: berita, harga, kurs mata uang, atau skor pertandingan'],
  ['rutinitas','menanyakan cuaca di suatu kota'],
  ['file.read','minta menampilkan atau membaca isi satu file yang disebut namanya, misalnya package.json atau catatan.txt'],
  ['proses.daftar','menanyakan aplikasi atau program apa yang paling banyak memakai RAM atau CPU di laptop'],
  ['git.status/git.changes','menanyakan perubahan apa saja di repositori git proyek ini'],
  ['ukur.ubah','minta mengubah satuan, misalnya kilometer ke mil atau celsius ke fahrenheit'],
  ['depup','menanyakan apakah website proyek ini sudah online, atau minta website ini dipublikasikan'],
]
const styles=['santai sehari-hari dengan singkatan chat seperti brp, gmn, yg, skrg','dengan salah ketik kecil yang wajar','sopan dan lengkap','gaul Jakarta pakai gue, lu, dong, sih','campur sedikit bahasa Inggris','panjang dengan sedikit basa-basi di depan']
const clean=line=>line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').replace(/^["“']|["”']$/g,'').replace(/\s+/g,' ').trim()

async function main(){
  const brain=createLocalBrain({root,graphics:false})
  if(!brain.ready())throw Error('Otak lokal belum diunduh di '+root)
  const seen=new Set(),rows=[]
  for(const [label,describe] of categories)for(const style of styles){
    const text=await brain.use(async ({base,key,model})=>{
      const res=await fetch(base+'/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},
        body:JSON.stringify({model,temperature:0.9,max_tokens:500,chat_template_kwargs:{enable_thinking:false},messages:[
          {role:'system',content:'Kamu menulis contoh kalimat yang diketik orang Indonesia ke asisten AI di laptop mereka. Tulis hanya kalimatnya, satu per baris, tanpa nomor dan tanpa penjelasan.'},
          {role:'user',content:'Tulis '+per+' kalimat berbeda dari orang yang '+describe+'. Gaya bahasa: '+style+'. Tiap kalimat beda isi dan beda susunan.'}]})})
      if(!res.ok)throw Error('Model lokal menjawab '+res.status)
      return (await res.json()).choices?.[0]?.message?.content||''
    })
    for(const line of text.split(/\r?\n/).map(clean)){
      if(line.length<6||line.length>160||/[|]/.test(line)||seen.has(line.toLowerCase()))continue
      seen.add(line.toLowerCase());rows.push(label+' | '+line)
    }
    process.stdout.write(label+' · '+style.split(' ')[0]+' · '+rows.length+'\n')
  }
  brain.stop()
  fs.writeFileSync(out,'# Ditulis model lokal Qwen3.5 4B pada '+new Date().toISOString().slice(0,10)+' lewat scripts/generate-heldout.cjs. Belum diperiksa. tujuan | kalimat\n'+rows.join('\n')+'\n')
  console.log('Selesai: '+rows.length+' kalimat di '+path.basename(out))
}
main().catch(error=>{console.error(error.message);process.exit(1)})
