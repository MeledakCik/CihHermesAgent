// Web search through the public result feeds of Bing and Google News. No browser, cookies or sign-in is used.
const {normalize}=require('./recipes.cjs')
const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}
const decode=text=>String(text||'').replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/,'$1')
  .replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,6}));/gi,(all,d,x,name)=>{const code=d?Number(d):x?parseInt(x,16):0;return code?code<=0x10ffff?String.fromCodePoint(code):'':named[name?.toLowerCase()]??all})
const plain=text=>decode(decode(text)).replace(/<[^>]*>/g,' ').replace(/\*\*/g,'').replace(/\s+/g,' ').trim()
function items(xml){
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0,20).flatMap(([,row])=>{
    const field=name=>new RegExp('<'+name+'(?:\\s[^>]*)?>([\\s\\S]*?)</'+name+'>').exec(row)?.[1]
    let url
    try{url=new URL(decode(field('link')).trim())}catch{return []}
    const title=plain(field('title')).slice(0,200)
    return url.protocol==='https:'&&title?[{title,url:url.href,snippet:plain(field('description')).slice(0,500),date:plain(field('pubDate')).slice(0,40)}]:[]
  })
}
const common=new Set('yang dan di ke dari apa apakah itu ini berapa siapa kapan bagaimana gimana untuk dengan atau terbaru terkini sekarang hari saat latest current newest the is of and what how versi version rilis release tentang'.split(' '))
const words=query=>[...new Set(normalize(query).split(/[^\p{L}\p{N}.]+/u).filter(word=>word.length>1&&!common.has(word)))]
// A dictionary page about the word "versi" does not answer a question about Node.js.
const adult=/\b(?:porn\w*|bokep|bugil|xxx|hentai|deepfake porn|nsfw|telanjang)\b/i
function relevant(row,query){
  if(adult.test(row.title+' '+row.snippet+' '+row.url))return false
  const wanted=words(query),text=(row.title+' '+row.snippet).toLowerCase()
  return !wanted.length||wanted.filter(word=>text.includes(word)).length>=Math.ceil(wanted.length/2)
}
// "versi terbaru X" finds better sources when asked the way they are written.
const phrased=query=>{
  const m=/^(?:apa |berapa )?versi (?:paling )?(?:terbaru|terkini)(?: dari)? (.+)$/i.exec(query.trim())
  return m?m[1]+' latest version':query.replace(/^(?:apa|berapa|siapa|kapan|bagaimana|gimana)(?:kah)? /i,'')
}
async function feed(url,signal,request){
  const response=await request(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(7000)]),credentials:'omit',headers:{accept:'application/rss+xml,text/xml'}})
  if(!response.ok)throw Error('Pencari menjawab dengan kode '+response.status+'.')
  return items((await response.text()).slice(0,1_500_000))
}
// Returns pages that can be opened and news headlines. One source may fail, both failing is an error.
async function search(query,signal,request=fetch){
  const text=phrased(query),q=encodeURIComponent(text)
  const market=/ latest version$/.test(text)?'&setlang=en&cc=US':'&setlang=id&cc=ID'
  const [web,news]=await Promise.allSettled([
    feed('https://www.bing.com/search?format=rss&adlt=strict'+market+'&q='+q,signal,request),
    feed('https://news.google.com/rss/search?hl=id&gl=ID&ceid=ID:id&q='+q,signal,request)])
  signal.throwIfAborted()
  if(web.status==='rejected'&&news.status==='rejected')throw Error('Pencarian web belum bisa dihubungi. Periksa koneksi internet.')
  const good=result=>(result.value||[]).filter(row=>relevant(row,query))
  // A headline's own description only repeats the title.
  return {pages:good(web).slice(0,6),news:good(news).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)).slice(0,5).map(row=>({...row,snippet:''}))}
}
module.exports={search,items,relevant,phrased,words}
