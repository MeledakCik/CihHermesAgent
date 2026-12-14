// Parse separators before resolving any local step. Never execute a partial match.
const quoteError='Tanda kutip belum berpasangan. Tutup teks dengan tanda kutip yang sesuai, lalu kirim kembali.'
function split(text){
  const out=[]
  let start=0,quote=''
  const marker=/(?:,?\s+(?:lalu|kemudian|terus|setelah itu|dan lanjutkan dengan)\s+|;\s+|→\s*)/iy
  for(let i=0;i<text.length;i++){
    const ch=text[i]
    if(quote){if(ch===quote)quote='';continue}
    if(ch==='”')return null
    if(ch==='"'||ch==='“'){quote=ch==='“'?'”':'"';continue}
    if(!/[\s,;→]/.test(ch))continue
    marker.lastIndex=i
    if(marker.test(text)){
      out.push(text.slice(start,i).trim())
      start=marker.lastIndex;i=start-1
    }else if(/\s/.test(ch))while(i+1<text.length&&/\s/.test(text[i+1]))i++
  }
  if(quote)return null
  out.push(text.slice(start).trim())
  return out
}
module.exports={split,quoteError}
