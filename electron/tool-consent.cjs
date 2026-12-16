// Steps that only read or write on this laptop, but that the person must still agree to when a model, not the person, asks for them.
const {describe,parseSchedule}=require('./schedule-parse.cjs')
function modelConsent(id,args={},{local=false,provider='model yang dipakai'}={}){
  // Old chats may hold private things, so they only leave the laptop after a yes.
  if(id==='chat.cari'&&!local)return {kind:'model',title:'Kirim cuplikan chat lama ke '+provider+'?',info:'Cik Hermes mau mencari di semua chat yang tersimpan. Cuplikan yang cocok diproses oleh '+provider+'.',detail:'Dicari: '+String(args.kata||''),button:'Cari dan kirim'}
  // A schedule keeps working later with nobody watching.
  if(id==='jadwal.buat'){
    const found=parseSchedule(String(args.jadwal||''),{now:new Date()})
    return {kind:'terminal',title:'Buat tugas terjadwal ini?',info:'Cik Hermes menjalankannya sendiri '+(found?.schedule?describe(found.schedule,Date.now()):String(args.jadwal||''))+(args.kali?', '+args.kali+' kali':'')+'.',detail:String(args.perintah||''),button:'Jadwalkan'}
  }
  if(id==='jadwal.hapus')return {kind:'terminal',title:'Hapus tugas terjadwal nomor '+args.nomor+'?',info:'Riwayat hasilnya ikut terhapus.',button:'Hapus'}
  if(id==='jadwal.jalankan')return {kind:'terminal',title:'Jalankan tugas terjadwal nomor '+args.nomor+' sekarang?',info:'Berjalan di latar dan hasilnya muncul sebagai notifikasi.',button:'Jalankan'}
  return null
}
module.exports={modelConsent}
