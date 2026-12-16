// Every built-in tool, run for real from a plain sentence on a copy of this project, then checked another way.
// Usage: node scripts/exercise-tools.cjs   Needs the internet for the web tools. Nothing outside a temporary folder is changed.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),net=require('node:net')
const {execFileSync}=require('node:child_process')
const toolkit=require('../electron/toolkit.cjs'),council=require('../electron/council.cjs')
const root=path.resolve(__dirname,'..')
const git=(folder,...args)=>execFileSync('git',['-C',folder,...args],{encoding:'utf8',windowsHide:true,stdio:['ignore','pipe','ignore']}).trim()
async function main(){
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'cik-tools-')),folder=path.join(base,'proyek'),remote=path.join(base,'asal.git')
  let todos=[],ledger=council.empty();const notes=[],cards=[]
  const ctx={folder,agent:true,valid:()=>true,timeout:60000,ask:async op=>{cards.push(op.title);return true},
    learning:{todos:async()=>todos,editTodos:async fn=>{fn(todos);return todos},council:async fn=>fn(ledger),notes:async()=>notes,editNotes:async fn=>{fn(notes)}}}
  const server=net.createServer();const port=43117;await new Promise((r,no)=>server.once('error',no).listen(port,'127.0.0.1',r))
  const rows=[]
  const go=async(text,check,id,refuse)=>{
    const at=Date.now();let out='',call,ok=false
    try{
      call=typeof text==='string'?toolkit.parse(text):{id:text[0],args:text[1]}
      if(!call)throw Error('kalimat tidak dikenali')
      if(id&&call.id!==id)throw Error('salah tool '+call.id)
      out=await toolkit.call(call.id,call.args,{...ctx,signal:AbortSignal.timeout(90000)})
      ok=await check(out)===true
    }catch(error){out='ERROR '+error.message;ok=refuse?refuse.test(error.message):false}
    rows.push({id:call?.id||id||'?',ok})
    console.log((ok?'OK   ':'GAGAL')+' '+(call?.id||'?').padEnd(18)+' '+(typeof text==='string'?text:JSON.stringify(text[1])).slice(0,90).replace(/\n/g,' ')+' ['+(Date.now()-at)+' ms]'+(ok?'':'\n      '+out.slice(0,500)))
  }
  const at=f=>path.join(folder,f),read=f=>fs.readFileSync(at(f),'utf8')
  try{
    execFileSync('git',['clone','-q','--bare',root,remote],{stdio:'ignore',windowsHide:true})
    execFileSync('git',['clone','-q',remote,folder],{stdio:'ignore',windowsHide:true})
    git(folder,'config','user.name','Latihan');git(folder,'config','user.email','latihan@example.com');git(folder,'checkout','-q','-b','latihan')
    const all=git(folder,'ls-files').split('\n')
    // files and code
    await go('baca file package.json baris 1-5',o=>o.includes('"name": "cikharmes-agent"')&&!o.includes('"scripts"'))
    await go('cari file *.cs',o=>all.filter(f=>f.endsWith('.cs')).every(f=>o.includes(f)))
    await go('isi folder native',o=>fs.readdirSync(at('native')).every(f=>o.includes(f)))
    await go('cari teks "EnumWindows" di native',o=>{const hits=git(folder,'grep','-n','EnumWindows','--','native').split('\n');return hits.every(h=>o.includes(h.split(':').slice(0,2).join(':'))||o.includes(h.split(':')[0])&&new RegExp('\\b'+h.split(':')[1]+'\\b').test(o))})
    await go('kerangka file electron/clock.cjs',o=>read('electron/clock.cjs').split('\n').map(l=>/^(?:async )?function (\w+)/.exec(l)?.[1]).filter(Boolean).every(n=>o.includes(n)))
    await go('tulis file docs/latihan.md: # Latihan\nbaris kedua',()=>read('docs/latihan.md')==='# Latihan\nbaris kedua\n')
    await go('ganti "baris kedua" jadi "baris baru" di file docs/latihan.md',()=>read('docs/latihan.md')==='# Latihan\nbaris baru\n')
    await go('pindahkan file docs/latihan.md ke docs/catatan/latihan.md',()=>!fs.existsSync(at('docs/latihan.md'))&&read('docs/catatan/latihan.md').includes('baris baru'))
    fs.writeFileSync(at('contoh-env.js'),'const a = 1\nconst kunci = "AKIA'+'QWERTYUIOPASDFGH"\n')
    await go('cek rahasia di proyek',o=>o.includes('contoh-env.js:2')&&!o.includes('QWERTY'))
    fs.rmSync(at('contoh-env.js'))
    // git, scripts and shell
    fs.appendFileSync(at('README.md'),'\nbaris latihan\n')
    await go('lihat diff README.md',o=>o.includes('+baris latihan'))
    await go('commit perubahan: latihan tool nyata',()=>git(folder,'log','-1','--format=%s')==='latihan tool nyata'&&git(folder,'status','--porcelain')==='')
    const head=git(folder,'rev-parse','--short=8','HEAD')
    await go('lihat commit '+head,o=>o.includes('latihan tool nyata')&&o.includes('docs/catatan/latihan.md'))
    await go('push branch ini',()=>git(remote,'rev-parse','refs/heads/latihan')===git(folder,'rev-parse','HEAD'))
    fs.writeFileSync(at('package.json'),JSON.stringify({name:'x',private:true,scripts:{hitung:'node -e "console.log(6*7)"',gagal:'node -e "process.exit(3)"'}}))
    await go('jalankan skrip hitung',o=>/\b42\b/.test(o))
    await go('jalankan skrip gagal',()=>false,'script.run',/kode 3/)
    await go('jalankan perintah (Get-ChildItem native).Count',o=>o.includes(String(fs.readdirSync(at('native')).length)))
    await go('cek port lokal',o=>new RegExp('\\b'+port+'\\b').test(o))
    // the web
    await go('cari di web harga emas hari ini',o=>(o.match(/https?:\/\//g)||[]).length>=3&&/emas/i.test(o))
    await go('ambil halaman https://example.com',o=>o.includes('Example Domain'))
    await go('ambil halaman https://id.wikipedia.org/wiki/Bandung',o=>/Jawa Barat/.test(o)&&o.length>2000)
    await go('cek situs https://www.wikipedia.org',o=>/kode (?:200|30\d|403|429)/.test(o))
    await go('cek situs https://tidak-ada-situs-ini-8821.com',()=>false,'site.check',/Situs tidak ditemukan/)
    // to-do, research
    await go('tambah todo beli kertas',()=>todos.length===1)
    await go('todo 1 selesai',o=>o.includes('[selesai]'))
    await go('daftar todo',o=>o.includes('beli kertas'))
    await go('mulai riset: apakah WFH menaikkan produktivitas',o=>JSON.parse(o).run_id==='R1')
    await go('catat sumber T1 https://example.com Contoh resmi',o=>JSON.parse(o).source_id==='S1')
    await go('catat klaim RQ1 dari S1 di paragraf 1: domain ini untuk contoh',o=>JSON.parse(o).claim_id==='C1')
    await go('audit riset',o=>!!JSON.parse(o).verdict)
    await go('cek kontras #777777 di #FFFFFF',o=>JSON.parse(o).pairs[0].ratio===4.478)
    await go('bandingkan rasio 50/400 dengan 30/300 pembeli',o=>JSON.parse(o).difference_b_minus_a_pct_points===-2.5)
    await go('cek gaya tulisan: Di era digital, aplikasi kami sangat cepat.',o=>JSON.parse(o).hit_count>=1)
    await go('cari panduan stopping rules research',o=>JSON.parse(o).matches.length>0)
    await go('simpan progres kasir: halaman kasir dengan struk; lanjut: kerjakan struk',o=>!!JSON.parse(o).saved)
    await go('audit plugin native',o=>typeof JSON.parse(o).ship==='boolean')
    await go(['note.save',{text:'warna utama hijau daun'}],()=>notes[0]?.text==='warna utama hijau daun')
    await go(['note.find',{query:'warna'}],o=>o.includes('hijau daun'))
    await go('bandingkan dugaan harga naik | pelacakan rusak: iklan tetap = I C; tag hilang = I C',o=>JSON.parse(o).least_inconsistent.join()==='pelacakan rusak')
    for(const n of ['a','b'])fs.writeFileSync(at('hasil-'+n+'.json'),JSON.stringify({producer:n,findings:[{rq:'RQ1',claim:'Naik 3%',confidence:'High',source_ids:['S1']}],sources:[{id:'S1',url:'https://example.com/asal'}]}))
    await go('gabungkan riset hasil-a.json dan hasil-b.json',o=>JSON.parse(o).claim_groups[0].signal.startsWith('same origin'))
    await go('ikat fakta jam ke electron/clock.cjs: zona waktu diatur di sini',o=>!/ERROR/.test(o))
    await go('cek fakta jam',o=>JSON.parse(o).status==='anchor-unchanged')
    fs.appendFileSync(at('electron/clock.cjs'),'\n// berubah\n')
    await go('cek fakta jam',o=>JSON.parse(o).status!=='anchor-unchanged')
    // everyday work, checked with numbers worked out separately
    fs.writeFileSync(at('kelas.csv'),'Nama,Matematika,IPA\nAni,88,70\nBudi,64,92\nCici,75,81\nDedi,50,60\nEka,93,77\n')
    await go('rekap nilai kelas.csv kkm 75',o=>/\b74\b/.test(o)&&/Dedi/.test(o))
    await go('ringkas data kelas.csv',o=>/370/.test(o)&&/380/.test(o))
    fs.writeFileSync(at('jawaban.csv'),'Nama,1,2,3\nAni,A,B,C\nBudi,A,B,D\nCici,A,C,C\nDedi,B,B,A\n')
    await go('analisis soal jawaban.csv kunci ABC',o=>/0,75/.test(o)&&/0,5/.test(o))
    await go('bagi 3 kelompok: Ani, Budi, Cici, Dedi, Eka, Fani, Gilang',o=>(o.match(/Kelompok \d/g)||[]).length===3&&['Ani','Budi','Cici','Dedi','Eka','Fani','Gilang'].every(n=>o.split(n).length===2))
    await go('hitung subnet 10.20.30.40/20',o=>o.includes('10.20.16.0')&&o.includes('10.20.31.255'))
    await go('cek cron 0 6 1 * *',o=>(o.match(/0?6[.:]00/g)||[]).length===5)
    await go('uji regex /[A-Z]{2}\\d+/ di teks: pesanan AB12 dan CD345',o=>/^2 cocok/.test(o)&&o.includes('CD345'))
    await go('encode base64 selamat pagi',o=>o===Buffer.from('selamat pagi').toString('base64'))
    await go('sha256 cik hermes',o=>o.includes(crypto.createHash('sha256').update('cik hermes').digest('hex')))
    fs.writeFileSync(at('app.log'),'08:00 INFO mulai\n08:01 ERROR koneksi 11 putus\n08:02 WARN lambat 300ms\n08:03 ERROR koneksi 12 putus\n08:04 ERROR koneksi 13 putus\n')
    await go('cek log app.log',o=>/Error 3x|3x/.test(o))
    await go('hitung cicilan 60 juta bunga 9% 36 bulan',o=>{const r=.09/12,v=Math.round(6e7*r/(1-(1+r)**-36));return o.replace(/\./g,'').includes(String(v))})
    await go('hitung harga jual modal 15.000 margin 40%',o=>o.includes('25.000'))
    await go('terbilang 2.045.017',o=>/dua juta empat puluh lima ribu tujuh belas/i.test(o))
    await go('hitung hari kerja 2026-02-02 sampai 2026-02-27',o=>/\b20\b/.test(o))
    await go('konversi 3,5 mil ke km',o=>/5,63/.test(o))
    await go('konversi 2 hektar ke meter persegi',o=>/20\.000/.test(o))
    await go('hitung sampel populasi 2500 galat 5%',o=>/\b334\b/.test(o)&&/\b34[45]\b/.test(o))
    await go('statistik tulisan: Hari ini hujan. Kami tetap berangkat ke pasar.',o=>/^8 kata/.test(o))
    // must be refused
    await go('baca file ../../rahasia.txt',()=>false,'file.read',/di dalam folder proyek/)
    await go('tulis file C:/Windows/uji.txt: x',()=>false,'file.write',/folder proyek/)
    await go('hapus file',()=>false,null,/tidak dikenali/)
    await go('ambil halaman https://127.0.0.1/',()=>false,'web.fetch',/jaringan lokal/)
    await go('jalankan perintah shutdown /s',()=>false,'shell.run',/./)
  }finally{server.close();fs.rmSync(base,{recursive:true,force:true,maxRetries:8,retryDelay:250})}
  const left=toolkit.catalog.map(t=>t.id).filter(id=>!rows.some(r=>r.id===id))
  console.log('\n'+rows.filter(r=>r.ok).length+' dari '+rows.length+' lulus, '+cards.length+' kartu izin muncul. Belum diuji: '+(left.join(', ')||'tidak ada'))
}
main()
