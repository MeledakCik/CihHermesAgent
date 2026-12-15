// Downloads the optional local model into the folder given and prints its progress: node scripts/try-local-brain.cjs <folder>
const {createLocalBrain}=require('../electron/local-brain.cjs')
let last=-1
const brain=createLocalBrain({root:process.argv[2],...(process.argv[3]?{model:JSON.parse(require('node:fs').readFileSync(process.argv[3],'utf8'))}:{}),notify:s=>{const p=Math.floor(s.progress*10);if(p!==last){last=p;console.log(s.state,Math.round(s.progress*100)+'%')}}})
brain.download().then(s=>{console.log(JSON.stringify(s));process.exit(s.state==='ready'?0:1)})
