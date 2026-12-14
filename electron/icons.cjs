function decode(bytes){
  if(!(bytes instanceof Uint8Array)||bytes.length>512000)throw Error('Gunakan potongan ikon PNG.')
  const png=Buffer.from(bytes)
  if(png.length<32||png.subarray(0,8).toString('hex')!=='89504e470d0a1a0a'||[16,20].some(i=>png.readUInt32BE(i)>192||png.readUInt32BE(i)<10))throw Error('Gunakan potongan PNG berukuran 10–192 piksel.')
  const image=require('electron').nativeImage.createFromBuffer(png)
  if(image.isEmpty())throw Error('PNG tidak terbaca.')
  return image
}
// Compare opaque BGRA samples, starting at opposite ends of the color range.
// Never resolve duplicate icons by picking the first screen coordinate.
function search(pixels,w,h,template,tw,th){
  if(w*h>9000000||pixels.length!==w*h*4||tw>w||th>h)return []
  let low=765,high=0,lo,hi
  const points=[]
  for(let y=0;y<th;y++)for(let x=0;x<tw;x++){
    const n=(y*tw+x)*4
    if(template[n+3]<250)continue
    const sum=template[n]+template[n+1]+template[n+2]
    const pt=[(y*w+x)*4,template[n],template[n+1],template[n+2]]
    if(sum<low){low=sum;lo=pt}
    if(sum>high){high=sum;hi=pt}
    points.push(pt)
  }
  if(points.length<60||high-low<100)throw Error('Potongan terlalu seragam. Sertakan tepi ikon.')
  const probes=[lo,hi]
  for(let i=0;i<points.length;i+=Math.ceil(points.length/90))probes.push(points[i])
  const hits=[]
  let budget=30000000
  for(let y=0;y<=h-th;y++)for(let x=0;x<=w-tw;x++){
    const offset=(y*w+x)*4
    let diff=0
    for(let i=0;i<probes.length;i++){
      if(--budget<0)throw Error('Gunakan potongan yang lebih khas.')
      const pt=probes[i],k=offset+pt[0]
      diff+=Math.abs(pixels[k]-pt[1])+Math.abs(pixels[k+1]-pt[2])+Math.abs(pixels[k+2]-pt[3])
      if(diff>(i+1)*36)break
      if(i!==probes.length-1||diff>probes.length*20)continue
      let error=0
      for(const [index,b,g,r] of points){
        if(--budget<0)throw Error('Gunakan potongan yang lebih khas.')
        const j=offset+index
        error+=Math.abs(pixels[j]-b)+Math.abs(pixels[j+1]-g)+Math.abs(pixels[j+2]-r)
        if(error>points.length*21)break
      }
      if(error<=points.length*21){
        const prev=hits[0]
        const box={left:x,top:y,width:tw,height:th,error}
        if(prev&&Math.abs(prev.left-x)<tw/3&&Math.abs(prev.top-y)<th/3){
          if(error<prev.error)hits[0]=box
        }else hits.push(box)
        if(hits.length>1)return hits
      }
    }
  }
  return hits
}
function find(frame,icon){
  const {width,height}=frame.getSize(),pixels=frame.toBitmap()
  const base=icon.getSize()
  for(const factor of [1,.8,1.25]){
    const probe=factor===1?icon:icon.resize({width:Math.round(base.width*factor),quality:'good'})
    const size=probe.getSize()
    const hits=search(pixels,width,height,probe.toBitmap(),size.width,size.height)
    if(hits.length)return hits
  }
  return []
}
module.exports={decode,find,search}
