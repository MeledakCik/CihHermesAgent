// Offline routing only. An unnecessary tool offer counts as a miss.
const path=require('node:path')
const {read,route,judge}=require('./exercise-understanding.cjs')
for(const name of ['practice','practice2','exam','release','fresh','fresh2','fresh3','fresh4','model']){
  const rows=read(path.join(__dirname,'understanding-'+name+'.txt'))
  const counts={}
  for(const [want,sentence] of rows){
    if(!sentence.trim()||!want.trim())throw Error('Invalid row in '+name)
    const outcome=judge(want,route(sentence))
    counts[outcome]=(counts[outcome]||0)+1
  }
  const correct=counts.benar||0
  console.log(name,correct+'/'+rows.length,(correct*100/rows.length).toFixed(1)+'%',counts)
  if(!rows.length||(['exam','release','fresh2','fresh4'].includes(name)&&correct*10<rows.length*9))process.exitCode=1
}
