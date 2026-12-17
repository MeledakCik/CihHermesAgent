// Specialist agents: the sentence picks one, its tools are offered and its rules reach the model.
const test=require('node:test'),assert=require('node:assert/strict')
const {specialist}=require('../electron/specialists.cjs')
const toolLane=require('../electron/tool-lane.cjs')

test('the sentence picks the specialist, unclear ones get none',()=>{
  const cases=[
    ['kenapa fungsi login di src/auth.ts error terus','coding'],
    ['refactor komponen Navbar biar lebih rapi','coding'],
    ['riset tren kendaraan listrik di Indonesia, cari sumbernya','riset'],
    ['bandingkan harga paket internet tiga provider','riset'],
    ['bikin palet warna buat landing page kopi','desain'],
    ['cek kontras tombol biru di tampilan ini','desain'],
    ['rekap absensi dari file absensi.csv','admin'],
    ['buatkan surat undangan rapat RT','admin'],
  ]
  for(const [text,want] of cases)assert.equal(specialist(text)?.id,want,text)
  for(const text of ['halo apa kabar','makasih ya','jam berapa sekarang'])assert.equal(specialist(text),null,text)
})

test('a specialist adds its tools and its rules',async()=>{
  const offered=toolLane.choose('kenapa fungsi login di src/auth.ts error terus',{agent:true}).map(t=>t.id)
  for(const id of ['code.map','text.search','file.read'])assert.ok(offered.includes(id),id)
  const plan=toolLane.choose('kenapa fungsi login di src/auth.ts error terus',{agent:false}).map(t=>t.id)
  assert.ok(!plan.includes('file.edit')&&!plan.includes('script.run'),'plan mode stays read-only')
  let system=''
  await toolLane.run({provider:'groq',key:'x',model:'m',prompt:'p',asked:'riset tren mobil listrik, cari sumbernya',agent:true,signal:new AbortController().signal,use:async()=>'',
    request:async(url,options)=>{system=JSON.parse(options.body).messages[0].content;return new Response(JSON.stringify({choices:[{message:{role:'assistant',content:'ok'}}]}),{headers:{'content-type':'application/json'}})}}).catch(()=>{})
  assert.match(system,/agent riset/)
})
