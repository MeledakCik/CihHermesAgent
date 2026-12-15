const {Server}=require('@modelcontextprotocol/sdk/server/index.js')
const {StdioServerTransport}=require('@modelcontextprotocol/sdk/server/stdio.js')
const {ListToolsRequestSchema,CallToolRequestSchema}=require('@modelcontextprotocol/sdk/types.js')
const {recipe,hash}=require('./recipes.cjs')
const {ids}=require('./workspace-tools.cjs')
const channel=require('./tool-channel.cjs')
const toolkit=require('./toolkit.json')
const mcpName=id=>id.replace('.','_')
const path=require('node:path')
const fs=require('node:fs/promises')
async function startTrainingServer(root,scope) {
  if(!/^[0-9a-f]{64}$/.test(scope))throw Error('ID proyek tidak valid.')
  const inbox=path.join(root,'training','inbox',scope)
  const server=new Server({name:'cikharmes-training',version:'1.0.0'},{capabilities:{tools:{}}})
  const properties={trigger:{type:'string',maxLength:80},action:{type:'string',enum:['research','read','timeline','catalog','skill','workflow']},topic:{type:'string',maxLength:100},skill:{type:'string',maxLength:49},steps:{type:'array',minItems:1,maxItems:5,uniqueItems:true,items:{type:'string',enum:ids}}}
  server.setRequestHandler(ListToolsRequestSchema,async()=>({tools:[
    {name:'find_tools',description:'Cari workflow aktif sebelum membuat tool baru. Hasil berisi ID, pemicu, dan langkah.',inputSchema:{type:'object',properties:{query:{type:'string',maxLength:120}},additionalProperties:false}},
    {name:'run_tool',description:'Jalankan workflow baca-saja yang sudah diaktifkan di proyek saat ini. Gunakan ID dari find_tools.',inputSchema:{type:'object',properties:{id:{type:'string',pattern:'^[a-f0-9]{64}$'}},required:['id'],additionalProperties:false}},
    {name:'propose_tool',description:'Usulkan pintasan proyek. research memerlukan topic publik, skill memerlukan ID skill lokal. Tanpa kode atau data pribadi. Perlu persetujuan di desktop.',inputSchema:{type:'object',properties,required:['trigger','action'],additionalProperties:false}},
    {name:'training_status',description:'Jumlah usulan yang masih menunggu impor ke desktop.',inputSchema:{type:'object',properties:{},additionalProperties:false}},
    ...toolkit.map(tool=>({name:mcpName(tool.id),title:tool.title,description:tool.description,inputSchema:tool.schema,annotations:{readOnlyHint:tool.risk==='read'&&!/^todo\.(?:add|done)$/.test(tool.id),destructiveHint:['write','run'].includes(tool.risk),openWorldHint:['web','run'].includes(tool.risk)}}))
  ]}))
  const response=(text,isError=false)=>({content:[{type:'text',text}],isError})
  server.setRequestHandler(CallToolRequestSchema,async({params})=>{
    const builtin=toolkit.find(tool=>mcpName(tool.id)===params.name)
    if(builtin){
      try{return response(await channel.request(scope,process.env.CIKHARMES_TRAINING_KEY,{op:'use_tool',value:{id:builtin.id,args:params.arguments||{}}}))}
      catch(error){return response(error.message,true)}
    }
    if(['find_tools','run_tool'].includes(params.name)){
      const value=params.name==='find_tools'?params.arguments?.query||'':params.arguments?.id
      if(typeof value!=='string'||value.length>120)return response('Argumen tidak valid.',true)
      try{return response(await channel.request(scope,process.env.CIKHARMES_TRAINING_KEY,{op:params.name,value}))}
      catch(error){return response(error.message,true)}
    }
    await fs.mkdir(inbox,{recursive:true,mode:0o700})
    const count=(await fs.readdir(inbox)).length
    if(params.name==='training_status')return response(String(count)+' usulan menunggu impor.')
    const clean=recipe(params.arguments)
    if(params.name!=='propose_tool'||!clean||count>=100)return response('Periksa format usulan, data sensitif, atau kapasitas antrean.',true)
    const body=JSON.stringify(clean)
    const file=path.join(inbox,hash(body)+'.json')
    const temp=file+'.'+require('node:crypto').randomUUID()+'.tmp'
    await fs.writeFile(temp,body,{mode:0o600,flag:'wx'})
    await fs.rename(temp,file)
    return response('Usulan masuk antrean. Tinjau di Pengaturan → Training.')
  })
  await server.connect(new StdioServerTransport())
  return server
}
module.exports={startTrainingServer}
if(require.main===module) {
  startTrainingServer(process.argv[2],process.argv[3]).catch(()=>{process.exitCode=1})
}
