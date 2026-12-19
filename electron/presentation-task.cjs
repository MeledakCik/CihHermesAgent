// A new file with a topic is a document task. Reading slides or operating
// PowerPoint still belongs to the existing device and file workflows.
const fs=require('node:fs/promises')
const path=require('node:path')
const {lead}=require('./device-context.cjs')
const {redactCredentialText}=require('./redact.cjs')
const {ask}=require('./fast-lane.cjs')

function match(text){
  if(typeof text!=='string'||text.length>420||/[\r\n]/.test(text))return null
  const q=lead(text).replace(/^(?:(?:minta |bisa |boleh )?(?:tolong|bantu|coba|bisa|boleh)[, ]+)+/i,'').replace(/[.!?]+$/,'')
  const m=/^(?:buat(?:kan|in)?|bikin(?:kan|in)?|susun(?:kan)?|bikinin) (?:(?:untuk |buat )?(?:saya|aku|gw|gue) )?(?:sebuah )?(?:file |berkas )?(?:pptx?|(?:microsoft )?power ?point|presentasi(?: (?:pptx?|power ?point))?)(?: baru)?\s+(?:(?:sebanyak )?(\d+) slide )?(?:tentang|soal|mengenai|bertema|dengan tema|topik(?:nya)?|judul(?:nya)?)\s+(.+)$/i.exec(q)
  if(!m)return null
  const topic=m[2].replace(/,? (?:ya|dong|deh|makasih|tolong)$/i,'').trim()
  if(!topic||/\b(?:lalu|setelah itu|kemudian|sekalian|jangan|batal\w*|kirim\w*|unggah|upload|timpa|lampiran|klik|pencet|remote|dari (?:file|dokumen|folder|data|pdf)|di (?:aplikasi|power ?point))\b|https?:|[\\/]/i.test(topic))return null
  const end=/[, ]+(?:sebanyak )?(\d+) slide$/i.exec(topic)
  const count=Number(m[1]||end?.[1]||5)
  const subject=(end?topic.slice(0,end.index):topic).trim()
  if(!subject||/\bslide\b/i.test(subject)||count<2||count>12||end&&m[1])return {clarify:true}
  return {topic:redactCredentialText(subject),count}
}

