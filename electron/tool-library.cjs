const path=require('node:path')
const fs=require('node:fs')
const {tasks,ids,validSteps}=require('./workspace-tools.cjs')
// Results are kept for the fixed checks and for the built-in toolkit.
const measured=new Map([...ids.map(id=>[id,[tasks[id][0],tasks[id][1]]]),...require('./toolkit.json').map(tool=>[tool.id,[tool.title,tool.example]])])

// Each entry calls read-only workspace primitives. No dynamic command strings.
const presets=[
  ['orientasi proyek',['project.structure','project.files','cli.versions']],
  ['cek kesiapan pengujian',['project.scripts','project.tests','cli.versions']],
  ['ringkas paket proyek',['project.packages','project.scripts']],
  ['tinjau perubahan proyek',['git.status','git.diff','git.log']],
  ['cek tampilan web',['browser.summary','design.audit']],
  ['cek lingkungan lokal',['computer.info','cli.versions']]
]
const allowed=new Map([...ids.map(id=>[tasks[id][1],[id]]),...presets])
function commandStep(raw){
  if(typeof raw!=='string'||raw.length>320||/[\r\n]/.test(raw))return
  // Accept only complete commands (including common non-interactive CLI wrappers).
  const shell=/^(?:"(?:[a-z]:\\[^"]*\\)?(?:pwsh|powershell)(?:\.exe)?"|(?:pwsh|powershell)(?:\.exe)?|(?:\/bin\/)?(?:bash|sh))\s+(?:-noprofile\s+)?(?:-command|-lc|-c)\s+(["'])([^"']+)\1$/i.exec(raw.trim())
  const cmd=(shell?.[2]||raw).trim().toLowerCase().replace(/[ \t]+/g,' ')
  const map=new Map([['git status','git.status'],['git status --short','git.status'],['git diff --stat','git.diff'],['git log --oneline','git.log'],['npm run','project.scripts'],['get-childitem','project.files'],['ls','project.files'],['dir','project.files']])
  if(/^get-childitem(?: -force)? \| select-object -expandproperty name$/.test(cmd))return 'project.files'
  if(/^npm pkg get scripts$/.test(cmd))return 'project.scripts'
  if(/^npm pkg get dependencies devdependencies$/.test(cmd))return 'project.packages'
  return map.get(cmd)
}

function createLibrary(root){
  let db
  try{
    const dir=path.join(root,'training')
    fs.mkdirSync(dir,{recursive:true})
    db=new (require('node:sqlite').DatabaseSync)(path.join(dir,'tools.sqlite'))
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=400; CREATE TABLE IF NOT EXISTS catalog (phrase TEXT PRIMARY KEY, steps TEXT NOT NULL); CREATE TABLE IF NOT EXISTS tool_runs (scope TEXT, step TEXT, runs INTEGER, passed INTEGER, local INTEGER, elapsed INTEGER, last INTEGER, PRIMARY KEY(scope,step)); CREATE TABLE IF NOT EXISTS workflows (scope TEXT, id TEXT, steps TEXT, decision TEXT, PRIMARY KEY(scope,id))')
    // Keep user names, filter values and the executable definition in the encrypted store.
    db.exec('CREATE TABLE IF NOT EXISTS program_index (scope TEXT, id TEXT, version INTEGER, uses INTEGER, PRIMARY KEY(scope,id))')
    const recordProgram=db.prepare('INSERT INTO program_index VALUES(?,?,?,?)')
    const seed=db.prepare('INSERT OR REPLACE INTO catalog VALUES(?,?)')
    for(const [phrase,steps] of allowed)seed.run(phrase,steps.join(','))
    const hit=db.prepare('SELECT steps FROM catalog WHERE phrase=?')
    const upsert=db.prepare('INSERT INTO tool_runs VALUES(?,?,1,?,?,?,?) ON CONFLICT(scope,step) DO UPDATE SET runs=runs+1,passed=passed+excluded.passed,local=local+excluded.local,elapsed=elapsed+excluded.elapsed,last=excluded.last')
    const list=db.prepare('SELECT step,runs,passed,local,elapsed,last FROM tool_runs WHERE scope=? ORDER BY passed DESC,last DESC')
    const sync=db.prepare('INSERT OR REPLACE INTO workflows VALUES(?,?,?,?)')
    const active=db.prepare("SELECT id FROM workflows WHERE scope=? AND steps=? AND decision='active'")
    const reset=db.prepare('DELETE FROM tool_runs WHERE scope=?')
    return {
      find(scope,steps){
        if(validSteps(steps))return new Set(active.all(scope,steps.join(',')).map(r=>r.id))
      },
      lookup(text){
        const phrase=text.trim().toLowerCase().replace(/^(?:(?:coba|tolong|jalankan|pakai|tool)\s+)+/,'').replace(/[.!?]+$/,'')
        const steps=allowed.get(phrase)
        if(steps&&hit.get(phrase)?.steps===steps.join(','))return [...steps]
      },
      index(scope,rows,programs=[]){
        db.exec('BEGIN')
        try{
          db.prepare('DELETE FROM workflows WHERE scope=?').run(scope)
          db.prepare('DELETE FROM program_index WHERE scope=?').run(scope)
          for(const p of programs)recordProgram.run(scope,p.id,p.versions.at(-1).n,p.uses)
          for(const row of rows){
            if(row.tool?.action==='workflow'&&validSteps(row.tool.steps)&&/^[a-f0-9]{64}$/.test(row.id)&&['pending','active','rejected'].includes(row.decision)){
              sync.run(scope,row.id,row.tool.steps.join(','),row.decision)
            }
          }
          db.exec('COMMIT')
        }catch(e){db.exec('ROLLBACK');throw e}
      },
      record(scope,step,ok,ms,source){
        if(!measured.has(step)||typeof ok!=='boolean')return
        upsert.run(scope,step,Number(ok),Number(source!=='model'&&source!=='mcp'&&ok),Number.isSafeInteger(ms)?Math.max(0,ms):0,Date.now())
      },
      stats(scope){
        const items=list.all(scope).filter(r=>measured.has(r.step)).map(r=>({...r,label:measured.get(r.step)[0],prompt:measured.get(r.step)[1]}))
        const shortcuts=presets.map(([prompt,steps])=>({prompt,labels:steps.map(id=>tasks[id][0])}))
        return {count:allowed.size,items,shortcuts}
      },
      clear:scope=>reset.run(scope),
      close:()=>db.close()
    }
  }catch{db?.close();return null}
}
module.exports={createLibrary,commandStep,presets}
