// The light around the hole follows known results of general relativity, not only the look of it.
const test=require('node:test')
const assert=require('node:assert/strict')
const near=(a,b,by,what)=>assert.ok(Math.abs(a-b)<=by,what+': '+a+' instead of '+b)
test('rays bend as Schwarzschild says',async()=>{
  const {rays,WAYS,CAPTURE,ROUND,clock,orbitClock}=await import('../src/brain-light.ts')
  near(CAPTURE,2.598076,1e-5,'capture at 3√3/2 horizon radii')
  const t=rays(1000),miss=i=>{const x=i/(WAYS-1);return x<.5?CAPTURE*(1-(1-2*x)**3):CAPTURE+(t.widest-CAPTURE)*(2*x-1)**3}
  let weak=0,strong=0
  for(let i=1;i<WAYS;i++){
    const b=miss(i),away=t.ends[i*2],falls=t.ends[i*2+1]<ROUND
    // A ray right at the limit is still going around when the table ends.
    if(!falls&&away>=ROUND){near(b,CAPTURE,.01,'still circling');continue}
    assert.equal(falls,b<CAPTURE,'ray at '+b+(falls?' falls in':' escapes'))
    if(b<CAPTURE)continue
    // Seen from 1000 radii the ray starts at asin(b/r) instead of zero.
    const turn=away+Math.asin(b*t.grip)-Math.PI
    // Far out: Einstein's 2/b with the next term 15π/16 /b². Close by: the logarithm of the strong field.
    if(b>40&&b<300){near(turn,2/b+15*Math.PI/16/b**2,.012*2/b+2e-4,'weak bending at '+b);weak++}
    if(b<CAPTURE*1.02){near(turn,-Math.log(b/CAPTURE-1)+Math.log(216*(7-4*Math.sqrt(3)))-Math.PI,.04,'strong bending at '+b);strong++}
  }
  assert.ok(weak>5&&strong>=3,weak+' '+strong)
  near(clock(2),Math.SQRT1_2,1e-9,'clock at two radii');near(orbitClock(3),Math.SQRT1_2,1e-9,'clock on the last stable circle')
})
test('a part is found where its light arrives from',async()=>{
  const {rays,seen}=await import('../src/brain-light.ts')
  const t=rays(21)
  // In front of the hole there is almost no bending, right behind it the light makes a ring.
  near(seen(t,.3,8),Math.atan2(8*Math.sin(.3),21-8*Math.cos(.3)),.01,'in front')
  const ring=seen(t,Math.PI,8),flat=Math.atan2(8*Math.sin(3),21-8*Math.cos(3))
  assert.ok(ring>Math.asin(2.6*t.grip)&&ring<.3,'ring outside the shadow: '+ring)
  assert.ok(seen(t,3,8)>flat*1.5,'a part behind the hole is pushed outwards')
  for(let phi=.1,old=0;phi<1.2;phi+=.1){const now=seen(t,phi,8);assert.ok(now>old);old=now}
})
