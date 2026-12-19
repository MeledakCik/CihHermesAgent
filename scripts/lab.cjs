// Cik Hermes Training Lab: one offline scorecard for every release, compared with the run before.
//
//   npm run lab              all checks, writes evals/results/lab/<time>.json (ignored by Git)
//   npm run lab -- --quick   routing and robustness only
//
// It measures routing on every sentence set, how well the held-out sets survive everyday noise (shorthand,
// particles, lower case, doubled letters), the built-in tool practice and the eval fixtures. No model, network
// or real window is used. A gated number under 90% or more than 2 points below the last run fails the lab.
// Misses are written next to the scorecard for the person writing the next set. Do not tune rules on the held-out sets.
const fs=require('node:fs')
const path=require('node:path')
const {spawnSync}=require('node:child_process')
const {read,route,judge}=require('./exercise-understanding.cjs')

const quick=process.argv.includes('--quick')
// qwen52-54 were scored blind before safety fixes. Use a fresh set next time.
const sets=['practice','practice2','exam','release','fresh','fresh2','fresh3','fresh4','model','bahasa','qwen41','qwen42','qwen43','qwen44','qwen45','qwen46','qwen47','qwen48','qwen49','qwen50','qwen51','qwen52','qwen53','qwen54']
const gated=['exam','release','fresh2','fresh4','noise']

