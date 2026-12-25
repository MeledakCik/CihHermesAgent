// Says why a task stopped and at which step. “Remote dihentikan.” alone reads like a fault when it was a press on a button.
const reasons={
  chat:'Kamu menghentikan tugas ini.',
  bar:'Tugas ini berhenti karena tombol “Ambil alih” atau “Hentikan” di layar ditekan.',
  hotkey:'Tugas ini berhenti karena Ctrl+Shift+F12 ditekan.',
  closed:'Panel kontrol di layar tertutup, jadi tugas ini ikut dihentikan.',
  window:'Aplikasi ditutup, jadi tugas ini ikut dihentikan.',
  security:'Tugas ini dihentikan karena ada isi yang terdeteksi berbahaya.',
}
function stopText(why,{step='',device=false}={}){
  const at=String(step||'').replace(/\s+/g,' ').trim().replace(/[.“”]+$/g,'')
  return (reasons[why]||'Tugas ini dihentikan.')+(at?' Langkah terakhirnya: '+at+'.':'')+(device&&why!=='security'?' Tekan “Jalankan lagi” kalau mau dilanjutkan.':'')
}
module.exports={stopText}
