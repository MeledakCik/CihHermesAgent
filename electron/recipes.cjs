const { createHash } = require('node:crypto')
const { auditText, requiresApproval } = require('./security.cjs')
const hash = text => createHash('sha256').update(text).digest('hex')
const normalize = text => text.trim().replace(/\s+/g,' ').toLocaleLowerCase('id').replace(/[?!.,]+$/,'')
const {validSteps,ids}=require('./workspace-tools.cjs')
const actions = ['research','timeline','read','catalog','skill','workflow']
const sensitive = /\b(?:password|sandi|pwd|pw|passcode|login|log in|token|secret|credential|cookie|pin|otp|kode verifikasi|bearer|nama lengkap|alamat|nomor|nik|nim|api ?key|rahasia|pribadi|auth|session|sk-|ghp-|eyJ|localhost|https?|www|sudo|powershell|cmd|curl|exec|eval)\b|\d{6,}|[\w-]{32,}|[a-z]\.[a-z]{2}/i

function phrase(text, max=80) {
  return typeof text==='string' && text.trim().length>=3 && text.length<=max &&
    /^[\p{L}\p{M}\d ,()+'-]+$/u.test(text) && !sensitive.test(text) &&
    !auditText(text).suspicious && !requiresApproval(text)
}
function recipe(input) {
  if (!input || !actions.includes(input.action) || !phrase(input.trigger) ||
      Object.keys(input).some(k=>!['trigger','action','topic','skill','steps'].includes(k))) return null
  const result = {trigger:normalize(input.trigger),action:input.action}
  if(input.action==='workflow'){
    if(!validSteps(input.steps))return null
    result.steps=[...input.steps]
  }else if(input.steps!==undefined)return null
  if (result.action==='research') {
    if (!phrase(input.topic,100)) return null
    result.topic=input.topic.trim().replace(/\s+/g,' ')
  } else if (input.topic!==undefined) return null
  if (result.action==='skill') {
    if(typeof input.skill!=='string' || !/^[a-z][a-z0-9-]{1,48}$/.test(input.skill) || sensitive.test(input.skill)) return null
    result.skill=input.skill
  } else if(input.skill!==undefined) return null
  return result
}
const sourceName=value=>typeof value==='string' && /^(?:Codex|Copilot|Hermes|MCP|Riset|Browser|Tool|Pengguna)(?: [a-z0-9._ -]{1,48})?$/i.test(value)&&!sensitive.test(value) ? value : 'Model'
const guidance = 'Utamakan tool aktif. Jika tugas ini berpola dan akan berguna lagi, buat satu tool pada baris terakhir. Tool diuji lalu disimpan otomatis. Tanpa info pribadi, URL, kode, perintah atau rahasia.'
const workflowGuide='CIK_TOOL {"trigger":"orientasi kode","action":"workflow","steps":["project.files","cli.versions"]} (1–5 ID: '+ids.join(',')+'). Action lain tanpa steps: timeline, read, catalog, skill (+skill ID), research (+topic publik). Untuk menghitung atau mendaftar nama file: CIK_TOOL {"name":"total js","program":{"source":"files|folders|scripts|tests","filter":"all|suffix|prefix|contains","value":".js","mode":"list|count|extensions","order":"asc|desc"}}.'
function extract(text) {
  const m=/(?:^|\n)CIK_TOOL[ \t]+([^\r\n]+)\s*$/.exec(text)
  if(!m)return {text}
  let tool=null,program
  try {
    const raw=m[1].length<600?JSON.parse(m[1]):null
    if(raw?.program&&typeof raw.name==='string'&&Object.keys(raw).length===2)program=raw
    else tool=recipe(raw)
  } catch { /* refuse malformed proposals */ }
  return {text:text.slice(0,m.index).trim() || (tool||program?'Tool sedang diuji sebelum disimpan.':'Usulan tidak memenuhi format tool.'),tool,...(program?{program}:{})}
}
function researchTopic(text) {
  const m=/^\s*(?:(?:tolong|coba|bantu|dong)\s+)*(?:cari(?:kan)?\s+(?:penjelasan|informasi|info|referensi)|riset(?:kan)?|research|telusuri|apa itu)\s+(?:(?:tentang|mengenai)\s+)?(.+?)\s*(?:dong|ya)?[.!?]*$/i.exec(text)
  return m && phrase(m[1],100) && !/\b(?:terbaru|terkini|hari ini|harga|cuaca|berita|sekarang|saya|aku|akun|file|proyek|proyekku)\b/i.test(m[1]) ? m[1].trim() : null
}
function smallTalk(text,history=[],project='',name='') {
  const t=normalize(text).replace(/\s+(?:dong|ya|deh|nih)$/,'')
  const recent=history.slice(-6).some(x=>x.role==='assistant' && x.text)
  if(/^(?:(?:hai+|halo+|hei|hey|hi+|hello|pagi|siang|sore|malam|selamat (?:pagi|siang|sore|malam)|assalamualaikum)[, ]*)+(?:cik ?h[ae]rmes|kak|bro|gan)?$/.test(t))
    return (t.startsWith('assalam')?'Waalaikumsalam':'Halo')+(name?', '+name.replace(/[*_`[\]<>]/g,''):'')+'! '+(recent?'Mau lanjut dari obrolan tadi atau mulai hal baru?':'Mau dibantu apa di proyek **'+project.replace(/[^\p{L}\d -]/gu,'')+'**?')
  if(/^(?:ok(?:e)?[, ]+)?(?:makasih|terima kasih|thanks|thx|thank you)(?: banyak)?(?: kak| bro)?$/.test(t))return 'Sama-sama! Kalau ada yang mau dilanjutkan, langsung bilang saja.'
  if(/^(?:kamu |lu |bisa bantu )?(?:bisa apa(?: aja)?|siapa kamu|siapa namamu|apa saja yang bisa kamu lakukan|bantuan|help)$/.test(t)) return 'Saya Cik Hermes. Coba **ringkas tab aktif di Chrome**, **cek tugas di tab aktif Chrome**, atau **daftar tools MCP**. Untuk situs tertentu, sebutkan nama domainnya.'
  if(/^(?:apa kabar(?:mu)?|gimana kabar(?:mu)?)$/.test(t))return 'Saya siap membantu. Kamu sendiri bagaimana hari ini?'
  // Calling out or reacting, with nothing to do yet: answered here at once instead of starting a model or an agent.
  if(/^(?:(?:bro+|bang|bos|boss|gan|cuy|coy|sis|kak|min|cik|woi+|woe+|woy+|wey+|oi+|oy+|uy+|p+|ping|yo+|hoi|hoy|hey|hei|permisi|spada)[!?., ]*){1,3}$/.test(t))return recent?'Ya, aku di sini. Mau lanjut yang tadi?':'Ya, aku di sini. Ada yang bisa kubantu?'
  if(/^(?:(?:wkwk\w*|ha(?:ha)+h*|he(?:he)+|hihi\w*|lol|lmao|ngakak)[!?., ]*){1,3}$/.test(t))return 'Haha. Ada yang lucu? Kalau ada yang mau dikerjakan, bilang aja.'
  if(/^(?:(?:mantul|gokil|keren|asik|asyik|wow+|wih+|mantap(?: banget)?|top|joss?|nice|sip mantap)[!?., ]*){1,3}$/.test(t))return 'Mantap! Ada lagi yang mau dikerjakan?'
  if(/^(?:(?:dey+m+|damn|anjay+|anjir|anjrit|njir|bjir|buset|busyet|wah+|weh+|gila|sial|duh|aduh|yah|yaelah|astaga|waduh)[!?., ]*){1,3}$/.test(t))return 'Waduh, kenapa tuh? Ceritain aja, nanti aku bantu.'
  if(/^(?:h+m+|e+h*|e+m+|umm+|hah\??)[!?., ]*$/.test(t))return 'Ada yang lagi dipikirin? Cerita aja, atau sebut tugasnya.'
  if(/^(?:oke|ok|sip|mantap|siap)$/.test(t))return recent?'Siap. Kalau mau lanjut, sebutkan langkah berikutnya.':'Siap, mau mulai dari mana?'
  return null
}
module.exports={phrase,hash,normalize,recipe,sourceName,guidance:guidance+' '+workflowGuide,extract,researchTopic,smallTalk}
