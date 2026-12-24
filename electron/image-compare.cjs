// Compares two PNG screenshots without a browser or network: how much changed, and where.
const zlib=require('node:zlib')
const MAX=25_000_000
const channels={0:1,2:3,3:1,4:2,6:4}
function decode(buf){
  if(buf.length<57||buf.readUInt32BE(0)!==0x89504e47)throw Error('File ini bukan PNG yang utuh.')
  let pos=8,w=0,h=0,type=6,bits=8,palette,clear
  const data=[]
  while(pos+12<=buf.length){
    const size=buf.readUInt32BE(pos),name=buf.toString('latin1',pos+4,pos+8),body=buf.subarray(pos+8,pos+8+size)
    if(body.length!==size)throw Error('File PNG ini terpotong.')
    pos+=12+size
    if(name==='IHDR'){
      w=body.readUInt32BE(0);h=body.readUInt32BE(4);bits=body[8];type=body[9]
      if(!w||!h||w*h>MAX)throw Error('Gambar dibatasi 25 juta piksel.')
      if(!channels[type]||!(bits===8||type===3&&[1,2,4].includes(bits))||body[12])throw Error('Jenis PNG ini belum didukung. Simpan ulang sebagai PNG biasa 8-bit.')
    }else if(name==='PLTE')palette=body
    else if(name==='tRNS')clear=body
    else if(name==='IDAT')data.push(body)
    else if(name==='IEND')break
  }
  if(!w||!data.length||type===3&&!palette)throw Error('File PNG ini tidak lengkap.')
  const stride=Math.ceil(w*channels[type]*bits/8),bpp=Math.max(1,channels[type]*bits>>3)
  // The output size is known, so a crafted file cannot unpack into more.
  let raw
  try{raw=zlib.inflateSync(Buffer.concat(data),{maxOutputLength:h*(stride+1)})}catch{throw Error('Isi PNG ini rusak.')}
  if(raw.length!==h*(stride+1))throw Error('Isi PNG ini rusak.')
  const rgb=Buffer.alloc(w*h*3)
  let prev=Buffer.alloc(stride),line=Buffer.alloc(stride)
  const over=(value,alpha)=>Math.round(value*alpha/255+255-alpha)
  for(let y=0;y<h;y++){
    const at=y*(stride+1),filter=raw[at]
    if(filter>4)throw Error('Isi PNG ini rusak.')
    for(let i=0;i<stride;i++){
      const a=i>=bpp?line[i-bpp]:0,b=prev[i],c=i>=bpp?prev[i-bpp]:0
      let add=0
      if(filter===1)add=a
      else if(filter===2)add=b
      else if(filter===3)add=a+b>>1
      else if(filter===4){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);add=pa<=pb&&pa<=pc?a:pb<=pc?b:c}
      line[i]=raw[at+1+i]+add&255
    }
    for(let x=0;x<w;x++){
      let r,g,b,alpha=255
      if(type===3){
        const n=bits===8?line[x]:line[x*bits>>3]>>8-bits-(x*bits&7)&(1<<bits)-1
        r=palette[n*3]||0;g=palette[n*3+1]||0;b=palette[n*3+2]||0;alpha=clear&&n<clear.length?clear[n]:255
      }else{
        const i=x*channels[type]
        r=line[i];g=type===2||type===6?line[i+1]:r;b=type===2||type===6?line[i+2]:r
        if(type===4)alpha=line[i+1];else if(type===6)alpha=line[i+3]
      }
      // Transparent pixels are compared as they look on white.
      const o=(y*w+x)*3
      rgb[o]=alpha<255?over(r,alpha):r;rgb[o+1]=alpha<255?over(g,alpha):g;rgb[o+2]=alpha<255?over(b,alpha):b
    }
    ;[prev,line]=[line,prev]
  }
  return {w,h,rgb}
}
const CELL=16
function compare(a,b,limit=16){
  const w=Math.min(a.w,b.w),h=Math.min(a.h,b.h),cols=Math.ceil(w/CELL),rows=Math.ceil(h/CELL),hit=new Uint32Array(cols*rows)
  let changed=0
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*a.w+x)*3,j=(y*b.w+x)*3
    if(Math.abs(a.rgb[i]-b.rgb[j])>limit||Math.abs(a.rgb[i+1]-b.rgb[j+1])>limit||Math.abs(a.rgb[i+2]-b.rgb[j+2])>limit){changed++;hit[(y/CELL|0)*cols+(x/CELL|0)]++}
  }
  // Neighbouring changed cells, one empty cell apart at most, are one area.
  const seen=new Uint8Array(hit.length),areas=[]
  for(let start=0;start<hit.length;start++){
    if(!hit[start]||seen[start])continue
    const queue=[start];seen[start]=1
    let x0=cols,y0=rows,x1=0,y1=0,pixels=0
    while(queue.length){
      const at=queue.pop(),cx=at%cols,cy=at/cols|0
      pixels+=hit[at];x0=Math.min(x0,cx);x1=Math.max(x1,cx);y0=Math.min(y0,cy);y1=Math.max(y1,cy)
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        const nx=cx+dx,ny=cy+dy,next=ny*cols+nx
        if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&hit[next]&&!seen[next]){seen[next]=1;queue.push(next)}
      }
    }
    areas.push({x:x0*CELL,y:y0*CELL,w:Math.min(w,(x1+1)*CELL)-x0*CELL,h:Math.min(h,(y1+1)*CELL)-y0*CELL,pixels})
  }
  return {w,h,changed,total:w*h,areas:areas.sort((p,q)=>q.pixels-p.pixels)}
}
module.exports={decode,compare}
