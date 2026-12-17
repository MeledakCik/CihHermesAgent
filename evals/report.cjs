// Prints the scorecard of one eval run.
//   node evals/report.cjs                    latest run
//   node evals/report.cjs --run=2026-12-16 --base=pro     deltas of every other arm against the pro arm
//   node evals/report.cjs --md > hasil.md   Markdown tables
// Success counts at a few repetitions are noisy: read the failed cells (listed at the end) before calling a
// difference a regression.
const fs=require('node:fs')
const path=require('node:path')
const flag=(name,fallback)=>{const hit=process.argv.find(a=>a==='--'+name||a.startsWith('--'+name+'='));return hit===undefined?fallback:hit.includes('=')?hit.slice(hit.indexOf('=')+1):true}

const root=path.join(__dirname,'results')
const runs=fs.existsSync(root)?fs.readdirSync(root).filter(d=>fs.existsSync(path.join(root,d,'results.jsonl'))).sort():[]
const run=flag('run',runs.at(-1))
if(!run){console.log('Belum ada hasil. Jalankan dulu: node evals/run.cjs');process.exit(0)}
const rows=fs.readFileSync(path.join(root,run,'results.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l))
const md=!!flag('md',false)

const mean=list=>list.length?list.reduce((a,b)=>a+b,0)/list.length:0
const median=list=>{if(!list.length)return 0;const s=[...list].sort((a,b)=>a-b),m=s.length>>1;return s.length%2?s[m]:(s[m-1]+s[m])/2}
const group=(list,key)=>list.reduce((map,row)=>{const k=key(row);(map[k]??=[]).push(row);return map},{})
function table(head,body){
  if(md)return ['| '+head.join(' | ')+' |','|'+head.map(()=>'---').join('|')+'|',...body.map(r=>'| '+r.join(' | ')+' |')].join('\n')
  const width=head.map((h,i)=>Math.max(String(h).length,...body.map(r=>String(r[i]).length)))
  const line=r=>r.map((c,i)=>i?String(c).padStart(width[i]):String(c).padEnd(width[i])).join('  ')
  return [line(head),...body.map(line)].join('\n')
}
const stats=list=>({n:list.length,ok:list.filter(r=>r.ok).length,tok:mean(list.map(r=>r.tokIn+r.tokOut)),tokMed:median(list.map(r=>r.tokIn+r.tokOut)),
  llm:mean(list.map(r=>r.llm)),tools:mean(list.map(r=>r.tools)),err:list.reduce((a,r)=>a+r.toolErr+r.badArgs,0),wall:mean(list.map(r=>r.wall))/1000,ttfb:median(list.map(r=>r.ttfb))/1000})

const arms=Object.keys(group(rows,r=>r.arm))
const base=flag('base',arms[0])
const total=Object.fromEntries(arms.map(arm=>[arm,stats(rows.filter(r=>r.arm===arm))]))
const pct=(a,b)=>b?(a>=b?'+':'')+Math.round((a-b)/b*100)+'%':'—'

console.log((md?'## ':'')+'Hasil evaluasi Cik Hermes · '+run+'\n')
console.log(table(['arm','model','benar','tok rata2','tok median','giliran','tool','galat tool','detik','respons awal','tok vs '+base],
  arms.map(arm=>{const s=total[arm];return [arm,rows.find(r=>r.arm===arm).model,s.ok+'/'+s.n+' ('+Math.round(s.ok/s.n*100)+'%)',Math.round(s.tok),Math.round(s.tokMed),s.llm.toFixed(1),s.tools.toFixed(1),s.err,s.wall.toFixed(1),s.ttfb.toFixed(1)+'s',arm===base?'—':pct(s.tok,total[base].tok)]})))
const codes=new Set(rows.map(r=>r.code).filter(Boolean))
if(codes.size>1)console.log('\nPERINGATAN: hasil ini berasal dari '+codes.size+' versi kode berbeda ('+[...codes].join(', ')+'). Selisih antar arm belum tentu karena modelnya.')
console.log('\n'+(md?'### ':'')+'Per suite\n')
const suites=Object.keys(group(rows,r=>r.suite))
console.log(table(['suite',...arms],suites.map(suite=>[suite,...arms.map(arm=>{const s=stats(rows.filter(r=>r.arm===arm&&r.suite===suite));return s.n?s.ok+'/'+s.n:'—'})])))
console.log('\n'+(md?'### ':'')+'Per tugas (benar/percobaan)\n')
const tasks=Object.keys(group(rows,r=>r.suite+'/'+r.task))
console.log(table(['tugas',...arms],tasks.map(t=>[t,...arms.map(arm=>{const list=rows.filter(r=>r.arm===arm&&r.suite+'/'+r.task===t);return list.length?list.filter(r=>r.ok).length+'/'+list.length:'—'})])))
const failed=rows.filter(r=>!r.ok)
if(failed.length){
  console.log('\n'+(md?'### ':'')+'Yang gagal\n')
  for(const r of failed)console.log((md?'- ':'')+r.arm+' · '+r.suite+'/'+r.task+' #'+r.rep+': '+r.fail.join('; ')+(r.used.length?' [tool: '+r.used.join(', ')+']':''))
}
