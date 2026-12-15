const formats=['docx','xlsx','pptx','pdf']
function check(format,text){
  if(!formats.includes(format)||typeof text!=='string'||!text.trim()||text.length>50000)throw Error('Pilih jawaban dengan maksimal 50.000 karakter.')
}
async function create(format,text){
  check(format,text)
  const lines=text.replace(/\r/g,'').split('\n')
  if(lines.length>1500)throw Error('Pilih jawaban yang lebih singkat.')
  if(format==='docx'){
    const {Document,Paragraph,HeadingLevel,Packer}=require('docx')
    return Packer.toBuffer(new Document({sections:[{children:lines.map(line=>new Paragraph({
      text:line.replace(/^#{1,3} /,''),heading:/^#{1,3} /.test(line)?HeadingLevel.HEADING_2:undefined,spacing:{after:120}
    }))}]}))
  }
  if(format==='xlsx'){
    const book=new (require('exceljs').Workbook)()
    const sheet=book.addWorksheet('Jawaban')
    for(const line of lines){
      const cells=line.trim().replace(/^\||\|$/g,'').split(/\t|\|/).map(s=>s.trim())
      if(cells.length>120||cells.some(s=>s.length>32000))throw Error('Baris terlalu panjang untuk lembar kerja.')
      if(!cells.every(s=>/^:?-{3,}:?$/.test(s)))sheet.addRow(cells)
    }
    sheet.columns.forEach(col=>{col.width=sheet.columnCount===1?95:32;col.alignment={wrapText:true,vertical:'top'}})
    sheet.getRow(1).font={bold:true,color:{argb:'FF31599D'}}
    return Buffer.from(await book.xlsx.writeBuffer())
  }
  if(format==='pptx'){
    const deck=new (require('pptxgenjs'))()
    deck.layout='LAYOUT_WIDE'
    const chunks=text.match(/[\s\S]{1,530}(?:\s|$)|[\s\S]{1,530}/g)
    for(const [i,part] of chunks.entries()){
      const slide=deck.addSlide()
      slide.background={color:'F7F9FD'}
      slide.addText('CIKHARMES     /     '+String(i+1).padStart(2,'0'),{x:.8,y:.5,w:11,h:.4,fontSize:14,bold:true,color:'36558D'})
      slide.addText(part.trim(),{x:.8,y:1.25,w:11.7,h:5.45,fit:'shrink',valign:'top',fontSize:23,color:'172136',fontFace:'Segoe UI'})
    }
    return Buffer.from(await deck.write({outputType:'nodebuffer'}))
  }
  const {BrowserWindow}=require('electron')
  const win=new BrowserWindow({show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,javascript:false}})
  try{
    const plain=text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
    const html='<meta charset="utf-8"><style>body{white-space:pre-wrap;overflow-wrap:anywhere;color:#182236;font:12pt/1.55 Segoe UI,sans-serif}header{color:#355388;margin-bottom:18pt;font-weight:600}</style><header>Cik Hermes</header>'+plain
    await win.loadURL('data:text/html;charset=UTF-8,'+encodeURIComponent(html))
    return await win.webContents.printToPDF({pageSize:'A4'})
  }finally{win.destroy()}
}
module.exports={create,check}
