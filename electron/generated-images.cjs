// Pictures an agent runtime made during one request. Codex saves them under $CODEX_HOME/generated_images and only
// says so in text, so the chat never showed them. They are copied next to the project and shown in the chat.
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os')

const home=env=>env?.CODEX_HOME||process.env.CODEX_HOME||path.join(os.homedir(),'.codex')

// New png, jpg or webp files written since `since` (ms), newest last, at most `limit`.
async function since(root,since,limit=4){
  const found=[]
  const walk=async(dir,depth)=>{
    let rows=[];try{rows=await fs.readdir(dir,{withFileTypes:true})}catch{return}
    for(const row of rows){
      const file=path.join(dir,row.name)
      if(row.isDirectory()&&depth<2){
        // A folder untouched since the request started holds no new pictures.
        const stat=await fs.stat(file).catch(()=>null)
        if(stat&&stat.mtimeMs>=since-1000)await walk(file,depth+1)
      }else if(row.isFile()&&/\.(?:png|jpe?g|webp)$/i.test(row.name)){
        const stat=await fs.stat(file).catch(()=>null)
        if(stat&&stat.mtimeMs>=since-1000&&stat.size<40e6)found.push({file,time:stat.mtimeMs})
      }
    }
  }
  await walk(path.join(root,'generated_images'),0)
  return found.sort((a,b)=>a.time-b.time).slice(-limit).map(row=>row.file)
}

// Copies each picture into <folder>/gambar-cik-hermes under a new name, never over an existing file.
async function keep(files,folder){
  const target=path.join(folder,'gambar-cik-hermes')
  await fs.mkdir(target,{recursive:true})
  const kept=[]
  for(const file of files){
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace('T','-').slice(0,15)
    let name=path.join(target,'gambar-'+stamp+path.extname(file).toLowerCase()),n=2
    while(await fs.stat(name).then(()=>true,()=>false))name=path.join(target,'gambar-'+stamp+'-'+n+++path.extname(file).toLowerCase())
    await fs.copyFile(file,name)
    kept.push(name)
  }
  return kept
}

// Asking for a new picture (not a screenshot, not reading one). Only Codex signed in with ChatGPT can make one here.
const make=/\b(?:buat(?:kan|in)?|bikin(?:in|kan)?|gambar(?:in|kan)|lukis(?:in|kan)?|jadi(?:in|kan)|desain(?:in|kan)?|generate|create|make|draw|render)\b/i
const picture=/\b(?:gambar(?:in|kan)?|poster|ilustrasi|lukisan|foto|image|picture|wallpaper|stiker|sticker|banner|thumbnail|sampul|cover|avatar|logo|meme|artwork)\b/i
const notPicture=/\b(?:screenshot|tangkapan layar|baca gambar|lihat gambar|ukuran gambar|kompres|resize|svg|html|css|website|web)\b/i
function makesPicture(text){
  const value=String(text||'')
  return value.length<=1200&&make.test(value)&&picture.test(value)&&!notPicture.test(value)
}

module.exports={home,since,keep,makesPicture}
