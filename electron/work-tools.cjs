// Everyday calculations for teachers, IT work, business, office, research and writing. Models often get these wrong,
// so the app computes them here. Everything runs on this device, reads at most one project file and changes nothing.
const fs=require('node:fs/promises')
const vm=require('node:vm')
const {createHash,randomUUID,randomInt}=require('node:crypto')
const {cleanLine}=require('./agent-terminal.cjs')

const fmt=(value,digits=2)=>Number(value).toLocaleString('id-ID',{maximumFractionDigits:digits})
const rupiah=value=>'Rp'+fmt(Math.round(value),0)
const sum=rows=>rows.reduce((a,b)=>a+b,0)
const mean=rows=>sum(rows)/rows.length
const deviation=rows=>{const m=mean(rows);return rows.length>1?Math.sqrt(sum(rows.map(x=>(x-m)**2))/(rows.length-1)):0}
const median=rows=>{const s=[...rows].sort((a,b)=>a-b),i=s.length>>1;return s.length%2?s[i]:(s[i-1]+s[i])/2}
const word=/[\p{L}\p{N}\p{M}_'-]*[\p{L}\p{N}]/gu

// ---- tables -----------------------------------------------------------------------------------
// 85,5 and 1.250.000,50 are Indonesian; 85.5 and 1,250,000.50 are English.
function numeric(value){
  if(typeof value==='number')return Number.isFinite(value)?value:NaN
  const raw=String(value??'').trim().replace(/^rp\.?\s*/i,'').replace(/\s|%$/g,'')
  if(/^-?\d{1,3}(?:\.\d{3}){2,}(?:,\d+)?$|^-?\d{1,3}(?:\.\d{3})+,\d+$/.test(raw))return Number(raw.replace(/\./g,'').replace(',','.'))
  if(/^-?\d{1,3}(?:,\d{3}){2,}(?:\.\d+)?$|^-?\d{1,3}(?:,\d{3})+\.\d+$/.test(raw))return Number(raw.replace(/,/g,''))
  return /^-?\d+(?:[.,]\d+)?$/.test(raw)?Number(raw.replace(',','.')):NaN
}
function parseCsv(text){
  text=text.replace(/^﻿/,'')
  const first=text.split(/\r?\n/,1)[0],mark=[';','\t',','].map(c=>[c,first.split(c).length]).sort((a,b)=>b[1]-a[1])[0][0]
  const rows=[]
  let row=[],cell='',quoted=false
  const endRow=()=>{row.push(cell.trim());cell='';if(row.some(Boolean))rows.push(row);row=[]}
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=c}
    else if(c==='"'&&!cell.trim())quoted=true
    else if(c===mark){row.push(cell.trim());cell=''}
    else if(c==='\n')endRow()
    else if(c!=='\r')cell+=c
    if(rows.length>20000)throw Error('Tabel ini lebih dari 20.000 baris.')
  }
  endRow()
  return rows
}
const plain=value=>value===null||value===undefined?'':value instanceof Date?value.toISOString().slice(0,10):typeof value!=='object'?value:'result' in value?plain(value.result):value.richText?value.richText.map(part=>part.text).join(''):value.text?String(value.text):''

// ---- cron -------------------------------------------------------------------------------------
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'],days=['sun','mon','tue','wed','thu','fri','sat']
function cronField(text,low,high,names){
  const read=value=>{const at=names?.indexOf(value.toLowerCase())??-1;return at>=0?at+low:/^\d{1,2}$/.test(value)?Number(value):NaN}
  const out=new Set()
  for(const part of text.split(',')){
    const m=/^(?:(\*)|([\w]+)(?:-([\w]+))?)(?:\/(\d{1,2}))?$/.exec(part)
    const from=m?.[1]?low:read(m?.[2]||''),to=m?.[1]||m?.[4]&&!m[3]?high:m?.[3]?read(m[3]):from,step=Number(m?.[4]||1)
    if(!m||!(from>=low&&to<=high&&from<=to)||!step)throw Error('Bagian cron “'+part+'” tidak valid.')
    for(let n=from;n<=to;n+=step)out.add(n)
  }
  return out
}
function cronNext(expression,from,count=5){
  const short={'@hourly':'0 * * * *','@daily':'0 0 * * *','@weekly':'0 0 * * 0','@monthly':'0 0 1 * *','@yearly':'0 0 1 1 *'}
  const parts=(short[expression.trim()]||expression).trim().split(/\s+/)
  if(parts.length!==5)throw Error('Cron perlu lima bagian: menit jam tanggal bulan hari.')
  const minute=cronField(parts[0],0,59),hour=cronField(parts[1],0,23),date=cronField(parts[2],1,31),month=cronField(parts[3],1,12,months),day=new Set([...cronField(parts[4],0,7,days)].map(n=>n%7))
  // When both the date and the weekday are limited, cron runs on either one.
  const either=!parts[2].startsWith('*')&&!parts[4].startsWith('*'),out=[]
  const at=new Date(from.getFullYear(),from.getMonth(),from.getDate())
  for(let i=0;i<366*9&&out.length<count;i++,at.setDate(at.getDate()+1)){
    if(!month.has(at.getMonth()+1)||!(either?date.has(at.getDate())||day.has(at.getDay()):date.has(at.getDate())&&day.has(at.getDay())))continue
    for(const h of [...hour].sort((a,b)=>a-b))for(const m of [...minute].sort((a,b)=>a-b)){
      const time=new Date(at.getFullYear(),at.getMonth(),at.getDate(),h,m)
      if(time>from&&out.length<count)out.push(time)
    }
  }
  return out
}