// Changes a person makes while typing fast. Each keeps the meaning, so the route must stay the same.
const short=[['berapa','brp'],['sekarang','skrg'],['yang','yg'],['tolong','tlg'],['gimana','gmn'],['tanggal','tgl'],['menit','mnt'],['jangan','jgn'],['sudah','udh'],['belum','blm'],['besok','bsk'],['kenapa','knp']]
const noises=[
  ['huruf kecil',s=>s.toLowerCase()],
  ['singkatan',s=>short.reduce((t,[a,b])=>t.replace(new RegExp('\\b'+a+'\\b','gi'),b),s)],
  ['tanpa tanda baca',s=>s.replace(/[?!.,]+(?=\s|$)/g,'')],
  ['tambah partikel',s=>/:|["“]/.test(s)?s:s.replace(/[?!.]*$/,'')+' dong'],
  // People stretch a final vowel (“berapaaa”), not a consonant in the middle of a name.
  ['huruf panjang',s=>/:|["“]/.test(s)?s:s.replace(/([aiueo])([?!.]*)$/i,'$1$1$1$2')],
  ['sapaan',s=>'bro, '+s.charAt(0).toLowerCase()+s.slice(1)],
]
function routing(){
  const out={},misses=[]
  for(const name of sets){
    const file=path.join(__dirname,'understanding-'+name+'.txt')
    if(!fs.existsSync(file))continue
    const rows=read(file)
    let ok=0
    for(const [want,sentence] of rows){
      const got=judge(want,route(sentence))
      if(got==='benar')ok++
      else if(name!=='practice')misses.push({set:name,want,sentence,got})
    }
    out[name]={ok,total:rows.length,score:ok/rows.length}
  }
  return {out,misses}
}
// Only rows that pass as written count, so the number shows what noise alone breaks.
function robustness(){
  let ok=0,total=0
  const broken={},misses=[]
  for(const name of ['exam','fresh2']){
    for(const [want,sentence] of read(path.join(__dirname,'understanding-'+name+'.txt'))){
      if(judge(want,route(sentence))!=='benar')continue
      for(const [kind,change] of noises){
        const noisy=change(sentence)
        if(noisy===sentence)continue
        total++
        if(judge(want,route(noisy))==='benar')ok++
        else{broken[kind]=(broken[kind]||0)+1;misses.push({set:name+' · '+kind,want,sentence:noisy,got:route(noisy).got})}
      }
    }
  }
  return {score:total?ok/total:1,ok,total,broken,misses}
}
async function tools(){
  const toolkit=require('../electron/toolkit.cjs')
  const {results}=await toolkit.practice(AbortSignal.timeout(120000))
  const passed=results.filter(r=>r.ok).length
  return {ok:passed,total:results.length,score:passed/results.length,failed:results.filter(r=>!r.ok).map(r=>r.id)}
}
function fixtures(){
  const run=spawnSync(process.execPath,[path.join(__dirname,'..','evals','self-test.cjs')],{encoding:'utf8',windowsHide:true,timeout:180000})
  return {ok:run.status===0,detail:(run.stdout+run.stderr).trim().split(/\r?\n/).slice(-3).join(' · ')}
}
const pct=n=>(n*100).toFixed(1)+'%'
async function main(){
  const started=Date.now()
  const {out,misses}=routing()
  const noise=robustness()
  const card={at:new Date().toISOString(),version:require('../package.json').version,routing:out,noise:{score:noise.score,ok:noise.ok,total:noise.total,broken:noise.broken}}
  // Token cost of the tool list: how many tools and how many characters of schema each tool request carries.
  const lane=require('../electron/tool-lane.cjs'),offers=[]
  for(const name of ['exam','fresh2'])for(const [,sentence] of read(path.join(__dirname,'understanding-'+name+'.txt')))if(route(sentence).got==='tool'){
    const list=lane.choose(sentence,{agent:true})
    offers.push([list.length,JSON.stringify(list.map(t=>({name:t.id,description:t.description,parameters:t.schema}))).length])
  }
  card.offer={requests:offers.length,tools:offers.reduce((n,o)=>n+o[0],0)/(offers.length||1),chars:offers.reduce((n,o)=>n+o[1],0)/(offers.length||1),most:Math.max(0,...offers.map(o=>o[0]))}
  // Practice data built from templates: thousands of rows, rules may be improved on it, so it is reported but not gated.
  {const data=require('./dataset.cjs'),rows=data.build(quick?120:720),result=data.score(rows,{route,judge})
    card.dataset={ok:result.ok,total:result.total,score:result.score,by:Object.fromEntries(Object.entries(result.by).map(([k,b])=>[k,b.ok/b.total]))}}
  if(!quick){card.tools=await tools();card.fixtures=fixtures()}
  const dir=path.join(__dirname,'..','evals','results','lab')
  fs.mkdirSync(dir,{recursive:true})
  const previous=fs.readdirSync(dir).filter(f=>/^\d.*\.json$/.test(f)).sort().pop()
  const before=previous?JSON.parse(fs.readFileSync(path.join(dir,previous),'utf8')):null
  const score=(c,name)=>name==='noise'?c?.noise?.score:c?.routing?.[name]?.score
  const problems=[]
  const lines=['Cik Hermes Training Lab · '+card.version,'']
  for(const name of [...sets.filter(n=>out[n]),'noise']){
    const now=score(card,name),then=score(before,name)
    const row=name==='noise'?noise:out[name]
    const delta=typeof then==='number'?' ('+(now>=then?'+':'')+((now-then)*100).toFixed(1)+')':''
    lines.push(name.padEnd(9)+pct(now).padStart(7)+'  '+row.ok+'/'+row.total+delta+(gated.includes(name)?'  · dijaga':''))
    if(gated.includes(name)&&now<0.9)problems.push(name+' di bawah 90%')
    if(gated.includes(name)&&typeof then==='number'&&then-now>0.02)problems.push(name+' turun '+((then-now)*100).toFixed(1)+' poin')
  }
  lines.push('','Dataset latihan '+pct(card.dataset.score)+'  '+card.dataset.ok+'/'+card.dataset.total+(typeof before?.dataset?.score==='number'?' ('+(card.dataset.score>=before.dataset.score?'+':'')+((card.dataset.score-before.dataset.score)*100).toFixed(1)+')':'')+' · paling lemah: '+Object.entries(card.dataset.by).sort((a,b)=>a[1]-b[1]).slice(0,2).map(([k,v])=>k+' '+pct(v)).join(', '))
  lines.push('','Tool per permintaan: rata-rata '+card.offer.tools.toFixed(1)+', paling banyak '+card.offer.most+' · skema ±'+Math.round(card.offer.chars/4)+' token')
  if(Object.keys(noise.broken).length)lines.push('','Gangguan yang paling merusak: '+Object.entries(noise.broken).sort((a,b)=>b[1]-a[1]).map(([k,n])=>k+' '+n).join(', '))
  if(card.tools){lines.push('','Latihan tool '+card.tools.ok+'/'+card.tools.total+(card.tools.failed.length?' · gagal: '+card.tools.failed.join(', '):''));if(card.tools.failed.length)problems.push('latihan tool gagal')}
  if(card.fixtures){lines.push('Fixture eval '+(card.fixtures.ok?'lulus':'GAGAL'));if(!card.fixtures.ok)problems.push('fixture eval gagal')}
  const stamp=card.at.replace(/[:.]/g,'-')
  fs.writeFileSync(path.join(dir,stamp+'.json'),JSON.stringify(card,null,1))
  fs.writeFileSync(path.join(dir,stamp+'-meleset.txt'),'# Kalimat yang meleset. Bahan menulis set baru, jangan dipakai menyetel aturan untuk set yang sama.\n'+
    [...misses,...noise.misses].map(m=>m.set+' | '+m.want+' | dapat '+m.got+' | '+m.sentence).join('\n')+'\n')
  lines.push('',problems.length?'Belum lolos: '+problems.join('; '):'Lolos semua batas.','Disimpan: evals/results/lab/'+stamp+'.json · '+((Date.now()-started)/1000).toFixed(1)+' dtk')
  console.log(lines.join('\n'))
  if(problems.length)process.exitCode=1
}
main().catch(error=>{console.error(error);process.exitCode=1})
