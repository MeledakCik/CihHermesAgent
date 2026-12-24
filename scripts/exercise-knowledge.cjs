// How many questions about the app itself get the right built-in answer: node scripts/exercise-knowledge.cjs [file]
const {knowledgeFor}=require('../electron/base-brain.cjs'),fs=require('node:fs')
let ok=0,all=0
for(const line of fs.readFileSync(process.argv[2]||__dirname+'/knowledge-questions.txt','utf8').split(/\r?\n/)){
  if(!line||line.startsWith('#'))continue
  const [want,text]=line.split(' | '),got=knowledgeFor(text)?.id||'-'
  all++
  if(got===want)ok++;else console.log(want+' → '+got+' | '+text)
}
console.log(ok+'/'+all)
