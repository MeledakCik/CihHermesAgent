// Import a reviewed commit, or check the vendored files without Git or network access.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const folder=path.resolve(__dirname,'../resources/council')
const manifest=path.join(folder,'source.json')
const digest=body=>createHash('sha256').update(body.replace(/\r\n/g,'\n')).digest('hex')
const allowed=/^skills\/[a-z0-9-]+\/(?:SKILL\.md|references\/[a-z0-9-]+\.md|scripts\/(?:checkpoint|codebase_memory)\.py)$/
function list(dir){
  return fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(d=>!d.isDirectory())
    .map(d=>path.relative(dir,path.join(d.parentPath,d.name)).replaceAll('\\','/')).sort()
}
if(process.argv[2]==='--import'){
  const git=(...args)=>execFileSync('git',['-C',process.argv[3],...args],{encoding:'utf8',windowsHide:true})
  const commit=git('rev-parse','HEAD').trim()
  const info=JSON.parse(git('show',commit+':.codex-plugin/plugin.json'))
  assert.equal(info.name,'deep-research-domain-council')
  const files=git('ls-tree','--name-only','-r',commit,'skills').trim().split('\n').sort()
  const hashes={},bodies=new Map()
  for(const file of files){
    assert.match(file,allowed)
    const body=git('show',commit+':'+file)
    bodies.set(file,body)
    hashes[file]=digest(body)
  }
  for(const [file,body] of bodies){
    const dest=path.join(folder,file)
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.writeFileSync(dest,body)
  }
  fs.writeFileSync(manifest,JSON.stringify({name:info.name,author:info.author.name,license:info.license,version:info.version,
    source:'https://github.com/MeledakCik/skill-ai-deepresearch',commit,files:hashes},null,2)+'\n')
}
const info=JSON.parse(fs.readFileSync(manifest,'utf8'))
assert.deepEqual(list(folder),[...Object.keys(info.files),'source.json'].sort(),'Unexpected or missing files in bundled skills')
let count=0
for(const [file,hash] of Object.entries(info.files)){
  assert.match(file,allowed)
  const dest=path.join(folder,file)
  assert.ok(fs.lstatSync(dest).isFile())
  const body=fs.readFileSync(dest,'utf8')
  assert.equal(digest(body),hash,file)
  if(file.endsWith('/SKILL.md')){
    count++
    assert.ok(body.includes('version: "'+info.version+'"'),file)
    assert.equal(/^name:\s*(\S+)/m.exec(body)?.[1],file.split('/')[1])
    for(const [,ref] of body.matchAll(/\b((?:references|scripts)\/[\w-]+\.(?:md|py))\b/g))
      assert.ok(fs.existsSync(path.join(path.dirname(dest),ref)),file+' / '+ref)
  }
}
assert.ok(count>=19)
console.log(info.name,info.version,count+' skills checked')
