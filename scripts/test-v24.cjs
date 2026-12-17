// Computer Use 2.0: each step is checked against the window afterwards. No real window or model is used.
const test=require('node:test'),assert=require('node:assert/strict')
const agent=require('../electron/computer-agent.cjs')
const item=(key,kind,label,more={})=>({key,kind,label,value:'',state:'',ask:false,...more})
// window: {handle,title,text,items}. onStep(query,window) changes it and returns the step result.
function setup({window,onStep,task='',ask=()=>true,app='Form'}){
  const steps=[],cards=[]
  const link=query=>({close(){},inspect:async()=>{
    if(query.action==='apps')return {items:[{label:app}],apps:[app]}
    if(query.action==='look'){const w=typeof window.look==='function'?window.look():window;return {handle:w.handle||'1',title:w.title||app,host:'',text:w.text||'',items:w.items.map(i=>({...i}))}}
    steps.push(query);return onStep?onStep(query,window):{sent:true,changed:true}
  }})
  const ctx={signal:AbortSignal.timeout(30000),valid:()=>true,activity(){},emit(){},open:async()=>true,where:'Di laptop.',task,link,ask:async c=>{cards.push(c);return ask(c)}}
  return {hands:agent.createHands(ctx),steps,cards,window}
}

test('typed text is checked in the field afterwards',async()=>{
  const ok=setup({window:{items:[item('a','kolom','Nama')]},onStep:(q,w)=>{w.items[0].value=q.text;return {sent:true,changed:true}}})
  await ok.hands.perform('komputer.lihat',{app:'Form'})
  assert.match(await ok.hands.perform('komputer.ketik',{nomor:1,teks:'Budi Santoso'}),/Terverifikasi/)
  assert.equal(ok.hands.truth('Selesai.'),'Selesai.')
  const lost=setup({window:{items:[item('a','kolom','Nama')]},onStep:()=>({sent:true,changed:false})})
  await lost.hands.perform('komputer.lihat',{app:'Form'})
  assert.match(await lost.hands.perform('komputer.ketik',{nomor:1,teks:'Budi'}),/Belum terverifikasi/)
  assert.match(lost.hands.truth('Selesai.'),/Belum terlihat di jendela: teks di “Nama”/)
})

test('an error line or a new dialog after a step is said first',async()=>{
  const a=setup({window:{text:'Form',items:[item('a','tombol','Simpan')]},onStep:(q,w)=>{w.text='Form | Gagal menyimpan: disk penuh';w.items.push(item('ok','tombol','OK'));return {sent:true,changed:true}}})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  const said=await a.hands.perform('komputer.klik',{nomor:1})
  assert.match(said,/^Perhatian: jendela menampilkan pesan “Gagal menyimpan: disk penuh”/)
  const b=setup({window:{text:'Form',items:[item('a','tombol','Hapus baris')]},onStep:(q,w)=>{w.items.push(item('y','tombol','Batal'));return {sent:true,changed:true}}})
  await b.hands.perform('komputer.lihat',{app:'Form'})
  assert.match(await b.hands.perform('komputer.klik',{nomor:1}),/^Perhatian: muncul dialog dengan tombol “Batal”/)
})

test('a window that is still loading gets time before it counts',async()=>{
  let looks=0
  const w={items:[item('a','tombol','Proses')],text:'Form'}
  w.look=()=>{looks++;return w}
  const a=setup({window:w,onStep:(q,win)=>{let n=0;win.text='Form | Sedang memproses';win.look=()=>{looks++;if(++n>2)win.text='Form | Selesai: 3 data';return win};return {sent:true,changed:true}}})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  const said=await a.hands.perform('komputer.klik',{nomor:1})
  assert.match(said,/Selesai: 3 data/)
  assert.ok(looks>=4)
})

test('the same step without any change is not tried a third time',async()=>{
  const a=setup({task:'tekan proses',window:{items:[item('a','tombol','Proses')]},onStep:()=>({sent:true,changed:false})})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  await a.hands.perform('komputer.klik',{nomor:1})
  await a.hands.perform('komputer.klik',{nomor:1})
  await assert.rejects(a.hands.perform('komputer.klik',{nomor:1}),/dua kali/)
  assert.equal(a.steps.length,2)
})

test('an element that moved is found again by its name once',async()=>{
  const w={items:[item('a','tombol','Lanjut')]}
  const a=setup({task:'klik lanjut',window:w,onStep:q=>{
    if(q.key==='a'){w.items=[item('b','tombol','Lanjut')];return {error:'changed'}}
    return {sent:true,changed:true}
  }})
  await a.hands.perform('komputer.lihat',{app:'Form'})
  assert.match(await a.hands.perform('komputer.klik',{nomor:1}),/berhasil/)
  assert.deepEqual(a.steps.map(s=>s.key),['a','b'])
  // Two buttons with the same name are not guessed between.
  const v={items:[item('a','tombol','Hapus')]}
  const b=setup({task:'klik hapus',window:v,onStep:q=>{if(q.key==='a'){v.items=[item('x','tombol','Hapus'),item('y','tombol','Hapus')];return {error:'changed'}}return {sent:true,changed:true}}})
  await b.hands.perform('komputer.lihat',{app:'Form'})
  await assert.rejects(b.hands.perform('komputer.klik',{nomor:1}),/berubah atau hilang/)
  assert.equal(b.steps.length,1)
})

test('a send counts only when the message shows in the chat and the box is empty',async()=>{
  const chat=()=>({title:'WhatsApp',text:'Andi | kamu dimana',items:[item('c','item','Andi',{state:'terpilih'}),item('k','kolom','Ketik pesan'),item('s','tombol','Kirim')]})
  const good=setup({app:'WhatsApp',task:'bales wa andi bilang otw',window:chat(),onStep:(q,w)=>{
    if(q.op==='ketik')w.items[1].value=q.text
    if(q.op==='klik'&&q.key==='s'){w.text+=' | otw ya';w.items[1].value=''}
    return {sent:true,changed:true}
  }})
  await good.hands.perform('komputer.lihat',{app:'WhatsApp'})
  await good.hands.perform('komputer.ketik',{nomor:2,teks:'otw ya'})
  assert.match(await good.hands.perform('komputer.klik',{nomor:3}),/Terverifikasi: pesannya terlihat di chat/)
  assert.equal(good.hands.truth('Sudah kubalas.'),'Sudah kubalas.')
  const stuck=setup({app:'WhatsApp',task:'bales wa andi bilang otw',window:chat(),onStep:(q,w)=>{if(q.op==='ketik')w.items[1].value=q.text;return {sent:true,changed:true}}})
  await stuck.hands.perform('komputer.lihat',{app:'WhatsApp'})
  await stuck.hands.perform('komputer.ketik',{nomor:2,teks:'otw ya'})
  assert.match(await stuck.hands.perform('komputer.klik',{nomor:3}),/Belum terverifikasi/)
  assert.match(stuck.hands.truth('Sudah kubalas.'),/belum terverifikasi/)
  await assert.rejects(stuck.hands.perform('komputer.klik',{nomor:3}),/kirim ulang/)
})
