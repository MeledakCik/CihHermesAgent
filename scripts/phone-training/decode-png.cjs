// Small PNG reader (8-bit RGB/RGBA, not interlaced), so the stand-in can hand out rows of a real screenshot.
const zlib=require('node:zlib')
function decodePng(buf){
  let pos=8,w=0,h=0,type=6;const data=[]
  while(pos<buf.length){const len=buf.readUInt32BE(pos),name=buf.toString('latin1',pos+4,pos+8),body=buf.subarray(pos+8,pos+8+len);pos+=12+len
    if(name==='IHDR'){w=body.readUInt32BE(0);h=body.readUInt32BE(4);type=body[9];if(body[8]!==8||body[12])throw Error('unsupported png')}else if(name==='IDAT')data.push(body);else if(name==='IEND')break}
  const bpp=type===6?4:3,raw=zlib.inflateSync(Buffer.concat(data)),stride=w*bpp,out=Buffer.alloc(w*h*4),prev=Buffer.alloc(stride),line=Buffer.alloc(stride)
  for(let y=0;y<h;y++){
    const f=raw[y*(stride+1)],src=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1))
    for(let i=0;i<stride;i++){const a=i>=bpp?line[i-bpp]:0,b=prev[i],c=i>=bpp?prev[i-bpp]:0,p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c)
      line[i]=(src[i]+[0,a,b,(a+b)>>1,pa<=pb&&pa<=pc?a:pb<=pc?b:c][f])&255}
    for(let x=0;x<w;x++){out[(y*w+x)*4]=line[x*bpp];out[(y*w+x)*4+1]=line[x*bpp+1];out[(y*w+x)*4+2]=line[x*bpp+2];out[(y*w+x)*4+3]=bpp===4?line[x*bpp+3]:255}
    line.copy(prev)
  }
  return {w,h,rgba:out}
}
module.exports={decodePng}
