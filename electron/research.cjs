const {researchTopic,normalize}=require('./recipes.cjs')
const clean=text=>String(text).replace(/\s+/g,' ').trim().replace(/([\\\x60*_{}[\]()<>!|#])/g,'\\$1')
async function research(topic,session,signal,activity,request=fetch) {
  if(!topic || researchTopic('riset '+topic)!==topic) return null
  const cached=await session.cached(topic)
  if(cached && Date.now()-cached.at<6*3600000){
    activity('Menggunakan referensi proyek yang masih baru')
    return cached.text+'\n\n_Dari cache proyek · '+new Date(cached.at).toLocaleString('id-ID')+'._'
  }
  const controller=AbortSignal.any([signal,AbortSignal.timeout(12000)])
  async function article(lang,query,exact=false) {
    const base='https://'+lang+'.wikipedia.org'
    const params=new URLSearchParams({action:'query',format:'json',formatversion:'2',prop:'extracts|langlinks|pageprops',lllang:'en',exintro:'1',explaintext:'1',exlimit:'2',
      ...(exact?{titles:query,redirects:'1'}:{generator:'search',gsrsearch:query,gsrlimit:'2',gsrnamespace:'0'})})
    const response=await request(base+'/w/api.php?'+params,{signal:controller,redirect:'error',headers:{'User-Agent':'CikHarmesAgent/0.1.13 (https://cikharmes-be.vercel.app)'}})
    if(!response.ok) return
    const data=await response.json()
    const page=data.query?.pages?.sort((a,b)=>a.index-b.index).find(p=>p.ns===0 && p.extract?.length>45 && p.pageprops?.disambiguation===undefined &&
      (exact || normalize(query).split(' ').some(word=>word.length>1 && normalize(p.title+' '+p.extract.slice(0,220)).includes(word))))
    if(!page || !Number.isInteger(page.pageid))return
    const snippet=page.extract.trim().split(/\n/)[0].slice(0,1000)
    return {link:'['+clean(page.title)+' · '+lang.toUpperCase()+']('+base+'/?curid='+page.pageid+')',
      title:clean(page.title),text:clean(snippet)+(snippet.length===1000?'…':''),english:page.langlinks?.[0]?.title}
  }
  activity('Mencari penjelasan di Wikipedia Indonesia')
  const id=await article('id',topic).catch(()=>null)
  signal.throwIfAborted()
  activity('Memeriksa referensi bahasa Inggris')
  const en=await article('en',id?.english||topic,Boolean(id?.english)).catch(()=>null)
  signal.throwIfAborted()
  const first=id||en
  if(!first) return cached?cached.text+'\n\n_Sumber tidak terjangkau. Salinan '+new Date(cached.at).toLocaleString('id-ID')+'._':null
  const text='**'+first.title+'**\n\n'+first.text+'\n\nPetikan Wikipedia · '+[id?.link,en?.link].filter(Boolean).join('  ·  ')+' · [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/)'
  await session.remember(topic,text)
  return text
}
module.exports={research}
