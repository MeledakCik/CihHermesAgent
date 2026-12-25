// The four worlds of the 3D graph. Each one gives every part a fixed place and adds light dust that draws the shape.
// All places are worked out once and the same graph always gets the same picture.
import {layout} from './brain-layout.ts'

export type Shape='pusaran'|'kepulauan'|'beringin'|'alur'
export type Vec=[number,number,number]
// One dust point: x, y, z, seed, tone (group 0 to 6, 8 core, 9 neutral), size, kind. The kinds are moved by the shader.
export const DUST=7
export const kind={still:0,whirl:1,sea:2,sway:3,knot:4,star:5,path:6,glow:7,leaf:8,gate:9} as const
export type World={
  at:Map<string,Vec>
  dust:Float32Array
  // wide: how many times wider than high the picture is, so a narrow window steps back just enough.
  camera:{target:Vec;far:number;pitch:number;yaw:number;wide:number}
  // Where a link bends to: towards the middle axis, down the well, or up in an arc.
  bend:(a:Vec,b:Vec)=>Vec
  stages:string[]
  near:Map<string,number>
}
const GOLDEN=Math.PI*(3-Math.sqrt(5)),TAU=Math.PI*2,CORE=8,PALE=9
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
// The same rule is in the dust shader, so the parts sit on the moving surface.
export const sink=(r:number)=>1.6-14/(r+2.2)
const spiral=(r:number)=>1.25*Math.log(r/10)
const random=(seed:number)=>()=>{
  seed=seed+0x6d2b79f5|0
  let t=Math.imul(seed^seed>>>15,1|seed)
  t=t+Math.imul(t^t>>>7,61|t)^t
  return ((t^t>>>14)>>>0)/4294967296
}

export const hasStages=(graph:BrainGraph)=>graph.links.some(l=>l.kind==='alur')

