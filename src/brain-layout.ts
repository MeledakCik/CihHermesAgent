// Every group is a round cluster on a ring around the core. The places are worked out once, without a running
// simulation, so an open page costs no processor time and the same graph always looks the same.
export type Spot={x:number;y:number;r:number}
export type Cluster={id:string;x:number;y:number;r:number}
const GOLDEN=Math.PI*(3-Math.sqrt(5)),STEP=15
export function layout(graph:BrainGraph){
  const spots=new Map<string,Spot>([['inti',{x:0,y:0,r:20}]]),degree=new Map<string,number>()
  for(const l of graph.links)if(l.kind!=='isi')for(const id of [l.from,l.to])degree.set(id,(degree.get(id)||0)+1)
  const rows=graph.groups.map(g=>({id:g.id,nodes:graph.nodes.filter(n=>n.group===g.id&&!n.hub)}))
    .map(g=>({...g,r:g.id==='alur'?Math.max(64,g.nodes.length*30/(2*Math.PI)):36+STEP*Math.sqrt(g.nodes.length)}))
  const gap=34,widest=Math.max(0,...rows.map(g=>g.r)),around=rows.reduce((n,g)=>n+2*g.r+gap,0)
  const share=(ring:number)=>rows.reduce((n,g)=>n+2*Math.asin(Math.min(1,(g.r+gap/2)/ring)),0)
  let ring=Math.max(widest+70,around/(2*Math.PI))
  while(rows.length>1&&share(ring)>2*Math.PI)ring*=1.03
  const spare=(2*Math.PI-share(ring))/Math.max(1,rows.length)
  let angle=-Math.PI/2
  const clusters:Cluster[]=rows.map((g,i)=>{
    const half=Math.asin(Math.min(1,(g.r+gap/2)/ring))
    if(i)angle+=half
    const x=Math.cos(angle)*ring,y=Math.sin(angle)*ring
    angle+=half+spare
    spots.set('grup:'+g.id,{x,y,r:11})
    const ordered=g.id==='alur'?g.nodes:[...g.nodes].sort((a,b)=>(degree.get(b.id)||0)-(degree.get(a.id)||0))
    ordered.forEach((n,k)=>{
      const turn=g.id==='alur'?-Math.PI/2+k*2*Math.PI/ordered.length:k*GOLDEN
      const far=g.id==='alur'?g.r-14:22+STEP*Math.sqrt(k+.6)
      spots.set(n.id,{x:x+Math.cos(turn)*far,y:y+Math.sin(turn)*far,r:4+Math.min(3,Math.sqrt(degree.get(n.id)||0)*.45)})
    })
    return {id:g.id,x,y,r:g.r}
  })
  const all=[{x:0,y:0,r:20},...clusters],edge=(axis:'x'|'y',side:1|-1)=>side*Math.max(...all.map(c=>side*c[axis]+c.r))
  const [left,right,top,bottom]=[edge('x',-1),edge('x',1),edge('y',-1),edge('y',1)]
  return {spots,clusters,home:{x:-(left+right)/2,y:-(top+bottom)/2,w:right-left+50,h:bottom-top+60}}
}
