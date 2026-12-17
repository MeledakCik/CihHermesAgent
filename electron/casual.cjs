// Spells out chat shorthand (“brp”, “gmn”, “skrg”) so the routers see ordinary words.
// Only short one-line requests are touched, and never text after a colon or inside quotes,
// URLs, paths, file names or code, because that part may be the content the person wants sent or written.
const words={
  brp:'berapa',brapa:'berapa',bbrp:'beberapa',gmn:'gimana',gmna:'gimana',gimna:'gimana',bgmn:'bagaimana',
  skrg:'sekarang',skrng:'sekarang',skg:'sekarang',tgl:'tanggal',mnt:'menit',mnit:'menit',dtk:'detik',
  yg:'yang',jgn:'jangan',tdk:'tidak',gak:'gak',ga:'ga',sdh:'sudah',udh:'udah',dah:'udah',blm:'belum',blom:'belum',
  krn:'karena',karna:'karena',dgn:'dengan',dg:'dengan',bs:'bisa',bsa:'bisa',hrs:'harus',lg:'lagi',dr:'dari',
  kpn:'kapan',knp:'kenapa',sy:'saya',bsk:'besok',bsok:'besok',tlg:'tolong',tolongin:'tolong',pls:'tolong',
  ato:'atau',atw:'atau',sm:'sama',tp:'tapi',jd:'jadi',jdi:'jadi',bkn:'bukan',kalo:'kalau',klo:'kalau',kl:'kalau',
  bgt:'banget',aj:'aja',sj:'saja',spt:'seperti',kyk:'kayak',org:'orang',smua:'semua',sma:'sama',
  liat:'lihat',ngecek:'cek',bukak:'buka',bukain:'bukain',mlm:'malam',malem:'malam',pgi:'pagi',sore:'sore',
  hp:'hp',hape:'hp',batre:'baterai',batrai:'baterai',baterei:'baterai',batere:'baterai',
}
const keep=/[./\\@#=_<>{}[\]`$]|\d[a-z]|^https?:/i
function casual(said){
  let text=said
  if(typeof text!=='string'||text.length>200||/[\r\n]/.test(text))return text
  // A greeting in front (“bro, …”, “kak …”) says nothing about the request.
  text=text.replace(/^\s*(?:(?:bro|kak|bang|cik(?: ?hermes)?)\b[,!\s]+|(?:min|bos|gan|sis|mas|mbak|hai|halo|hey|oi)\s*[,!]\s*)+(?=\S)/i,'')
  // The tail after a colon or an opening quote is content. Leave it exactly as typed.
  const cut=text.search(/[:"“'‘]/)
  const head=cut<0?text:text.slice(0,cut),tail=cut<0?'':text.slice(cut)
  const out=head.replace(/[^\s,!?]+/g,token=>{
    if(keep.test(token))return token
    // “berapaaa” and “donggg”: three or more of the same letter are one.
    if(/^\p{L}+$/u.test(token))token=token.replace(/(\p{L})\1{2,}/gu,'$1')
    const lower=token.toLowerCase()
    return Object.hasOwn(words,lower)?words[lower]:token
  })
  return out+tail
}
module.exports={casual}