// ---- numbers in words -------------------------------------------------------------------------
const ones=['','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan','sepuluh','sebelas']
function words(n){
  if(n===0)return 'nol'
  const say=x=>x<12?ones[x]:x<20?ones[x-10]+' belas':x<100?ones[Math.floor(x/10)]+' puluh '+say(x%10):x<200?'seratus '+say(x-100):x<1000?ones[Math.floor(x/100)]+' ratus '+say(x%100):x<2000?'seribu '+say(x-1000):
    [[1e12,'triliun'],[1e9,'miliar'],[1e6,'juta'],[1e3,'ribu']].filter(([size])=>x>=size).slice(0,1).map(([size,name])=>say(Math.floor(x/size))+' '+name+' '+say(x%size))[0]
  return say(n).replace(/\s+/g,' ').trim()
}

// ---- units ------------------------------------------------------------------------------------
const units={
  panjang:{mm:0.001,cm:0.01,m:1,km:1000,inch:0.0254,ft:0.3048,yard:0.9144,mil:1609.344},
  berat:{mg:1e-6,g:0.001,ons:0.1,kg:1,kuintal:100,ton:1000,oz:0.028349523125,lb:0.45359237},
  luas:{cm2:1e-4,m2:1,are:100,ha:10000,km2:1e6,ft2:0.09290304},
  volume:{ml:0.001,cc:0.001,l:1,m3:1000,galon:3.785411784},
  waktu:{detik:1,menit:60,jam:3600,hari:86400,minggu:604800},
  kecepatan:{'m/s':1,'km/jam':1/3.6,mph:0.44704,knot:1852/3600},
  tekanan:{pa:1,kpa:1000,bar:1e5,psi:6894.757293168,atm:101325},
  energi:{j:1,kj:1000,kal:4.184,kkal:4184,kwh:3.6e6},
  data:{b:1,kb:1000,mb:1e6,gb:1e9,tb:1e12,kib:1024,mib:1048576,gib:1073741824}
}
const heat={c:[x=>x,x=>x],f:[x=>(x-32)/1.8,x=>x*1.8+32],k:[x=>x-273.15,x=>x+273.15]}
// People and models write units in full: “kilometer”, “fahrenheit”, “meter persegi”.
const spelled=[['mm','milimeter millimeter'],['cm','sentimeter senti centimeter'],['m','meter metre'],['km','kilometer'],['inch','in inci inches'],['ft','feet foot kaki'],['yard','yd yards'],['mil','mile miles mi'],
  ['mg','miligram'],['g','gr gram'],['ons','hg'],['kg','kilogram kilo'],['kuintal','kwintal'],['oz','ounce ounces'],['lb','lbs pon pound pounds'],
  ['cm2','sentimeter2'],['m2','meter2'],['km2','kilometer2'],['ft2','kaki2 feet2'],['are','ares'],['ha','hektar hektare hectare'],['ml','mililiter'],['l','liter litre lt'],['m3','meter3 kubik'],['cc','cm3'],['galon','gallon gallons'],
  ['detik','dtk sekon second seconds s'],['menit','mnt minute minutes'],['jam','hour hours'],['hari','day days'],['minggu','pekan week weeks'],['km/jam','km/h kmh kph kilometer/jam'],['m/s','meter/detik m/detik'],['knot','knots kn'],
  ['pa','pascal'],['kpa','kilopascal'],['j','joule'],['kj','kilojoule'],['kal','kalori cal'],['kkal','kilokalori kcal'],['b','byte bytes'],['kb','kilobyte'],['mb','megabyte'],['gb','gigabyte'],['tb','terabyte'],
  ['c','celcius celsius selsius'],['f','fahrenheit'],['k','kelvin']]
const aliases=new Map(spelled.flatMap(([unit,names])=>names.split(' ').map(name=>[name,unit])))
function unitName(text){
  const name=String(text).trim().toLowerCase().replace(/²/g,'2').replace(/³/g,'3').replace(/^(?:°|derajat\s+)\s*/,'').replace(/\s+persegi$/,'2').replace(/\s+kubik$/,'3').replace(/\s+per\s+/,'/')
  return aliases.get(name)||name
}
const isoDate=text=>{
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(text),date=m&&new Date(Date.UTC(+m[1],+m[2]-1,+m[3]))
  if(!date||date.toISOString().slice(0,10)!==text)throw Error('Tulis tanggal seperti 2026-12-31.')
  return date
}
const longDate=date=>date.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})

