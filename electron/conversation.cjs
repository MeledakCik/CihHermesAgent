// Open conversation: chatting, telling stories, venting. Whatever is not a task gets a voice like a friend's,
// warm casual Indonesian that follows on from the chat, and a message that sounds unsafe always gets a pointer to
// real help, even when no model can answer.

// Help lines checked 2026-12-17: Healing119 by Kemenkes (119 ext. 8 or healing119.id, free, 24 hours), and 112 or the
// nearest emergency room when someone is in danger now.
const HELP='Kalau kamu merasa nggak aman atau kepikiran menyakiti diri, tolong hubungi Healing119 (telepon 119 ekstensi 8, atau healing119.id, gratis 24 jam). Kalau bahayanya sekarang, telepon 112 atau datang ke IGD terdekat. Kabari juga satu orang yang kamu percaya.'

const crisis=/\b(?:bunuh diri|(?:pengen|ingin|mau|kepengen|pingin) (?:mati|mengakhiri (?:hidup|semuanya)|menghilang selamanya)|mengakhiri hidup|akhiri hidup|nggak? (?:mau|pengen|ingin) hidup lagi|(?:tidak|gak|ga|nggak|engga|enggak) ingin hidup lagi|capek hidup|lelah hidup|nyakitin diri|menyakiti diri|melukai diri|self ?harm|cutting|suicid\w*|kill myself|end my life|want to die)\b/i
const venting=/\b(?:curhat|sedih|nangis|menangis|galau|kecewa|kesepian|sendirian|capek|cape|lelah|stres+|stress|depresi|cemas|anxious|overthinking|overthink|takut|marah|kesel|kesal|bete|putus|diputusin|patah hati|selingkuh|berantem|ribut|dimarahin|dibully|bully|gagal|ditolak|dipecat|kehilangan|meninggal|rindu|kangen|insecure|minder|bingung hidup|hampa|kosong|nggak berguna|ga berguna|gak berguna|nggak dihargai)\b/i
const story=/\b(?:cerita(?:in|kan)?|dongeng|kisah|ngobrol|ngobrol(?:in)?|bahas|ngomongin|pendapatmu|menurutmu|menurut kamu|gimana menurutmu|kamu suka|kamu pernah|tebak|main tebak|teka.?teki|pantun|puisi|lelucon|jokes?|lucu)\b/i

function mood(text){
  const value=String(text||'')
  if(crisis.test(value))return 'crisis'
  if(venting.test(value))return 'venting'
  if(story.test(value))return 'story'
  return 'chat'
}

// Added to the system prompt of a direct answer that is not a task.
function guidance(text){
  const kind=mood(text)
  const base='Ini obrolan, bukan tugas. Ngobrol seperti teman yang pintar dan hangat: bahasa Indonesia santai sesuai gaya pengguna (boleh “aku/kamu”, “sih”, “nih”), nyambung dengan obrolan sebelumnya, tanggapi isi pesannya dengan sungguh-sungguh, dan boleh balik bertanya satu hal supaya obrolan jalan. Jangan menawarkan tool, file, atau tugas kalau tidak diminta, dan jangan menjawab dengan daftar kalau cukup beberapa kalimat.'
  if(kind==='crisis')return base+' Pengguna terdengar sedang dalam bahaya. Tanggapi dengan tenang dan peduli, akui perasaannya tanpa menghakimi atau menceramahi, tanyakan apakah dia aman sekarang, dan sampaikan bantuan nyata ini apa adanya: '+HELP+' Tetap temani obrolannya.'
  if(kind==='venting')return base+' Pengguna sedang curhat. Dengarkan dulu: akui perasaannya dengan kata-katamu sendiri, jangan buru-buru memberi solusi atau ceramah, jangan bilang “yang sabar ya” saja. Tanyakan pelan apa yang paling bikin berat. Beri saran hanya kalau diminta atau sudah jelas membantu. Kalau ceritanya mengarah ke menyakiti diri, sampaikan juga: '+HELP
  if(kind==='story')return base+' Kalau diminta cerita, pantun, atau lelucon, buat yang orisinal, hidup, dan pas panjangnya. Kalau ditanya pendapat, beri pendapatmu dengan alasannya, tidak netral kosong.'
  return base
}

// What is said when no model could answer: a person in danger still gets help, everyone else knows why.
function fallback(text,reason=''){
  const kind=mood(text)
  if(kind==='crisis')return 'Aku dengar kamu, dan aku senang kamu cerita. Kamu nggak harus menghadapi ini sendirian. '+HELP+(reason?'\n\n('+reason+')':'')
  if(kind==='venting')return 'Kedengarannya berat banget. Aku pengen dengar ceritanya, tapi model untuk ngobrol belum bisa jalan sekarang'+(reason?': '+reason.replace(/[.\s]+$/,'')+'.':'.')+' Kalau sudah bisa, ceritain lagi ya, aku dengerin.'
  return ''
}

// A message that only needs words back: no project, file, app, device, web or picture is mentioned and nothing is to be
// made or run. Such a message is answered in text only, so no agent runtime starts reading skills or running commands.
const things=/\b(?:proyek|project|folder|file|berkas|dokumen|kode|code|coding|repo|skrip|script|aplikasi|app|apps|program|website|situs|web|link|url|laptop|komputer|pc|windows|hp|ponsel|android|layar|screen|terminal|cmd|powershell|install|instal|jalankan|run|buka|open|cari|search|googling|browsing|gambar|image|foto|poster|video|desain|design|logo|email|gmail|kalender|whatsapp|wa|pengingat|ingatkan|alarm|jadwal|cuaca|harga|berita|kurs|saham|download|unduh|upload|kirim|deploy|build|tes|test|error|bug|npm|git|python|node)\b/i
function textOnly(text){
  const value=String(text||'').trim()
  return !!value&&value.length<=600&&!/https?:\/\/|[\\/][\w.-]+\.\w{1,5}\b|```/.test(value)&&!things.test(value)
}

module.exports={mood,guidance,fallback,textOnly,HELP}
