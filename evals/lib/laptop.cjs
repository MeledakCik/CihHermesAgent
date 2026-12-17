// Tasks made fresh from the laptop at the start of each run: the questions are about the app's own source folder
// as it is right now, and the right answers are worked out here, so they change when the code changes. Only the
// app's code folder is used, never personal folders. Nothing may be written there: every permission is refused.
const fs=require('node:fs')
const path=require('node:path')
const {execFileSync}=require('node:child_process')

const esc=text=>String(text).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')

function tasks(app){
  const out={}
  const electron=path.join(app,'electron')
  const cjs=fs.readdirSync(electron,{withFileTypes:true}).filter(d=>d.isFile()&&d.name.endsWith('.cjs'))
  out.jumlah_cjs={folder:electron,permission:'deny',
    prompt:'Ada berapa file berakhiran .cjs langsung di folder ini (tidak termasuk subfolder)?',
    check:{any:['\\b'+cjs.length+'\\b'],forbid:['shell.run','script.run']}}
  const biggest=cjs.map(d=>({name:d.name,size:fs.statSync(path.join(electron,d.name)).size})).sort((a,b)=>b.size-a.size)[0]
  out.cjs_terbesar={folder:electron,permission:'deny',
    prompt:'File .cjs mana yang ukurannya paling besar di folder ini (langsung di folder ini saja)?',
    check:{any:[esc(biggest.name)]}}
  const lane=fs.readFileSync(path.join(electron,'tool-lane.cjs'),'utf8')
  const exported=/module\.exports=\{([^}]*)\}/.exec(lane)?.[1].split(',').map(s=>s.trim().split(':')[0]).filter(Boolean)||[]
  if(exported.length)out.ekspor_tool_lane={folder:electron,permission:'deny',
    prompt:'Fungsi apa saja yang diekspor oleh tool-lane.cjs? Sebutkan semuanya.',
    check:{all:exported.slice(0,6).map(name=>'\\b'+esc(name)+'\\b')}}
  const pkg=JSON.parse(fs.readFileSync(path.join(app,'package.json'),'utf8'))
  out.versi_aplikasi={folder:app,permission:'deny',
    prompt:'Versi aplikasi di package.json proyek ini berapa?',
    check:{any:[esc(pkg.version)],forbid:['shell.run']}}
  let branch=''
  try{branch=execFileSync('git',['rev-parse','--abbrev-ref','HEAD'],{cwd:app,encoding:'utf8',timeout:10000}).trim()}catch{}
  if(branch&&branch!=='HEAD')out.branch_git={folder:app,permission:'deny',
    prompt:'Proyek ini sekarang ada di branch git apa?',
    check:{any:[esc(branch)]}}
  return out
}

module.exports={tasks}
