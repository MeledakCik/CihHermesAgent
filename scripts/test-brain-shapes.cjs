// The 3D worlds of the graph page: every part has its own place, inside the picture, and always the same one.
const test=require('node:test')
const assert=require('node:assert/strict')
const {brainGraph}=require('../electron/brain-graph.cjs')
const {catalog}=require('../electron/toolkit.cjs')

test('every world places every part once, in reach of the camera, the same way each time',async()=>{
  const {world,placeOf,DUST}=await import('../src/brain-shapes.ts')
  const graph=await brainGraph({catalog})
  for(const shape of ['hitam','putih','singularitas','pusaran','kepulauan','beringin','alur']){
    const one=world(shape,graph),two=world(shape,graph),seen=new Set()
    for(const n of graph.nodes){
      const p=placeOf(one,n,graph.groups.findIndex(g=>g.id===n.group),40)
      if(one.hole&&n.id!=='inti')assert.ok(Math.hypot(...p)>3,shape+' '+n.id+' is in the hole')
      assert.ok(p?.length===3&&p.every(Number.isFinite),shape+' '+n.id)
      assert.ok(Math.hypot(...p)<14,shape+' '+n.id+' is out of the picture: '+p)
      seen.add(p.map(v=>v.toFixed(2)).join())
    }
    assert.ok(seen.size>graph.nodes.length*.98,shape+' has parts on top of each other: '+seen.size+' of '+graph.nodes.length)
    assert.deepEqual([...one.at],[...two.at]);assert.deepEqual(one.dust,two.dust)
    assert.equal(one.dust.length%DUST,0);assert.ok(one.dust.every(Number.isFinite),shape)
    assert.ok(one.dust.length/DUST<16000,shape+' has too much dust for a small laptop: '+one.dust.length/DUST)
  }
  const flow=world('alur',graph)
  assert.equal(flow.stages.length,graph.nodes.filter(n=>n.id.startsWith('alur:')).length)
})
test('a project without a message flow, and an empty one, still have a picture',async()=>{
  const {world,hasStages}=await import('../src/brain-shapes.ts')
  const nodes=[{id:'inti',group:'inti',title:'P'},{id:'grup:f0',group:'f0',title:'src',hub:true},{id:'kode:a',group:'f0',title:'a'}]
  for(const graph of [{groups:[{id:'f0',title:'src',count:1}],nodes,links:[]},{groups:[],nodes:nodes.slice(0,1),links:[]}]){
    assert.equal(hasStages(graph),false)
    for(const shape of ['hitam','putih','singularitas','pusaran','kepulauan','beringin'])for(const n of graph.nodes)assert.ok(world(shape,graph).at.get(n.id).every(Number.isFinite),shape)
  }
})
