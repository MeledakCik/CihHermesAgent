// The terminal screen is an extra. When it cannot be built, the installer is still made and the app says that it is missing.
const {spawnSync}=require('node:child_process'),fs=require('node:fs'),path=require('node:path')
const tui=path.join(__dirname,'..','tui'),out=path.join(tui,'dist')
// An old bundle must never end up in a new installer.
fs.rmSync(out,{recursive:true,force:true})
const run=args=>spawnSync('npm --prefix tui '+args,{cwd:path.join(__dirname,'..'),stdio:'inherit',shell:true}).status===0
const ok=fs.existsSync(path.join(tui,'package.json'))&&run('ci --no-audit --no-fund')&&run('run build')&&fs.existsSync(path.join(out,'cik.mjs'))
fs.mkdirSync(out,{recursive:true})
if(!ok)console.warn('PERINGATAN: tampilan terminal gagal dibuat, jadi tidak ikut di installer ini.')