function parse(raw,count){
  let slides
  try{slides=JSON.parse(raw)?.slides}catch{}
  if(Array.isArray(slides)&&slides.every(s=>typeof s?.title==='string'&&typeof s.body==='string'))
    raw=slides.map(s=>s.title.replace(/[|\r\n]+/g,' ')+' | '+s.body.replace(/[|\r\n]+/g,' ')).join('\n')
  const rows=String(raw).split(/\r?\n/).map(line=>line.replace(/[*#_]/g,'').trim()
    .replace(/^\||\|$/g,'').replace(/^(?:slide\s*)?\d+[.): -]+\s*/i,'').split('|').map(s=>s.trim()))
    .filter(parts=>parts.length>=2&&parts[0]&&parts[1]&&!/^[-: ]+$/.test(parts[0])&&!/^judul( slide)?$/i.test(parts[0]))
    .map(([title,...rest])=>({title,body:rest.filter(Boolean).join(' ')}))
  if(rows.length!==count||new Set(rows.map(r=>r.title.toLowerCase())).size!==count||
    rows.some(r=>r.title.length>100||r.body.length<10||r.body.length>470||/[\x00-\x1f]/.test(r.title+r.body)))
    throw Error('Susunan slide dari model belum lengkap. File belum disimpan. Coba tentukan topik yang lebih spesifik.')
  return rows
}

async function render(rows){
  const deck=new (require('pptxgenjs'))()
  deck.layout='LAYOUT_WIDE'
  deck.author='Cik Hermes'
  deck.title=rows[0].title
  for(const [i,{title,body}] of rows.entries()){
    const slide=deck.addSlide(),cover=i===0
    slide.background={color:cover?'112744':'F6F8FC'}
    const add=(text,x,y,w,h,size,color,bold=false)=>slide.addText(text,{
      x,y,w,h,margin:0,fontSize:size,color,bold,fontFace:'Segoe UI',valign:'middle',fit:'shrink',lang:'id-ID'
    })
    const accent=cover?'94C5FF':'2764BC'
    slide.addShape(deck.ShapeType.rect,{x:.85,y:.82,w:.63,h:.07,line:{transparency:100},fill:{color:accent}})
    add(String(i+1).padStart(2,'0')+' / '+String(rows.length).padStart(2,'0'),10.48,.56,1.93,.52,15,accent,true)
    add(title,.85,1.37,11.57,1.98,cover?43:35,cover?'FFFFFF':'132945',true)
    add(body,.88,3.54,11.33,3.15,22,cover?'D7E6FA':'344C68')
  }
  return Buffer.from(await deck.write({outputType:'nodebuffer'}))
}

async function run({task,model,ctx,meter,generate=ask}){
  if(!ctx.agent)throw Error('Pilih mode Agent untuk membuat file presentasi.')
  if(!model)throw Error('Pilih model yang tersedia untuk menyusun presentasi.')
  const check=()=>{ctx.signal.throwIfAborted();if(!ctx.valid())throw Error('Proyek atau sesi berubah.')}
  check()
  const {topic,count}=task
  const format=model.provider==='local'?{type:'json_schema',json_schema:{name:'presentation',strict:true,schema:{
    type:'object',additionalProperties:false,required:['slides'],properties:{
      slides:{type:'array',minItems:count,maxItems:count,items:{type:'object',additionalProperties:false,
        properties:{title:{type:'string'},body:{type:'string'}},required:['title','body']}}
    }
  }}}:undefined
  const prompt='Tulis isi presentasi bahasa Indonesia dengan tepat '+count+' slide tentang '+JSON.stringify(topic)+
    (format?'. Keluarkan JSON dengan array slides. Tiap slide memiliki title (judul unik) dan body (dua kalimat konkret). ':
      '. Keluarkan tepat '+count+' baris. Setiap baris wajib dalam format Judul singkat | Dua kalimat penjelasan konkret. ')+
    'Judul unik, maksimal 7 kata. Isi maksimal 35 kata per slide. Mulai dengan pengantar, lanjutkan dengan contoh spesifik, akhiri dengan kesimpulan. Jangan pakai Markdown, nomor, baris header atau pengantar di luar slide.'
  let progress=0,stream=''
  ctx.activity('Menyusun '+count+' slide dengan '+model.label,'agent')
  const limit=AbortSignal.timeout(Math.min(ctx.timeout||180000,180000))
  const signal=AbortSignal.any([ctx.signal,limit])
  const generateWith=source=>generate({provider:model.provider,...source,prompt,format,meter,signal,idle:90000,onText:part=>{
    stream+=part
    const n=stream.match(format?/"title"\s*:/g:/\|/g)?.length||0
    if(!signal.aborted)while(progress<Math.min(count,n))ctx.activity('Menulis slide '+(++progress)+' dari '+count,'agent')
  }})
  let result
  try{result=await (model.use?model.use(generateWith):generateWith(model))}
  catch(error){
    ctx.signal.throwIfAborted()
    if(limit.aborted)throw Error('Model terlalu lama menyusun slide. Belum ada file yang dibuat.')
    await model.failed?.(error)
    throw Error('Belum bisa menyusun slide dengan '+model.label+'. Periksa ketersediaan model atau coba lagi.')
  }
  check()
  const rows=parse(result.text,count)
  const name='Presentasi-'+new Date().toISOString().replace(/[-:.TZ]/g,'')+'.pptx'
  if(!await ctx.ask({[require('./operator.cjs').routine]:true,kind:'terminal',title:'Simpan '+count+' slide ke proyek?',info:path.join(ctx.folder,name),
    detail:rows.map((row,i)=>(i+1)+'. '+row.title+'\n'+row.body).join('\n\n'),button:'Simpan PPTX'}))
    return {text:'Dibatalkan. File presentasi tidak disimpan.'}
  check()
  ctx.activity('Membuat dan memeriksa file PowerPoint','file')
  const bytes=await render(rows)
  check()
  const file=path.join(ctx.folder,name)
  const out=await fs.open(file,'wx+')
  try{
    check()
    await out.writeFile(bytes)
    const actual=Buffer.alloc(bytes.length)
    const read=await out.read(actual,0,actual.length,0)
    if(read.bytesRead!==bytes.length||!bytes.equals(actual))throw Error('File presentasi gagal diverifikasi.')
  }catch(error){
    await out.close()
    await fs.unlink(file).catch(()=>{})
    throw error
  }
  await out.close()
  return {file,text:'**'+count+' slide** sudah disimpan di proyek sebagai **'+name+'**.\n\n'+rows.map((r,i)=>(i+1)+'. '+r.title).join('\n')}
}

module.exports={match,parse,render,run}