export function world(shape:Shape,graph:BrainGraph):World{
  const roll=random(7),at=new Map<string,Vec>(),grains:number[]=[]
  const dust=(x:number,y:number,z:number,tone:number,size:number,of:number,seed=roll())=>{grains.push(x,y,z,seed,tone,size,of)}
  const degree=new Map<string,number>()
  for(const l of graph.links)if(l.kind!=='isi')for(const id of [l.from,l.to])degree.set(id,(degree.get(id)||0)+1)
  const rows=graph.groups.map((g,tone)=>({id:g.id,tone,nodes:graph.nodes.filter(n=>n.group===g.id&&!n.hub)}))
  for(const row of rows)if(row.id!=='alur')row.nodes.sort((a,b)=>(degree.get(b.id)||0)-(degree.get(a.id)||0))
  const total=Math.max(1,graph.nodes.length)
  for(let i=0;i<900;i++){
    const a=roll()*TAU,h=roll()*2-1,far=38+roll()*30,flat=Math.sqrt(1-h*h)
    dust(Math.cos(a)*flat*far,h*far,Math.sin(a)*flat*far,PALE,.5+roll()*roll()*1.4,kind.star)
  }
  // The core is one endless knot of light, the same in every world.
  for(let i=0;i<700;i++){
    const t=i/700*TAU,wide=.05*(roll()-.5)
    dust((Math.sin(t)+2*Math.sin(2*t))*.32+wide,(Math.cos(t)-2*Math.cos(2*t))*.32+wide,-Math.sin(3*t)*.32+wide,CORE,.5,kind.knot)
  }
  const made=(core:Vec,camera:World['camera'],bend:World['bend'],stages:string[]=[],near=new Map<string,number>()):World=>{
    at.set('inti',core);dust(...core,CORE,34,kind.glow)
    return {at,dust:new Float32Array(grains),camera,bend,stages,near}
  }

  if(shape==='pusaran'){
    // A whirlpool: every group is an arm, and the most connected parts are the deepest.
    const share=rows.map(g=>Math.sqrt(g.nodes.length+6)),all=share.reduce((a,b)=>a+b,0)
    let start=0
    rows.forEach((g,i)=>{
      const wide=share[i]/all*TAU,mid=start+wide/2;start+=wide
      const place=(r:number,side:number,lift:number):Vec=>{const a=mid+side*wide*.7+spiral(r);return [Math.cos(a)*r,sink(r)+lift,Math.sin(a)*r]}
      g.nodes.forEach((n,k)=>at.set(n.id,place(1.7+8.4*Math.pow((k+.6)/g.nodes.length,.62)+(roll()-.5)*.35,((k*.618034)%1-.5)*(1+(roll()-.5)*.5),.1+roll()*.3)))
      at.set('grup:'+g.id,place(11,0,.5))
      for(let k=0;k<1350;k++)dust(mid+(roll()+roll()-1)*wide*.55,roll(),(roll()-.5)*.25,roll()<.7?g.tone:PALE,.3+roll()*roll()*1.1,kind.whirl)
      const glow=place(7,0,0);dust(...glow,g.tone,46,kind.glow)
    })
    return made([0,-4.7,0],{target:[0,-1.7,0],far:20.5,pitch:.62,yaw:.4,wide:1.62},(a,b)=>{
      const x=(a[0]+b[0])*.24,z=(a[2]+b[2])*.24
      return [x,Math.min(a[1],b[1],sink(Math.hypot(x,z)))-.3,z]
    })
  }

  if(shape==='kepulauan'){
    // An archipelago at night: every group is an island, and the core is the lighthouse in the middle.
    const flat=layout(graph),scale=11/Math.max(1,...flat.clusters.map(c=>Math.hypot(c.x,c.y)+c.r))
    const lands=flat.clusters.map((c,i)=>({id:c.id,tone:i,x:c.x*scale,z:c.y*scale,r:c.r*scale,high:.35+c.r*scale*.42,turn:i*1.7}))
    const coast=(l:typeof lands[number],a:number)=>l.r*(1.12+.13*Math.sin(3*a+l.turn)+.07*Math.sin(5*a+l.turn*2))
    const hill=(l:typeof lands[number],part:number)=>l.high*Math.max(0,1-part*part)
    for(const n of graph.nodes){
      const s=flat.spots.get(n.id),l=lands.find(row=>row.id===n.group)
      if(!s||!l)continue
      const x=s.x*scale,z=s.y*scale,off=Math.hypot(x-l.x,z-l.z)
      at.set(n.id,[x,hill(l,off/coast(l,Math.atan2(z-l.z,x-l.x)))+(n.hub?.75:.16),z])
    }
    // Height lines draw the land, like on a map.
    for(const l of lands){
      for(let ring=1;ring<=7;ring++){
        const part=ring/7,count=Math.round(60+l.r*95*part)
        for(let k=0;k<count;k++){const a=k/count*TAU,far=coast(l,a)*part;dust(l.x+Math.cos(a)*far,hill(l,part),l.z+Math.sin(a)*far,l.tone,ring===7?.75:.5,kind.still)}
      }
      dust(l.x,.2,l.z,l.tone,20+l.r*7,kind.glow)
    }
    for(let i=0;i<84;i++)for(let j=0;j<84;j++){
      const x=(i-41.5)*.4+(roll()-.5)*.12,z=(j-41.5)*.4+(roll()-.5)*.12,far=Math.hypot(x,z)
      if(far>16.5||far<.7||lands.some(l=>Math.hypot(x-l.x,z-l.z)<coast(l,Math.atan2(z-l.z,x-l.x))*1.04))continue
      dust(x,-.12,z,PALE,.8,kind.sea)
    }
    for(let k=0;k<420;k++){const up=k/420,a=k*GOLDEN,r=mix(.5,.16,Math.min(1,up*1.4));dust(Math.cos(a)*r,up*2.1,Math.sin(a)*r,CORE,.45,kind.still)}
    return made([0,2.6,0],{target:[0,-.2,0],far:22,pitch:.52,yaw:.3,wide:1.5},(a,b)=>[(a[0]+b[0])/2,Math.max(a[1],b[1])+.35+.34*Math.hypot(a[0]-b[0],a[2]-b[2]),(a[2]+b[2])/2])
  }

  if(shape==='beringin'){
    // A banyan: the message flow climbs the trunk, data are the roots, the other groups are crowns.
    const trunk=rows.find(g=>g.id==='alur'),roots=rows.find(g=>g.id==='data'),crowns=rows.filter(g=>g!==trunk&&g!==roots)
    const bark=(y:number)=>.55+.5*Math.exp(-(y+5)*.9)+.35*Math.max(0,y)
    trunk?.nodes.forEach((n,k)=>{const y=mix(-4.3,1.6,k/Math.max(1,trunk.nodes.length-1)),r=bark(y)+.3;at.set(n.id,[Math.cos(k*.95)*r,y,Math.sin(k*.95)*r])})
    if(trunk)at.set('grup:alur',[0,-2.2,1.5])
    for(let s=0;s<13;s++)for(let k=0;k<170;k++){const y=mix(-5,1.9,k/170),a=s/13*TAU+y*.42,r=bark(y)*(.86+.2*roll());dust(Math.cos(a)*r,y,Math.sin(a)*r,trunk&&s%3===0?trunk.tone:PALE,.5,kind.still)}
    const arms=11,root=(j:number,t:number):Vec=>{const a=j/arms*TAU+.5*Math.sin(j*2.3+t*3)*t,r=.7+6.6*t;return [Math.cos(a)*r,-4.6-1.5*Math.pow(t,.7)+.25*Math.sin(t*7+j),Math.sin(a)*r]}
    for(let j=0;j<arms;j++)for(let k=0;k<190;k++){const p=root(j,k/190);dust(p[0]+(roll()-.5)*.1,p[1]+(roll()-.5)*.1,p[2]+(roll()-.5)*.1,roots?.tone??PALE,.5,kind.still)}
    roots?.nodes.forEach((n,k)=>at.set(n.id,root(k%arms,(Math.floor(k/arms)+1)/(Math.ceil(roots.nodes.length/arms)+.2))))
    if(roots)at.set('grup:data',[0,-6.6,2.6])
    const ring=crowns.length>5?6:5.1
    crowns.forEach((g,i)=>{
      const a=i/crowns.length*TAU+.3,r=1.15+.19*Math.sqrt(g.nodes.length),c:Vec=[Math.cos(a)*ring,3.6+(i%2)*1.5,Math.sin(a)*ring]
      const leaf=(k:number,count:number,far:number):Vec=>{
        const up=1-1.45*(k+.5)/count,wide=Math.sqrt(1-up*up),turn=k*GOLDEN
        return [c[0]+Math.cos(turn)*wide*r*far,c[1]+up*r*far*.68,c[2]+Math.sin(turn)*wide*r*far]
      }
      g.nodes.forEach((n,k)=>at.set(n.id,leaf(k,g.nodes.length,.78+.3*((k*.618034)%1))))
      at.set('grup:'+g.id,[c[0],c[1]+r*.72+.35,c[2]])
      for(let k=0;k<900;k++)dust(...leaf(k,900,.62+.5*roll()),g.tone,.4+roll()*.5,kind.sway)
      for(let k=0;k<230;k++){
        const t=k/230,o=1-t,low:Vec=[c[0]*.25,2.9,c[2]*.25]
        dust(2*o*t*low[0]+t*t*c[0]+(roll()-.5)*.16,o*o*1.5+2*o*t*low[1]+t*t*c[1]+(roll()-.5)*.16,2*o*t*low[2]+t*t*c[2]+(roll()-.5)*.16,PALE,.5,kind.still)
      }
      for(let s=0;s<5;s++){
        const turn=roll()*TAU,far=roll()*r*.8,x=c[0]+Math.cos(turn)*far,z=c[2]+Math.sin(turn)*far,end=mix(-3.8,.6,roll())
        for(let k=0;k<48;k++)dust(x,mix(c[1]-r*.3,end,k/48),z,PALE,.36,kind.sway,s/5)
      }
      for(let k=0;k<16;k++)dust(c[0]+(roll()-.5)*r*2,c[1],c[2]+(roll()-.5)*r*2,g.tone,.8,kind.leaf)
      dust(...c,g.tone,28+r*7,kind.glow)
    })
    return made([0,2.3,0],{target:[0,.45,0],far:25.5,pitch:.1,yaw:.5,wide:1.02},(a,b)=>[(a[0]+b[0])*.2,(a[1]+b[1])/2-.4,(a[2]+b[2])*.2])
  }

  // The message flow: a rising path with one gate per stage. Parts stand at the gate that uses them.
  const steps=rows.find(g=>g.id==='alur')?.nodes||[],near=new Map<string,number>(),crowd=steps.map(()=>0),TURNS=1.75,WIDE=7.4
  const road=(u:number):Vec=>{const a=u*TURNS*TAU;return [Math.cos(a)*WIDE,mix(-4.9,4.9,u),Math.sin(a)*WIDE]}
  steps.forEach((n,i)=>{near.set(n.id,i);at.set(n.id,road((i+.5)/steps.length))})
  const group=new Map(graph.nodes.map(n=>[n.id,n])),ties=new Map<string,string[]>()
  for(const l of graph.links)if(l.kind!=='isi')for(const [a,b] of [[l.from,l.to],[l.to,l.from]]){const list=ties.get(a);if(list)list.push(b);else ties.set(a,[b])}
  // First what a stage uses itself, then what hangs on those parts. A part used everywhere says little about its stage.
  for(const far of [1,2]){
    const next:[string,number][]=[]
    for(const n of graph.nodes){
      if(n.hub||n.id==='inti'||near.has(n.id))continue
      const from=(ties.get(n.id)||[]).filter(id=>near.has(id)&&(far===2||group.get(id)?.group==='alur')&&(degree.get(id)||0)<90).sort((a,b)=>(degree.get(a)||0)-(degree.get(b)||0))[0]
      if(from!==undefined)next.push([n.id,near.get(from)!])
    }
    for(const [id,stage] of next)if(crowd[stage]<34){crowd[stage]++;near.set(id,stage)}
  }
  const seat=steps.map(()=>0)
  let rest=0
  const loose=graph.nodes.filter(n=>!n.hub&&n.id!=='inti'&&!near.has(n.id)).length
  for(const n of graph.nodes){
    if(n.id==='inti'||n.group==='alur'&&!n.hub)continue
    if(n.hub){const i=rows.findIndex(g=>g.id===n.group),a=i/rows.length*TAU;at.set(n.id,[Math.cos(a)*1.9,mix(-3,3,(i+.5)/rows.length),Math.sin(a)*1.9]);continue}
    const stage=near.get(n.id)
    if(stage===undefined){const k=rest++,y=mix(-4.6,4.6,(k+.5)/Math.max(1,loose)),r=2.1+1.3*((k*.618034)%1);at.set(n.id,[Math.cos(k*GOLDEN)*r,y,Math.sin(k*GOLDEN)*r]);continue}
    const k=seat[stage]++,u=(stage+.5)/steps.length,p=road(u),a=u*TURNS*TAU,r=.85+.27*Math.sqrt(k),turn=k*GOLDEN,out=Math.cos(turn)*r
    at.set(n.id,[p[0]+Math.cos(a)*out,p[1]+Math.sin(turn)*r*.8,p[2]+Math.sin(a)*out])
  }
  for(let k=0;k<2600;k++){const u=k/2600,p=road(u);dust(p[0]+(roll()-.5)*.09,p[1]+(roll()-.5)*.09,p[2]+(roll()-.5)*.09,PALE,.55,kind.path,u)}
  steps.forEach((_,i)=>{
    const u=(i+.5)/steps.length,p=road(u),a=u*TURNS*TAU
    for(let k=0;k<90;k++){const t=k/90*TAU;dust(p[0]+Math.cos(a)*Math.cos(t)*.52,p[1]+Math.sin(t)*.52,p[2]+Math.sin(a)*Math.cos(t)*.52,CORE,.55,kind.gate,u)}
  })
  for(let k=0;k<Math.min(900,total*3);k++){const a=roll()*TAU,r=1.6+roll()*2.2;dust(Math.cos(a)*r,mix(-5.4,5.4,roll()),Math.sin(a)*r,PALE,.4,kind.sway)}
  return made([0,0,0],{target:[0,0,0],far:23,pitch:.34,yaw:-.5,wide:1.2},(a,b)=>[(a[0]+b[0])*.3,(a[1]+b[1])/2,(a[2]+b[2])*.3],steps.map(n=>n.id),near)
}
