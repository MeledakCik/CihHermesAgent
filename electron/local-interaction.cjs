// Does a request need a window or a browser to be worked with the mouse and keyboard? That needs the Hermes runtime.
// “Jalankan php artisan migrate” is a command and “cara isi form di website” is a question: neither needs a window.
const {explains}=require('./phrasing.cjs')
const command=/^\s*(?:(?:tolong|coba|please)\s+)*(?:jalankan|jalanin|run)\s+(?:perintah|skrip|script|tes|test|build|lint|typecheck|migrasi|seeder|php|npm|npx|pnpm|yarn|node|python3?|py|pip|composer|artisan|git|docker|dotnet|gradle\w*|flutter|go|cargo|\.[\\/])/i
// A code or text file is read by a tool. “Buka laporan.docx” still opens the program for it.
const source=/^\s*(?:(?:tolong|coba|bisa)\s+)*(?:buka|bukain|open)\s+(?:aja\s+|dulu\s+)*(?:file\s+)?[\w./\\-]+\.(?:[cm]?[jt]sx?|py|java|kt|go|rs|rb|php|cs|cpp|c|h|sql|css|scss|json|ya?ml|md|env|toml|vue|sh|ps1)(?:\s+(?:dong|ya|bro|aja|nih|deh|kak))*[.!?]*\s*$/i
const skill=/^\s*(?:(?:tolong|coba)\s+)*(?:buka|bukain)\s+skill\b/i
function promptNeedsLocalInteraction(prompt) {
  const text = typeof prompt === 'string' ? prompt : ''
  if (command.test(text) || explains(text) || skill.test(text) || source.test(text)) return false
  // “Jalankan dan tes”, “jalankan proyek ini”: running the project is a terminal job, as long as no window is named.
  if (/\b(?:jalankan|jalanin|run|tes|test|uji)\b/i.test(text) && /\b(?:proyek|project|projek|tes|test|uji|skrip|script|server|build|kode|program(?:nya)? ini|hasil(?:nya)?)\b/i.test(text) &&
    !/\b(?:browser|chrome|edge|firefox|whatsapp|wa|telegram|discord|excel|word|form(?:ulir)?|klik|ketik|login|masuk|halaman|situs|website)\b/i.test(text)) return false
  const action = /\b(?:open|buka|kunjungi|akses|login|log\s*in|masuk|klik|isi|ketik|kirim|balas|submit|jalankan|gunakan|kendalikan|remote)\b/i.test(text)
  const surface = /\b(?:browser|chrome|edge|firefox|lms|whatsapp|wa|website|web|situs|halaman|form(?:ulir)?|desktop|laptop|komputer|aplikasi)\b/i.test(text)
  const launch = /^(?:(?:tolong|coba|please)\s+)*(?:buka|open|jalankan)\s+\S/i.test(text)
  return action && (surface || launch || /https?:\/\//i.test(text))
}
module.exports={promptNeedsLocalInteraction}
