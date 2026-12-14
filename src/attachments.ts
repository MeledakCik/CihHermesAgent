import {Unzip,UnzipInflate,strFromU8} from 'fflate'

const limit=18000
function office(bytes:Uint8Array,kind:string){
  const entries=new Map<string,string>()
  let total=0,count=0
  const zip=new Unzip(file=>{
    if(++count>3000)throw Error('Terlalu banyak komponen dokumen.')
    if(!/^(?:word\/document|ppt\/slides\/slide\d+|xl\/(?:sharedStrings|worksheets\/sheet\d+))\.xml$/.test(file.name))return
    if((file.originalSize||0)>6000000)throw Error('Dokumen terlalu kompleks.')
    const parts:Uint8Array[]=[]
    let size=0
    file.ondata=(err,chunk,final)=>{
      if(err)throw err
      total+=chunk.length
      if(total>6000000)throw Error('Isi dokumen melebihi 6 MB.')
      parts.push(chunk);size+=chunk.length
      if(final){
        const result=new Uint8Array(size)
        let i=0
        for(const part of parts){result.set(part,i);i+=part.length}
        entries.set(file.name,strFromU8(result))
      }
    }
    file.start()
  })
  zip.register(UnzipInflate)
  for(let i=0;i<bytes.length;i+=2048)zip.push(bytes.subarray(i,i+2048),i+2048>=bytes.length)
  const xml=(name:string)=>{
    const raw=entries.get(name)||''
    if(/<!DOCTYPE|<!ENTITY/i.test(raw))throw Error('Format tidak didukung.')
    return new DOMParser().parseFromString(raw,'application/xml')
  }
  const get=(node:Element|Document,tag:string)=>Array.from(node.getElementsByTagNameNS('*',tag))
  const words=(el:Element)=>get(el,'t').map(t=>t.textContent).join('')
  const keys=[...entries.keys()].sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))
  if(kind==='xlsx'){
    const strings=get(xml('xl/sharedStrings.xml'),'si').map(words)
    return keys.filter(k=>k.startsWith('xl/worksheets/')).map(k=>get(xml(k),'row').map(row=>get(row,'c').map(c=>{
      const raw=get(c,'v')[0]?.textContent||''
      return c.getAttribute('t')==='s'?strings[Number(raw)]:raw||words(c)
    }).join('\t')).join('\n')).join('\n\n')
  }
  return keys.filter(k=>kind==='docx'?k==='word/document.xml':k.startsWith('ppt/slides/')).map(k=>get(xml(k),'p').map(words).join('\n')).join('\n\n')
}
async function pdfText(data:Uint8Array){
  const pdf=await import('pdfjs-dist/legacy/build/pdf.mjs')
  pdf.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
  const task=pdf.getDocument({data,stopAtErrors:true,disableFontFace:true,useSystemFonts:false})
  try{
    const file=await task.promise
    let output=''
    for(let i=1;i<=Math.min(20,file.numPages)&&output.length<limit;i++){
      const page=await file.getPage(i)
      const content=await page.getTextContent()
      output+=content.items.map(item=>'str' in item?item.str:'').join(' ')+'\n'
      page.cleanup()
    }
    return output
  }finally{await task.destroy()}
}
export async function loadAttachment(file:File):Promise<StudioAttachment>{
  if(!file.size||file.size>8*1024*1024)throw Error('Pilih satu file hingga 8 MB.')
  const ext=file.name.split('.').at(-1)?.toLowerCase()||''
  const data=new Uint8Array(await file.arrayBuffer())
  const name=file.name.slice(-145)
  if(ext==='png'||file.type==='image/png'){
    const view=new DataView(data.buffer)
    if(data.length<32||data.length>512000||[16,20].some(i=>view.getUint32(i)>192||view.getUint32(i)<10))throw Error('Potong PNG di sekitar ikon hingga 10–192 piksel.')
    return {name,png:data}
  }
  let text=''
  if(ext==='pdf')text=await pdfText(data)
  else if(['docx','pptx','xlsx'].includes(ext))text=office(data,ext)
  else if(/^(txt|csv|json|md|tsv)$/.test(ext))text=strFromU8(data)
  else throw Error('Gunakan PDF, Word, Excel, PowerPoint, teks, CSV, JSON, atau potongan PNG.')
  text=text.replaceAll('\0','').trim().slice(0,limit)
  if(!text)throw Error('Teks tidak ditemukan. Gunakan dokumen yang berisi teks.')
  return {name,text}
}
