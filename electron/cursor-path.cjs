// The way a hand moves a mouse: a slight bend, a quick start, a slow arrival, sometimes a little too far and back.
// Only the picture of a cursor follows this. The person's own mouse is never touched.
const clamp=(value,low,high)=>Math.min(high,Math.max(low,value))
function humanPath(from,to,{width=40,random=Math.random}={}){
  const dx=to.x-from.x,dy=to.y-from.y,far=Math.hypot(dx,dy)
  if(far<2)return {ms:0,points:[[to.x,to.y]]}
  // Far away and small targets take longer, as they do for people.
  const ms=Math.round(clamp((150+95*Math.log2(far/clamp(width,12,90)+1))*(.92+random()*.16),170,680))
  const ux=dx/far,uy=dy/far,bend=far*(.04+random()*.09)*(random()<.5?-1:1)
  const past=far>260&&random()<.65?3+random()*6:0,side=past?(random()-.5)*5:0
  const aim={x:to.x+ux*past-uy*side,y:to.y+uy*past+ux*side}
  const a={x:from.x+dx*.3-uy*bend,y:from.y+dy*.3+ux*bend},b={x:from.x+dx*.74-uy*bend*.55,y:from.y+dy*.74+ux*bend*.55}
  const steps=Math.max(6,Math.ceil(ms/12)),turn=past?.84:1,phase=random()*6,points=[]
  const smooth=t=>t*t*t*(10-15*t+6*t*t)
  for(let i=0;i<=steps;i++){
    const t=i/steps
    if(t<=turn){
      const s=smooth(Math.pow(t/turn,.86)),r=1-s,shake=.55*Math.sin(phase+i*.9)*r*Math.min(1,i/4)
      points.push([r*r*r*from.x+3*r*r*s*a.x+3*r*s*s*b.x+s*s*s*aim.x-uy*shake,r*r*r*from.y+3*r*r*s*a.y+3*r*s*s*b.y+s*s*s*aim.y+ux*shake])
    }else{
      const s=smooth((t-turn)/(1-turn))
      points.push([aim.x+(to.x-aim.x)*s,aim.y+(to.y-aim.y)*s])
    }
  }
  points[points.length-1]=[to.x,to.y]
  return {ms,points:points.map(p=>p.map(v=>Math.round(v*10)/10))}
}
// Nobody clicks the exact middle. The spot stays well inside the control.
function landing(point,box,random=Math.random){
  if(!box)return {x:point.x,y:point.y}
  const off=size=>(random()+random()-1)*Math.min(size*.2,26)
  return {x:Math.round(point.x+off(box.width)),y:Math.round(point.y+off(box.height))}
}
module.exports={humanPath,landing}
