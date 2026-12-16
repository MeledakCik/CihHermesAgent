const fs=require('node:fs/promises')
const path=require('node:path')
const {protectedFile,clean}=require('./workspace-tools.cjs')
const {setImmediate:yieldTurn}=require('node:timers/promises')
const aliases=new Map(Object.entries({javascript:'.js',typescript:'.ts',python:'.py',markdown:'.md',golang:'.go',rust:'.rs',java:'.java',kotlin:'.kt',html:'.html',css:'.css',json:'.json',php:'.php',csv:'.csv',pdf:'.pdf',txt:'.txt'}))

function query(text){
  let q=text.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').replace(/[?!.]+$/,'')
  if(q.length>200)return
  q=q.replace(/^(?:(?:boleh|bisa|tolong|coba|mohon|please|ada) )+/,'').replace(/ (?:dong|ya|sih|nih|deh)(?= |$)/g,'').replace(/^(.*\b(?:files?|berkas) (?:\.?[a-z0-9]{1,12})) ?nya$/,'$1')
  // "file js di subfolder ada berapa" asks the same thing as "berapa file js di subfolder".
  q=q.replace(/^(?:(?:jumlah|total) )?((?:files?|berkas) .+?) (?:(?:itu|nya) )?(?:ada |jumlahnya )?berapa(?: banyak)?$/,'berapa $1')
  const sub=/ (?:termasuk|beserta|sampai|hingga|di semua|di|dalam|dan|including|with) (?:semua )?(?:subfolders?|subdirektori|subfoldernya|folder anak)$| (?:secara )?(?:rekursif|recursively)$/
  q=q.replace(/ (?:di |dalam )?(?:proyek|project|folder) ini$| in this project$/,'')
  const tree=sub.test(q)
  q=q.replace(sub,'').replace(/ (?:di |dalam )?(?:proyek|project|folder) ini$| in this project$/,'')
  q=q.replace(/^(?:jumlah|total)( .+?) (?:ada )?berapa$/,'hitung$1').replace(/^(?:berapa (?:banyak(?:nya)? |jumlah(?:nya)? |total )?|how many |count |jumlah |total |menghitung )/,'hitung ')
    .replace(/^hitung (?:jumlah|total) /,'hitung ')
    .replace(/^(?:list|show|tampilkan|tunjukkan|sebutkan|lihat|daftarkan) /,'daftar ')
    .replace(/\b(?:files|berkas|file-file)\b/g,'file').replace(/\b(?:semua|all|seluruh|nama|dengan ekstensi|berekstensi) /g,'').replace(/^(hitung|daftar) (\.?[a-z0-9]+) file$/,'$1 file $2')
  const m=/^(hitung|daftar) file (\.?[a-z0-9]{1,12})$/.exec(q)
  if(!m)return
  const ext=aliases.get(m[2])||(/^(?:js|ts|mjs|cjs|jsx|tsx|md|py|yaml|yml|png|jpg|pdf|docx|xlsx|txt|cpp|cs|sql|go|rs)$/.test(m[2])?'.'+m[2]:m[2])
  if(!ext.startsWith('.')||protectedFile('x'+ext))return
  return {source:tree?'tree':'files',filter:'suffix',value:ext,mode:m[1]==='hitung'?'count':'list',order:'asc'}
}

// Read directory entries only. Skip links, generated/vendor directories and private names.
async function scan({folder,signal,valid},limits={}){
  const root=await fs.realpath(folder)
  const dirs=[''],names=[],closed=[]
  const max=limits.entries||12000,maxDepth=limits.depth||12
  let visited=0,skipped=0
  for(let i=0;i<dirs.length;i++){
    signal.throwIfAborted()
    if(!valid())throw Error('Proyek atau sesi berubah.')
    const rel=dirs[i],dir=path.join(root,rel)
    try{
      const stat=await fs.lstat(dir)
      if(stat.isSymbolicLink()||!stat.isDirectory()||await fs.realpath(dir)!==dir){skipped++;continue}
      const entries=await fs.opendir(dir)
      for await(const entry of entries){
        if(++visited>max)return {names,partial:true,skipped,closed,folders:i}
        if(!(visited%128)){await yieldTurn();signal.throwIfAborted();if(!valid())throw Error('Sesi berubah.')}
        const name=rel?rel+'/'+entry.name:entry.name
        if(protectedFile(entry.name)||entry.isSymbolicLink()){
          // Folders that stay closed are named, so an answer never claims to have covered them. Tool caches are not news.
          if(entry.isDirectory()&&!/^(?:\.git|node_modules)$/i.test(entry.name)&&closed.length<50)closed.push(name.split('/').map(part=>clean(part,{filename:true})).join('/'))
          continue
        }
        if(entry.isDirectory()){
          if(/^(?:coverage|__pycache__|target|venv|bower_components|out)$/i.test(entry.name))continue
          if(name.split('/').length>maxDepth||dirs.length>=800){skipped++;continue}
          dirs.push(name)
        }else if(entry.isFile())names.push(name.split('/').map(part=>clean(part,{filename:true})).join('/'))
      }
    }catch(e){
      if(!rel||!['ENOENT','ENOTDIR','EPERM','EACCES'].includes(e.code))throw e
      skipped++
    }
  }
  return {names,partial:skipped>0,skipped,closed,folders:dirs.length-1}
}
module.exports={scan,query}