module.exports=({locate,readText})=>{
  async function table(folder,name){
    const file=await locate(folder,name)
    let rows
    if(/\.xlsx$/i.test(file.rel)){
      if((await fs.stat(file.full)).size>3_000_000)throw Error('File Excel dibatasi 3 MB.')
      const book=new (require('exceljs').Workbook)()
      await book.xlsx.readFile(file.full).catch(()=>{throw Error('File Excel ini tidak dapat dibaca.')})
      rows=[]
      book.worksheets[0]?.eachRow(row=>{if(rows.length<=20000)rows.push(Array.from({length:Math.min(row.cellCount,200)},(_,i)=>plain(row.getCell(i+1).value)))})
      rows=rows.filter(row=>row.some(cell=>cell!==''))
    }else if(/\.(?:csv|tsv|txt)$/i.test(file.rel))rows=parseCsv(await readText(file.full))
    else throw Error('Pakai file .csv atau .xlsx dengan judul kolom di baris pertama.')
    if(rows.length<2)throw Error('Tabel perlu baris judul dan minimal satu baris data.')
    const head=rows[0].map((name,i)=>String(name).trim()||'Kolom '+(i+1)),body=rows.slice(1)
    const column=i=>body.map(row=>row[i]??'')
    const isNumber=i=>{const filled=column(i).filter(v=>v!=='');return filled.length>0&&filled.filter(v=>!Number.isNaN(numeric(v))).length>=filled.length*0.8}
    return {rel:file.rel,head,body,column,isNumber}
  }
  const counter=/^(?:no\.?|nomor|nis|nisn|nip|nik|absen|no\.? absen|id|telepon|hp)$/i
  // Names of students are shown to the person only. A model gets row numbers instead.
  const label=(data,ctx)=>{
    const at=data.head.findIndex((name,i)=>/nama|siswa|murid|peserta|mahasiswa/i.test(name)&&!data.isNumber(i))
    const open=!['model','mcp'].includes(ctx.source)
    return i=>open&&at>=0&&data.body[i][at]?String(data.body[i][at]).slice(0,60):'Baris '+(i+2)
  }
  return {
    async 'guru.nilai'({path,kkm=75,kolom},ctx){
      const data=await table(ctx.folder,path),name=label(data,ctx)
      const picked=data.head.map((title,i)=>({title,i})).filter(({title,i})=>kolom?title.toLowerCase()===kolom.trim().toLowerCase():data.isNumber(i)&&!counter.test(title))
      if(!picked.length)throw Error(kolom?'Kolom “'+kolom+'” tidak ada. Pilihan: '+data.head.join(', ')+'.':'Tidak ada kolom nilai berupa angka.')
      const out=[data.rel+' · '+data.body.length+' siswa · KKM '+fmt(kkm)]
      for(const {title,i} of picked.slice(0,20)){
        const scores=data.column(i).map(numeric).filter(v=>!Number.isNaN(v))
        if(!scores.length)throw Error('Kolom “'+title+'” tidak berisi angka.')
        const pass=scores.filter(v=>v>=kkm).length,empty=data.body.length-scores.length
        out.push('',title,'  Rata-rata '+fmt(mean(scores))+' · median '+fmt(median(scores))+' · simpangan baku '+fmt(deviation(scores)),'  Terendah '+fmt(Math.min(...scores))+' · tertinggi '+fmt(Math.max(...scores)),'  Tuntas '+pass+' dari '+scores.length+' ('+fmt(100*pass/scores.length,1)+'%)'+(empty?' · '+empty+' nilai kosong':''))
      }
      const averages=data.body.map((row,i)=>({i,list:picked.map(col=>numeric(row[col.i])).filter(v=>!Number.isNaN(v))})).filter(row=>row.list.length).map(row=>({i:row.i,score:mean(row.list)}))
      const low=averages.filter(row=>row.score<kkm).sort((a,b)=>a.score-b.score),top=[...averages].sort((a,b)=>b.score-a.score).slice(0,5)
      out.push('','Rata-rata tertinggi: '+top.map(row=>name(row.i)+' '+fmt(row.score)).join(', '),'Perlu remedial ('+low.length+'): '+(low.slice(0,60).map(row=>name(row.i)+' '+fmt(row.score)).join(', ')||'tidak ada')+(low.length>60?', …':''))
      return out.join('\n')
    },
    async 'guru.soal'({path,kunci},ctx){
      const data=await table(ctx.folder,path)
      let cols=data.head.map((title,i)=>({title,i}))
      const key=kunci?.toUpperCase().replace(/[^A-E]/g,'')
      cols=cols.filter(({title,i})=>!counter.test(title)&&!/^(?:nama|siswa|murid|peserta|mahasiswa)\b/i.test(title)&&(key?data.column(i).filter(v=>v!=='').every(v=>/^[A-E]$/i.test(String(v))):data.column(i).every(v=>/^[01]?$/.test(String(v).trim()))))
      if(cols.length<2||key&&cols.length!==key.length)throw Error(key?'Jumlah kunci ('+key.length+') tidak sama dengan kolom jawaban ('+cols.length+').':'Isi tiap kolom soal dengan 1 untuk benar dan 0 untuk salah, atau isi kunci jawaban A sampai E.')
      const marks=data.body.map(row=>cols.map(({i},n)=>key?+(String(row[i]??'').trim().toUpperCase()===key[n]):Number(row[i])||0))
      if(marks.length<4)throw Error('Analisis soal perlu minimal 4 siswa.')
      const totals=marks.map(sum),order=marks.map((_,i)=>i).sort((a,b)=>totals[b]-totals[a]),size=Math.max(1,Math.round(marks.length*0.27))
      const top=order.slice(0,size),bottom=order.slice(-size)
      const rows=cols.map(({title},n)=>{
        const p=mean(marks.map(row=>row[n])),d=mean(top.map(i=>marks[i][n]))-mean(bottom.map(i=>marks[i][n]))
        return {p,text:title+' · kesukaran '+fmt(p)+' ('+(p>0.7?'mudah':p<0.3?'sukar':'sedang')+') · daya beda '+fmt(d)+' ('+(d>=0.4?'baik':d>=0.3?'cukup':d>=0.2?'perlu diperbaiki':'ganti atau tulis ulang')+')'}
      })
      const spread=mean(totals.map(t=>(t-mean(totals))**2)),k=cols.length,kr=spread?k/(k-1)*(1-sum(rows.map(r=>r.p*(1-r.p)))/spread):null
      return data.rel+' · '+marks.length+' siswa, '+k+' soal\n'+rows.map(r=>r.text).join('\n')+'\n\nReliabilitas KR-20: '+(kr===null?'tidak dapat dihitung karena semua skor sama':fmt(kr)+(kr>=0.7?' (cukup andal)':' (rendah)'))+'\nKelompok atas dan bawah masing-masing '+size+' siswa.'+(marks.length<30?' Siswanya kurang dari 30, jadi anggap hasil ini perkiraan.':'')
    },
    async 'guru.kelompok'({path,nama,jumlah},ctx){
      let names=(nama||[]).map(v=>v.trim()).filter(Boolean)
      if(path){const data=await table(ctx.folder,path),name=label(data,ctx);names=data.body.map((_,i)=>name(i))}
      if(names.length<2||jumlah>names.length)throw Error('Berikan daftar nama yang jumlahnya tidak kurang dari jumlah kelompok.')
      for(let i=names.length-1;i>0;i--){const j=randomInt(i+1);[names[i],names[j]]=[names[j],names[i]]}
      const groups=Array.from({length:jumlah},()=>[])
      names.forEach((name,i)=>groups[i%jumlah].push(name))
      return names.length+' orang, '+jumlah+' kelompok, diacak\n'+groups.map((g,i)=>'Kelompok '+(i+1)+': '+g.join(', ')).join('\n')
    },
    async 'data.ringkas'({path},ctx){
      const data=await table(ctx.folder,path),same=data.body.length-new Set(data.body.map(row=>JSON.stringify(row))).size
      return data.rel+' · '+fmt(data.body.length)+' baris, '+data.head.length+' kolom · '+same+' baris kembar\n'+data.head.slice(0,60).map((title,i)=>{
        const all=data.column(i),filled=all.filter(v=>v!==''),blank=all.length-filled.length,gap=blank?' · '+blank+' kosong':''
        if(!data.isNumber(i)||counter.test(title))return '- '+title+': teks, '+new Set(filled.map(String)).size+' nilai berbeda'+gap
        const values=filled.map(numeric).filter(v=>!Number.isNaN(v)).sort((a,b)=>a-b),q=p=>values[Math.min(values.length-1,Math.floor(p*values.length))],range=q(0.75)-q(0.25)
        const far=values.filter(v=>v<q(0.25)-1.5*range||v>q(0.75)+1.5*range).length
        return '- '+title+': jumlah '+fmt(sum(values))+' · rata-rata '+fmt(mean(values))+' · median '+fmt(median(values))+' · '+fmt(values[0])+' sampai '+fmt(values.at(-1))+(far?' · '+far+' nilai pencilan':'')+(filled.length-values.length?' · '+(filled.length-values.length)+' bukan angka':'')+gap
      }).join('\n')
    },
    async 'data.banding'({lama,baru,kunci},ctx){
      const a=await table(ctx.folder,lama),b=await table(ctx.folder,baru)
      const at=(data,name)=>data.head.findIndex(title=>title.toLowerCase()===name.trim().toLowerCase())
      const unique=(data,i)=>i>=0&&data.column(i).every(v=>String(v)!=='')&&new Set(data.column(i).map(String)).size===data.body.length
      const key=kunci||a.head.find((title,i)=>unique(a,i)&&unique(b,at(b,title)))
      if(!key)throw Error('Tidak ada kolom yang isinya unik di kedua tabel. Sebutkan kolom kuncinya. Pilihan: '+a.head.slice(0,30).join(', ')+'.')
      const ka=at(a,key),kb=at(b,key)
      if(ka<0||kb<0)throw Error('Kolom “'+key+'” harus ada di kedua tabel.')
      const index=(data,i)=>{const map=new Map();let twice=0;for(const [n,row] of data.body.entries()){const id=String(row[i]??'').trim().toLowerCase();if(map.has(id))twice++;else map.set(id,n)}return {map,twice}}
      const old=index(a,ka),now=index(b,kb)
      const shared=a.head.map((title,i)=>({title,i,j:at(b,title)})).filter(c=>c.j>=0&&c.i!==ka)
      const same=(x,y)=>{x=String(x??'').trim();y=String(y??'').trim();if(x===y)return true;const p=numeric(x),q=numeric(y);return !Number.isNaN(p)&&p===q&&!/^0\d|^\+/.test(x+y)}
      // Keys and words can name people, so a model gets row numbers and changed numbers only.
      const open=!['model','mcp'].includes(ctx.source),name=n=>open?String(b.body[n][kb]).slice(0,60)+' (baris '+(n+2)+')':'Baris '+(n+2)
      const value=v=>{const text=String(v??'').trim();return text===''?'(kosong)':open||!Number.isNaN(numeric(text))&&text.length<16?text.slice(0,60):'(teks)'}
      const added=[],gone=[],changed=[],columns=new Map()
      for(const [id,n] of now.map){
        if(!old.map.has(id)){added.push(n);continue}
        const before=a.body[old.map.get(id)],after=b.body[n],cells=shared.filter(c=>!same(before[c.i],after[c.j]))
        if(cells.length)changed.push([n,cells.map(c=>c.title+': '+value(before[c.i])+' → '+value(after[c.j]))])
        for(const c of cells)columns.set(c.title,(columns.get(c.title)||0)+1)
      }
      for(const [id,n] of old.map)if(!now.map.has(id))gone.push(n)
      const few=(list,show)=>list.slice(0,15).map(show).join(', ')+(list.length>15?', …':'')
      const only=(x,y)=>x.head.filter(title=>at(y,title)<0)
      return a.rel+' → '+b.rel+' · kunci '+key+'\n'+fmt(a.body.length)+' → '+fmt(b.body.length)+' baris · '+added.length+' baru, '+gone.length+' hilang, '+changed.length+' berubah'
        +(only(a,b).length?'\nKolom hilang: '+only(a,b).slice(0,20).join(', '):'')+(only(b,a).length?'\nKolom baru: '+only(b,a).slice(0,20).join(', '):'')
        +(old.twice+now.twice?'\nPeringatan: '+old.twice+' kunci kembar di tabel lama dan '+now.twice+' di tabel baru. Hanya yang pertama dibandingkan.':'')
        +(added.length?'\nBaru: '+few(added,name):'')+(gone.length?'\nHilang: '+few(gone,n=>open?String(a.body[n][ka]).slice(0,60):'baris '+(n+2)+' di tabel lama'):'')
        +(columns.size?'\nKolom yang berubah: '+[...columns].sort((x,y)=>y[1]-x[1]).slice(0,20).map(([title,n])=>title+' ('+n+')').join(', '):'')
        +changed.slice(0,25).map(([n,cells])=>'\n- '+name(n)+': '+cells.slice(0,6).join('; ')+(cells.length>6?'; …':'')).join('')+(changed.length>25?'\n… '+(changed.length-25)+' baris berubah lagi':'')
        +(added.length+gone.length+changed.length?'':'\nIsinya sama.')
    },
    async 'it.subnet'({cidr}){
      const m=/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr.trim()),parts=m?.slice(1,5).map(Number),bits=Number(m?.[5])
      if(!m||parts.some(n=>n>255)||bits>32)throw Error('Tulis alamat seperti 192.168.1.10/26.')
      const address=parts.reduce((n,part)=>n*256+part,0),size=2**(32-bits),network=Math.floor(address/size)*size,last=network+size-1
      const show=n=>[24,16,8,0].map(shift=>Math.floor(n/2**shift)%256).join('.')
      const hosts=bits>=31?size:size-2
      return cidr.trim()+'\nNetwork: '+show(network)+'/'+bits+'\nNetmask: '+show(2**32-size)+'\nWildcard: '+show(size-1)+(bits<31?'\nBroadcast: '+show(last):'')+'\nHost: '+(bits>=31?show(network)+' sampai '+show(last):show(network+1)+' sampai '+show(last-1))+' ('+fmt(hosts)+' alamat)'
    },
    async 'it.cron'({jadwal},ctx){
      const next=cronNext(jadwal,ctx.now||new Date())
      return jadwal.trim()+'\n'+(next.length?'Jalan berikutnya, menurut jam laptop ini:\n'+next.map(d=>'- '+d.toLocaleString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'})).join('\n'):'Jadwal ini tidak pernah jalan dalam 9 tahun ke depan.')
    },
    async 'it.regex'({pola,teks,flag=''}){
      if(!/^[imsu]{0,4}$/.test(flag))throw Error('Flag yang didukung: i, m, s, u.')
      let rows
      // A separate context with a time limit stops patterns that would run forever.
      try{rows=JSON.parse(vm.runInNewContext('JSON.stringify([...t.matchAll(new RegExp(p,f))].slice(0,50).map(m=>({at:m.index,text:m[0],groups:m.slice(1)})))',{p:pola,f:'g'+[...new Set(flag)].join(''),t:teks},{timeout:300}))}
      catch(error){throw Error(error.code==='ERR_SCRIPT_EXECUTION_TIMEOUT'?'Pola ini terlalu lambat dan dihentikan. Hindari pengulangan bertumpuk seperti (a+)+.':'Pola regex tidak valid: '+String(error.message).slice(0,200))}
      return rows.length?rows.length+(rows.length===50?' atau lebih':'')+' cocok\n'+rows.map(r=>'- posisi '+r.at+': '+JSON.stringify(r.text.slice(0,200))+(r.groups.length?' · grup '+r.groups.map(g=>JSON.stringify(g??null)).join(', '):'')).join('\n'):'Tidak ada yang cocok.'
    },
    async 'it.ubah'({aksi,teks=''}){
      if(aksi==='uuid')return randomUUID()
      if(!teks)throw Error("'teks' wajib diisi.")
      if(aksi==='base64')return Buffer.from(teks).toString('base64')
      if(aksi==='dari-base64'){
        const data=Buffer.from(teks.trim(),'base64'),text=data.toString('utf8')
        if(!/^[\w+/=\s-]+$/.test(teks)||!data.length||!Buffer.from(text).equals(data))throw Error('Ini bukan teks Base64 yang valid.')
        return text
      }
      if(aksi==='url')return encodeURIComponent(teks)
      if(aksi==='dari-url')try{return decodeURIComponent(teks.replace(/\+/g,' '))}catch{throw Error('Teks URL ini tidak valid.')}
      if(aksi==='sha256')return createHash('sha256').update(teks).digest('hex')
      if(aksi==='json')try{return JSON.stringify(JSON.parse(teks),null,2)}catch(error){throw Error('JSON tidak valid: '+error.message.slice(0,200))}
      const n=Number(teks.trim()),date=new Date(/^\d{9,13}$/.test(teks.trim())?n<1e11?n*1000:n:teks.trim())
      if(Number.isNaN(date.getTime()))throw Error('Tulis Unix timestamp atau tanggal seperti 2026-12-31T08:00:00Z.')
      return 'Unix: '+Math.floor(date/1000)+'\nUTC: '+date.toISOString()+'\nJam laptop: '+date.toLocaleString('id-ID',{dateStyle:'full',timeStyle:'medium'})
    },
    async 'it.log'({path},ctx){
      const file=await locate(ctx.folder,path),lines=(await readText(file.full)).split(/\r?\n/).filter(line=>line.trim())
      const kinds=[['Error',/\b(?:error|err|fatal|critical|exception|panic)\b/i],['Peringatan',/\bwarn(?:ing)?\b/i]],groups=new Map(),count={}
      for(const [i,line] of lines.entries()){
        const kind=kinds.find(([,rule])=>rule.test(line.slice(0,2000)))?.[0]
        if(!kind)continue
        count[kind]=(count[kind]||0)+1
        // Times, numbers and ids differ in every line, so equal messages are counted without them.
        const key=kind+' '+line.slice(0,400).replace(/\b[\da-f]{8,}(?:-[\da-f]{4,})*\b/gi,'#').replace(/\d+/g,'#')
        const row=groups.get(key)||{kind,n:0,first:i+1,text:cleanLine(line.trim().slice(0,220))}
        row.n++;row.last=i+1
        groups.set(key,row)
      }
      const rows=[...groups.values()].sort((a,b)=>(a.kind==='Error'?0:1)-(b.kind==='Error'?0:1)||b.n-a.n)
      return file.rel+' · '+fmt(lines.length)+' baris · '+(count.Error||0)+' error, '+(count.Peringatan||0)+' peringatan'+(rows.length?'\n'+rows.slice(0,15).map(r=>'- '+r.kind+' '+r.n+'x (baris '+r.first+(r.last!==r.first?' sampai '+r.last:'')+'): '+r.text).join('\n'):'')
    },
    async 'uang.cicilan'({pokok,bunga,bulan,jenis='anuitas'}){
      const rate=bunga/1200
      const pay=jenis==='flat'?pokok/bulan+pokok*rate:rate?pokok*rate/(1-(1+rate)**-bulan):pokok/bulan
      let left=pokok
      const rows=Array.from({length:bulan},()=>{const interest=jenis==='flat'?pokok*rate:left*rate,main=pay-interest;left=Math.max(0,left-main);return {interest,main,left}})
      const shown=[...new Set([0,1,2,bulan-1])].filter(i=>i>=0&&i<bulan)
      return 'Pinjaman '+rupiah(pokok)+' · bunga '+fmt(bunga)+'% per tahun ('+jenis+') · '+bulan+' bulan\nCicilan per bulan: '+rupiah(pay)+'\nTotal bunga: '+rupiah(pay*bulan-pokok)+'\nTotal dibayar: '+rupiah(pay*bulan)+'\n\n'+shown.map(i=>'Bulan '+(i+1)+': pokok '+rupiah(rows[i].main)+', bunga '+rupiah(rows[i].interest)+', sisa '+rupiah(rows[i].left)).join('\n')+'\n\nBelum termasuk biaya admin, asuransi, atau denda.'
    },
    async 'uang.harga'({modal,margin,jual,biaya}){
      if((margin===undefined)===(jual===undefined))throw Error("Isi salah satu: 'margin' dalam persen atau 'jual'.")
      const price=jual??modal/(1-margin/100),profit=price-modal
      if(!(price>0))throw Error('Harga jual harus lebih dari nol.')
      return 'Modal '+rupiah(modal)+' · harga jual '+rupiah(price)+'\nLaba per unit: '+rupiah(profit)+'\nMargin (dari harga jual): '+fmt(100*profit/price)+'%'+(modal?'\nMarkup (dari modal): '+fmt(100*profit/modal)+'%':'')+(biaya!==undefined?profit>0?'\nBalik modal: '+fmt(Math.ceil(biaya/profit-1e-9),0)+' unit untuk menutup biaya tetap '+rupiah(biaya):'\nTidak bisa balik modal karena tidak ada laba per unit.':'')
    },
    async 'uang.terbilang'({angka}){const text=words(angka);return rupiah(angka)+'\n'+text[0].toUpperCase()+text.slice(1)+' rupiah'},
    async 'kantor.tanggal'({dari,sampai,hari,libur=[]}){
      if((sampai===undefined)===(hari===undefined))throw Error("Isi salah satu: 'sampai' atau 'hari' kerja.")
      const start=isoDate(dari),off=new Set(libur.map(text=>isoDate(text).toISOString().slice(0,10))),day=86400000
      const works=date=>![0,6].includes(date.getUTCDay())&&!off.has(date.toISOString().slice(0,10))
      const note='\nHari kerja Senin sampai Jumat'+(off.size?', tanpa '+off.size+' tanggal libur yang kamu sebut.':'. Libur nasional belum dikurangi, sebutkan tanggalnya bila perlu.')
      if(hari!==undefined){
        let at=start,left=hari
        while(left>0){at=new Date(+at+day);if(works(at))left--}
        return hari+' hari kerja setelah '+longDate(start)+'\nJatuh pada '+longDate(at)+note
      }
      const end=isoDate(sampai),total=Math.round((end-start)/day)
      if(total<0||total>36600)throw Error('Tanggal akhir harus setelah tanggal awal, paling jauh 100 tahun.')
      let count=0
      for(let i=0;i<=total;i++)if(works(new Date(+start+i*day)))count++
      return longDate(start)+' sampai '+longDate(end)+'\nSelisih '+fmt(total)+' hari ('+fmt(Math.floor(total/7))+' minggu '+total%7+' hari)\nHari kerja: '+fmt(count)+', termasuk tanggal awal dan akhir'+note
    },
    async 'ukur.ubah'({nilai,dari,ke}){
      const from=unitName(dari),to=unitName(ke)
      let value
      if(heat[from]&&heat[to])value=heat[to][1](heat[from][0](nilai))
      else{
        const group=Object.values(units).find(set=>Object.hasOwn(set,from)&&Object.hasOwn(set,to))
        if(!group)throw Error('Satuan tidak cocok atau belum didukung. Pilihan: '+Object.entries(units).map(([name,set])=>name+' ('+Object.keys(set).join(', ')+')').join('; ')+'; suhu (c, f, k).')
        value=nilai*group[from]/group[to]
      }
      return fmt(nilai,10)+' '+dari.trim()+' = '+Number(value.toPrecision(10)).toLocaleString('id-ID',{maximumSignificantDigits:10})+' '+ke.trim()
    },
    async 'riset.sampel'({populasi,galat=5,yakin=95}){
      const z={90:1.644854,95:1.959964,99:2.575829}[yakin],e=galat/100
      if(!z)throw Error('Tingkat keyakinan yang didukung: 90, 95, atau 99.')
      const base=z*z*0.25/(e*e),up=n=>Math.ceil(n-1e-9)
      return 'Galat '+fmt(galat)+'% · keyakinan '+yakin+'%\nCochran'+(populasi?' dengan koreksi populasi '+fmt(populasi)+': '+fmt(up(base/(1+(base-1)/populasi)))+' responden\nSlovin: '+fmt(up(populasi/(1+populasi*e*e)))+' responden (tidak memakai tingkat keyakinan)':', populasi tidak diketahui: '+fmt(up(base))+' responden')+'\n\nAngka ini untuk memperkirakan proporsi dengan sampel acak. Uji beda atau korelasi perlu analisis daya sendiri.'
    },
    async 'tulis.statistik'({teks,path},ctx){
      const body=path?await readText((await locate(ctx.folder,path)).full):teks
      if(!body?.trim())throw Error("Isi 'teks' atau 'path'.")
      const list=body.match(word)||[],parts=body.split(/(?<=[.!?])\s+|\n\s*\n/).map(text=>({text:text.trim().replace(/\s+/g,' '),n:(text.match(word)||[]).length})).filter(s=>s.n)
      if(!list.length)throw Error('Tidak ada kata di teks ini.')
      const stop=new Set('yang dan di ke dari untuk dengan pada adalah itu ini atau juga dalam akan tidak the and of to in is a for on with that as it'.split(' ')),often=new Map()
      for(const item of list){const key=item.toLowerCase();if(key.length>2&&!stop.has(key))often.set(key,(often.get(key)||0)+1)}
      const longest=parts.reduce((a,b)=>b.n>a.n?b:a)
      return fmt(list.length)+' kata · '+fmt(body.replace(/\s/g,'').length)+' karakter tanpa spasi · '+parts.length+' kalimat · '+body.split(/\n\s*\n/).filter(p=>p.trim()).length+' paragraf\nWaktu baca sekitar '+Math.max(1,Math.round(list.length/200))+' menit\nRata-rata '+fmt(list.length/parts.length,1)+' kata per kalimat\nKalimat terpanjang ('+longest.n+' kata): '+cleanLine(longest.text.slice(0,240))+'\nKata tersering: '+[...often].filter(([,n])=>n>1).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([w,n])=>w+' '+n+'x').join(', ')
    }
  }
}
const money=text=>{const m=/^(?:rp\.?\s*)?([\d.,]+)\s*(ribu|rb|juta|jt|miliar|m)?$/i.exec(text.trim());if(!m)return NaN;const n=m[2]?Number(m[1].replace(',','.')):Number(m[1].replace(/[.,](?=\d{3}\b)/g,'').replace(',','.'));return Math.round(n*({ribu:1e3,rb:1e3,juta:1e6,jt:1e6,miliar:1e9,m:1e9}[m[2]?.toLowerCase()]||1))}
const decimal=text=>Number(text.replace(',','.'))
const unquote=text=>text.trim().replace(/^["“]([\s\S]*)["”]$/,'$1')
const amount='((?:rp\\.?\\s*)?[\\d.,]+\\s*(?:ribu|rb|juta|jt|miliar|m)?)'
const fitting=(from,to)=>!!(heat[from]&&heat[to])||Object.values(units).some(set=>Object.hasOwn(set,from)&&Object.hasOwn(set,to))
function parse(text,line){
  const tableFile='("[^"\\n]+\\.(?:csv|xlsx)"|\\S+\\.(?:csv|xlsx))'
  const is=(source,value=line)=>new RegExp('^'+source+'$','i').exec(value)
  let m
  if((m=is('(?:rekap|analisis) nilai '+tableFile+'(?: kkm (\\d{1,3}(?:[.,]\\d+)?))?')))return {id:'guru.nilai',args:{path:unquote(m[1]),...(m[2]?{kkm:decimal(m[2])}:{})}}
  if((m=is('analisis (?:butir )?soal '+tableFile+'(?: kunci ([a-e][a-e, ]*))?')))return {id:'guru.soal',args:{path:unquote(m[1]),...(m[2]?{kunci:m[2].toUpperCase()}:{})}}
  if((m=is('bagi (\\d{1,3}) kelompok(?: dari)? '+tableFile))&&+m[1])return {id:'guru.kelompok',args:{jumlah:+m[1],path:unquote(m[2])}}
  if((m=is('bagi (\\d{1,3}) kelompok: ([^\\n]{3,8000})'))&&+m[1])return {id:'guru.kelompok',args:{jumlah:+m[1],nama:m[2].split(',').map(s=>s.trim()).filter(Boolean).slice(0,200)}}
  if((m=is('ringkas (?:data|tabel) '+tableFile)))return {id:'data.ringkas',args:{path:unquote(m[1])}}
  if((m=is('(?:hitung|cek) subnet (\\d[\\d.]+/\\d{1,2})')))return {id:'it.subnet',args:{cidr:m[1]}}
  if((m=is('(?:cek|jelaskan) (?:cron|jadwal cron) (@\\w+|\\S+(?: \\S+){4})',text)))return {id:'it.cron',args:{jadwal:m[1]}}
  if((m=/^(?:uji|tes|cek) regex \/(.+)\/([imsu]{0,4}) (?:di|pada|ke)(?: teks)?:? ([\s\S]+)$/i.exec(text)))return {id:'it.regex',args:{pola:m[1],...(m[2]?{flag:m[2].toLowerCase()}:{}),teks:m[3]}}
  if((m=/^(encode|decode) (base64|url):? ([\s\S]+)$/i.exec(text)))return {id:'it.ubah',args:{aksi:(m[1].toLowerCase()==='decode'?'dari-':'')+m[2].toLowerCase(),teks:m[3]}}
  if((m=/^(?:hash )?sha256:? ([\s\S]+)$/i.exec(text)))return {id:'it.ubah',args:{aksi:'sha256',teks:m[1]}}
  if((m=/^rapikan json:? ([[{][\s\S]+)$/i.exec(text)))return {id:'it.ubah',args:{aksi:'json',teks:m[1]}}
  if((m=is('(?:ubah|cek) timestamp (\\S{8,40})',text)))return {id:'it.ubah',args:{aksi:'waktu',teks:m[1]}}
  if(is('buat uuid'))return {id:'it.ubah',args:{aksi:'uuid'}}
  if((m=is('(?:ringkas|cek) log ("[^"\\n]+"|\\S+\\.(?:log|txt))',text)))return {id:'it.log',args:{path:unquote(m[1])}}
  if((m=is('hitung cicilan '+amount+' bunga (\\d{1,3}(?:[.,]\\d+)?)%(?: per tahun)? (\\d{1,3}) bulan(?: (flat|anuitas))?'))&&money(m[1])>0&&+m[3])return {id:'uang.cicilan',args:{pokok:money(m[1]),bunga:decimal(m[2]),bulan:+m[3],...(m[4]?{jenis:m[4].toLowerCase()}:{})}}
  if((m=is('hitung harga jual modal '+amount+' margin (\\d{1,2}(?:[.,]\\d+)?)%'))&&money(m[1])>=0)return {id:'uang.harga',args:{modal:money(m[1]),margin:decimal(m[2])}}
  if((m=is('terbilang '+amount))&&money(m[1])>=0)return {id:'uang.terbilang',args:{angka:money(m[1])}}
  if((m=is('hitung hari kerja (\\d{4}-\\d{2}-\\d{2}) sampai (\\d{4}-\\d{2}-\\d{2})')))return {id:'kantor.tanggal',args:{dari:m[1],sampai:m[2]}}
  if((m=is('(\\d{1,4}) hari kerja setelah (\\d{4}-\\d{2}-\\d{2})'))&&+m[1])return {id:'kantor.tanggal',args:{dari:m[2],hari:+m[1]}}
  if((m=is('(?:konversi|ubah satuan) (-?\\d+(?:[.,]\\d+)?) ?([a-z°/²³23]{1,12}(?: (?:persegi|kubik|per [a-z]{1,9}))?) ke ([a-z°/²³23]{1,12}(?: (?:persegi|kubik|per [a-z]{1,9}))?)')))return {id:'ukur.ubah',args:{nilai:decimal(m[1]),dari:m[2].includes(' ')?unitName(m[2]):m[2],ke:m[3].includes(' ')?unitName(m[3]):m[3]}}
  // “5 mil itu berapa kilometer”, “berapa kg 150 pound”: counted here, only when both units are known and fit together.
  const pair=/^(?:(?:tolong|coba|kalau|kalo)\s+)?(-?\d+(?:[.,]\d+)?)\s*(?:derajat\s+)?([a-z]{1,12})\s+(?:(?:itu|tuh|sama dengan|setara|ada|jadi|jadinya|sama|=)\s+)*berapa\s+(?:derajat\s+)?([a-z]{1,12})(?:\s+(?:ya|sih|dong|kak))*[?.!\s]*$/i.exec(text)
  const turned=!pair&&/^berapa\s+([a-z]{1,12})\s+(?:(?:itu|dari|dalam|untuk)\s+)?(-?\d+(?:[.,]\d+)?)\s*([a-z]{1,12})(?:\s+(?:ya|sih|dong|kak))*[?.!\s]*$/i.exec(text)
  const [much,from,to]=pair?pair.slice(1):turned?[turned[2],turned[3],turned[1]]:[]
  if(much&&unitName(from)!==unitName(to)&&fitting(unitName(from),unitName(to)))return {id:'ukur.ubah',args:{nilai:decimal(much),dari:from.toLowerCase(),ke:to.toLowerCase()}}
  if((m=is('hitung sampel populasi ([\\d.]{1,12})(?: (?:galat|error) (\\d{1,2}(?:[.,]\\d+)?)%)?'))&&+m[1].replace(/\./g,''))return {id:'riset.sampel',args:{populasi:+m[1].replace(/\./g,''),...(m[2]?{galat:decimal(m[2])}:{})}}
  if((m=is('statistik tulisan ("[^"\\n]+"|\\S+\\.(?:md|txt))',text)))return {id:'tulis.statistik',args:{path:unquote(m[1])}}
  if((m=/^statistik tulisan: ?([\s\S]+)$/i.exec(text)))return {id:'tulis.statistik',args:{teks:m[1]}}
}
Object.assign(module.exports,{unitName,parse,numeric,parseCsv,cronNext,words})
