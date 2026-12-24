// How light travels near a black hole: Schwarzschild's solution of Einstein's equations, for a hole that does not spin.
// With u = (horizon radius) / (distance), a ray follows u'' = 1.5u² - u along the angle it has gone around the hole.
// The rays that can reach the camera are followed once per camera distance and kept in a small table. The drawing then
// only looks up where a ray is, so real bending costs about as much as a picture.
export const WAYS=256,TURNS=384,ROUND=3.25*Math.PI
// Rays wider than this are off the screen.
export const WIDEST=1
// In horizon radii: closer than CAPTURE a ray falls in, and matter has stable circles only outside STABLE.
export const CAPTURE=Math.sqrt(27)/2,STABLE=3
export type Rays={u:Float32Array;ends:Float32Array;from:number;grip:number;widest:number}

// Clocks: how fast time goes compared with far away, standing still or on a circle around the hole.
export const clock=(r:number)=>Math.sqrt(Math.max(0,1-1/r))
export const orbitClock=(r:number)=>Math.sqrt(Math.max(0,1-1.5/r))

// The table is finest around the rays that only just escape, where a small change bends the light a lot.
export const wayOf=(b:number,widest:number)=>b<CAPTURE?.5*(1-Math.cbrt(1-b/CAPTURE)):.5+.5*Math.cbrt((b-CAPTURE)/(widest-CAPTURE))
const missOf=(x:number,widest:number)=>x<.5?CAPTURE*(1-(1-2*x)**3):CAPTURE+(widest-CAPTURE)*(2*x-1)**3

export function rays(from:number,old?:Rays):Rays{
  const u=old?.u||new Float32Array(WAYS*TURNS),ends=old?.ends||new Float32Array(WAYS*2)
  const grip=Math.sqrt(1-1/from)/from,widest=Math.sin(WIDEST)/grip,step=ROUND/(TURNS-1),pull=(v:number)=>1.5*v*v-v
  for(let i=0;i<WAYS;i++){
    const b=Math.max(1e-3,missOf(i/(WAYS-1),widest))
    let v=1/from,dv=Math.sqrt(Math.max(0,1/(b*b)-v*v*(1-v))),done=false
    ends[i*2]=ends[i*2+1]=ROUND
    for(let k=0;k<TURNS;k++){
      u[k*WAYS+i]=done?(v>=1?1:-1):v
      if(done)continue
      const a1=pull(v),v2=v+dv*step/2,a2=pull(v2),v3=v+(dv+a1*step/2)*step/2,a3=pull(v3),v4=v+(dv+a2*step/2)*step,a4=pull(v4)
      const next=v+step*(dv+step*(a1+a2+a3)/6),turn=dv+step*(a1+2*a2+2*a3+a4)/6
      // Where it leaves for the stars, or meets the horizon.
      if(next<=0){ends[i*2]=(k+v/(v-next))*step;done=true}
      else if(next>=1){ends[i*2+1]=(k+(1-v)/(next-v))*step;done=true}
      v=done?(next>=1?1:-1):next;dv=turn
    }
  }
  return {u,ends,from,grip,widest}
}

// Where a thing at angle phi and distance r is seen from the camera, as an angle away from the middle of the hole.
export function seen(table:Rays,phi:number,r:number){
  const want=1/r,row=Math.min(TURNS-1.001,phi/ROUND*(TURNS-1)),k=Math.floor(row),part=row-k
  let lo=0,hi=1
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2,col=Math.min(WAYS-1.001,mid*(WAYS-1)),c=Math.floor(col),w=col-c,at=(n:number)=>table.u[n*WAYS+c]*(1-w)+table.u[n*WAYS+c+1]*w
    if(at(k)*(1-part)+at(k+1)*part>want)lo=mid;else hi=mid
  }
  return hi>.997?undefined:Math.asin(Math.min(1,missOf((lo+hi)/2,table.widest)*table.grip))
}
