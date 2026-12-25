// Turns a technical error into one Indonesian sentence and a next step. Text that is already Indonesian stays as it is.
const indonesian=/\b(?:tidak|belum|sudah|coba|gagal|pilih|periksa|buka|yang|untuk|dengan|tunggu|hentikan|dihentikan|ditolak|tugas|jendela|gunakan|sebutkan|lagi|kosong|selesai|ditutup|terputus|ini|itu)\b/i
const english=/\b(?:the|is|not|failed|error|cannot|could|unable|invalid|unexpected|undefined|was|denied|aborted|refused|exception|command|spawn)\b/i
const general='Ada masalah teknis, jadi langkah ini berhenti. Coba lagi. Kalau masih terjadi, tutup lalu buka lagi Cik Hermes.'
const quota='Jatah model sedang habis. Pilih model lain, atau coba lagi nanti.'
const network='Koneksi ke model terputus. Periksa internet, lalu coba lagi.'
const bare=error=>String(error?.message??error??'').replace(/^Error invoking remote method '[^']+': /,'').replace(/^(?:[A-Z]\w*)?Error: /,'').trim()

// What a model's server or the connection to it said. The lanes write these as "HTTP 429 …", "error …" or "network error …".
function modelError(said){
  const status=Number(/^(?:HTTP|error) (\d{3})\b/.exec(said)?.[1])||0
  if(status===429||/\b(?:quota|rate.?limit|too many requests|insufficient_quota|resource_exhausted|usage limit)\b/i.test(said))return quota
  if(status===401||status===403||/\b(?:invalid.api.key|unauthori[sz]ed|api key not valid)\b/i.test(said))return 'Kunci atau akun model ditolak. Periksa di Pengaturan → Akun & model.'
  if(status===413||/context.length|context.window|too large|too many tokens|prompt is too long/i.test(said))return 'Permintaannya terlalu besar untuk model ini. Mulai chat baru, atau pilih model lain.'
  if(status===404||/model.*(?:not found|does not exist|decommissioned|not available)/i.test(said))return 'Model ini tidak tersedia untuk akunmu. Pilih model lain.'
  if(status>=500||/overloaded|server error|bad gateway|service unavailable/i.test(said))return 'Server model sedang bermasalah. Coba lagi sebentar lagi, atau pilih model lain.'
  if(status)return 'Model ini menolak permintaannya. Coba lagi, atau pilih model lain.'
  if(/^(?:network error|timed out$|stream disconnected|fetch failed|error\b.*\bconnect)|ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(said))return network
  return ''
}
function plainError(error){
  const said=bare(error),code=String(error?.code||/\b(E[A-Z]{3,})\b/.exec(said)?.[1]||'')
  if(!said)return general
  const raw=/^(?:HTTP \d{3}|error \d{3}|network error|timed out$|stream disconnected|spawn |Command failed|E[A-Z]{3,}\b)/.test(said)
  if(!raw&&indonesian.test(said))return said
  const model=modelError(said)
  if(model)return model
  if(code==='ENOSPC')return 'Ruang disk penuh. Kosongkan sedikit ruang, lalu coba lagi.'
  if(['EACCES','EPERM'].includes(code)||/access is denied|permission denied/i.test(said))return 'Windows tidak memberi izin. Tutup aplikasi yang memakai file itu, atau pilih folder lain, lalu coba lagi.'
  if(code==='EBUSY'||/being used by another process/i.test(said))return 'File sedang dipakai aplikasi lain. Tutup aplikasinya, lalu coba lagi.'
  if(code==='ENOENT'&&/spawn/.test(said)||/is not recognized as/i.test(said))return 'Program yang diperlukan tidak ditemukan di laptop ini. Periksa pemasangannya, lalu coba lagi.'
  if(code==='ENOENT')return 'File atau foldernya tidak ditemukan. Mungkin sudah dipindah atau dihapus. Periksa lokasinya, lalu coba lagi.'
  if(/aborted|AbortError/i.test(said))return 'Tugas dihentikan.'
  // One word such as beta_waitlist is a code the screens know. Unknown text that isn't clearly English is left alone.
  return /\s/.test(said)&&(raw||english.test(said))?general:said
}
// The end of a task whose models all failed.
function unfinished(lead,error){
  const text=plainError(error)
  return text===quota?'Jatah model sedang habis, jadi tugasnya berhenti di tengah. Pilih model lain, atau coba lagi nanti.':text===network?network:lead+' '+text.slice(0,300)
}
module.exports={plainError,unfinished,general}
