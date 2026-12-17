// Find controls on one inspected screen. This never clicks or navigates.
const filterSchema={type:'string',maxLength:80,description:'Cari tombol atau kolom di layar ini dengan kata pada label. Tidak mengetik atau memilih apa pun.'}
const words=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\p{L}\d]+/gu)||[]
function searchControls(items,query,line){
  const wanted=[...new Set(words(String(query).slice(0,80)))]
  if(!wanted.length)return 'Isi cari dengan nama tombol atau kolom.'
  const result=[]
  for(const item of items){
    if(item.secret)continue
    const label=words(item.label)
    const tokens=[...label,...words(item.kind)]
    if(!wanted.every(word=>tokens.some(token=>word===token||word.length>=3&&token.startsWith(word))))continue
    const rank=label.join(' ')===wanted.join(' ')?0:wanted.every(w=>tokens.includes(w))?1:2
    result.push({rank,item})
  }
  if(!result.length)return 'Belum ada elemen yang cocok pada layar ini. Coba kata lain atau gulir.'
  const rows=result.sort((a,b)=>a.rank-b.rank).slice(0,24).map(({item})=>line({...item,value:''}))
  const hint=result.length>24?'Persempit kata pencarian.':result.length>1?'Cocokkan nomor dengan target. Jangan menebak.':''
  return [result.length+' elemen cocok.',...rows,hint].filter(Boolean).join('\n')
}
module.exports={filterSchema,searchControls}
