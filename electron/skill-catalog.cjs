const fs=require('node:fs/promises'),path=require('node:path')
const guides=require('./skill-guides.cjs')
// These are picked by exact words only. Their descriptions share too many everyday words with other requests.
const BY_WORDS_ONLY=new Set(guides.GUIDES.filter(g=>!g.light).map(g=>g.skill))
function parseFrontmatter(contents) {
  const match = contents.match(/^---\s*\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return { name: '', description: '' }
  const lines = match[1].split(/\r?\n/)
  const name = lines.find((line) => /^name\s*:/.test(line))?.replace(/^name\s*:\s*/, '').replace(/^['"]|['"]$/g, '') || ''
  const descriptionStart = lines.findIndex((line) => /^description\s*:/.test(line))
  let description = ''
  if (descriptionStart >= 0) {
    const first = lines[descriptionStart].replace(/^description\s*:\s*/, '')
    if (first && !/^\|?[>-]/.test(first)) description = first.replace(/^['"]|['"]$/g, '')
    else {
      const collected = []
      for (const line of lines.slice(descriptionStart + 1)) {
        if (line && !/^\s/.test(line)) break
        if (line.trim()) collected.push(line.trim())
      }
      description = collected.join(' ')
    }
  }
  return { name, description }
}

// One catalog per request. Do not fall back to another folder for an explicitly chosen skill.
async function readCatalog(root) {
  const empty={skillsDirectory:null,skills:[]}
  if(typeof root!=='string'||!path.isAbsolute(root))return empty
  const candidates=['skills','.agents/skills','.claude/skills','.codex/skills','.opencode/skills','.gemini/skills','.github/skills']
  if(path.basename(root).toLowerCase()==='skills')candidates.unshift('.')
  for(const part of candidates){
    const dir=path.resolve(root,part)
    const entries=await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])
    const skills=[]
    for(const entry of entries){
      if(!entry.isDirectory()||entry.name.startsWith('.'))continue
      const file=path.join(dir,entry.name,'SKILL.md')
      try{
        const stat=await fs.lstat(file)
        if(!stat.isFile()||stat.size>1024*1024)continue
        const meta=parseFrontmatter((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''))
        if(!meta.name||!meta.description)continue
        skills.push({id:entry.name,...meta,path:file})
      }catch{/* An incomplete folder must not hide the next valid layout. */}
    }
    if(skills.length)return {skillsDirectory:dir,skills:skills.sort((a,b)=>a.name.localeCompare(b.name))}
  }
  return empty
}

// A chosen folder that holds an older version of the pack this app ships would hide its newer skills.
async function newestPack(chosen,bundled){
  if(!chosen||path.resolve(chosen)===path.resolve(bundled))return bundled
  const json=file=>fs.readFile(file,'utf8').then(text=>JSON.parse(text.replace(/^\uFEFF/,''))).catch(()=>null)
  const own=await json(path.join(bundled,'source.json'))
  const home=path.basename(chosen).toLowerCase()==='skills'?path.dirname(chosen):chosen
  const other=await json(path.join(home,'.claude-plugin','plugin.json'))||await json(path.join(home,'source.json'))
  const parts=value=>/^\d+\.\d+\.\d+$/.test(value||'')?value.split('.').map(Number):null,a=parts(own?.version),b=parts(other?.version)
  if(!a||!b||own.name!==other.name)return chosen
  const at=a.findIndex((n,i)=>n!==b[i])
  return at>=0&&a[at]>b[at]?bundled:chosen
}

// Skills the user saved join the pack. A pack skill keeps its name if both have it.
async function withOwn(catalog,root){
  const own=(await readCatalog(root)).skills
  const taken=new Set(catalog.skills.map(s=>s.id))
  return {...catalog,skills:[...catalog.skills,...own.filter(s=>!taken.has(s.id)).map(s=>({...s,own:true}))]}
}

async function stageSkill(catalog,id,runtime){
  if(!id)return null
  const row=catalog.skills.find(skill=>skill.id===id)
  if(!row||path.basename(id)!==id||id.startsWith('.'))throw Error('Skill tidak tersedia. Periksa paket di Pengaturan atau pilih skill otomatis.')
  const source=path.dirname(row.path)
  const directory=path.join(runtime,'skills',id)
  if(!(await fs.lstat(source)).isDirectory()||!(await fs.lstat(row.path)).isFile())throw Error('Folder skill berubah. Muat ulang paket.')
  await fs.cp(source,directory,{recursive:true,filter:async file=>{
    const name=path.basename(file)
    if(/^(?:\.git|node_modules|__pycache__|\.env(?:\..*)?)$|\.(?:pem|key|pfx|p12|secure)$/i.test(name))return false
    const stat=await fs.lstat(file)
    return stat.isDirectory()||stat.isFile()
  }})
  return {directory,file:path.join(directory,'SKILL.md')}
}

function chooseRelevantSkill(prompt, skills) {
  // The council's own trigger words pick its research skill outright.
  if (/^\s*(?:deep research|riset mendalam)\s*:/i.test(String(prompt))) { const council = skills.find((skill) => skill.id === 'deep-research-council'); if (council) return council }
  const explicit=skills.find(s=>String(prompt).toLowerCase().split(/\s+/).includes('$'+s.id))
  if(explicit)return explicit
  const hints=[
    ['hermes-agent',/\b(?:hermes agent|hermes cli)\b/i],
    ['infrastructure-iac',/\b(?:terraform|opentofu|kubernetes|helm chart|mtls|rotasi sertifikat)\b/i],
    ['ai-video-production',/\b(?:dreamina|seedance|kling|shot ?list|video ai)\b/i],
    ['application-security',/\b(?:owasp|threat[- ]model|session fixation|celah keamanan|sql injection|xss|csrf)\b/i],
    ['software-testing',/\b(?:unit test|smoke test|uji regresi|tes otomatis|kasus uji|pengujian perangkat lunak)\b/i],
    ['android-compose',/\b(?:jetpack compose|layar compose|kotlin|android studio)\b/i],
    ['mcp-workspace',/\b(?:computer use|phone use|kontrol (?:hp|laptop)|kendalikan (?:hp|android|komputer)|tool mcp|mcp server|server mcp)\b/i],
    ['codebase-memory',/\b(?:memori proyek|memori kode|codebase memory|ingat keputusan proyek)\b/i],
    ['academic-writing',/\b(?:skripsi|tesis|disertasi|rumusan masalah)\b/i],
    ['research-data-analysis',/\b(?:analisis data|olah data|uji hipotesis)\b/i],
    ['web-ui-design',/\b(?:desain (?:ulang )?(?:ui|web|tampilan)|tata letak|antarmuka web)\b/i],
  ]
  for(const [id,pattern] of hints){
    if(pattern.test(prompt)){
      const match=skills.find(s=>s.id===id)
      if(match)return match
    }
  }
  const guide=guides.choose(prompt,{light:false})
  const named=guide&&skills.find(s=>s.id===guide.skill)
  if(named)return named
  if(guides.choose(prompt,{light:true}))return null
  const stopWords = new Set(['yang', 'untuk', 'dari', 'dengan', 'dalam', 'pada', 'agar', 'saya', 'bisa', 'buat', 'tolong', 'please', 'this', 'that', 'with', 'from', 'into', 'your', 'have', 'will', 'about', 'untuk', 'pada'])
  const words = (value) => new Set(String(value).toLowerCase().match(/[a-z0-9]{4,}/g)?.filter((word) => !stopWords.has(word)) || [])
  const query = words(prompt)
  let best = null
  let bestScore = 0
  for (const skill of skills) {
    if(skill.own||BY_WORDS_ONLY.has(skill.id))continue
    const skillWords = words(`${skill.name} ${skill.id} ${skill.description}`)
    let score = 0
    for (const word of query) if (skillWords.has(word)) score += 1
    if (String(prompt).toLowerCase().includes(String(skill.id).replace(/-/g, ' '))) score += 3
    if (score > bestScore) { best = skill; bestScore = score }
  }
  return bestScore >= 2 ? best : null
}

module.exports={chooseRelevantSkill,readCatalog,stageSkill,withOwn,newestPack}
