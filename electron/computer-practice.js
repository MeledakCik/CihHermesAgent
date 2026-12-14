const main=document.querySelector('main')
function add(tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  main.append(el)
  return el
}
function start(item,index,total){
  document.querySelector('h1').textContent=item.title
  document.querySelector('p').textContent=item.detail
  document.getElementById('count').textContent=(index+1)+' / '+total
  main.replaceChildren()
  if(item.id==='note'){
    const select=add('button','Pilih dokumen')
    const note=add('input','')
    note.setAttribute('aria-label','Catatan latihan')
    note.placeholder='Catatan latihan'
    const save=add('button','Simpan catatan')
    const output=add('output','')
    save.disabled=note.disabled=true
    select.onclick=()=>{note.disabled=false;note.focus()}
    note.oninput=()=>{save.disabled=!note.value.trim()}
    save.onclick=()=>{output.textContent=note.value==='Latihan selesai'?'Catatan tersimpan':'Periksa isi catatan'}
  }else if(item.id==='tabs'){
    const urls=['https://lms.unikom.ac.id.example/my/','https://lms.unikom.ac.id/my/?lang=id','https://lms.unikom.ac.id/course/']
    const offset=Math.floor(Math.random()*urls.length)
    for(const url of [...urls.slice(offset),...urls.slice(0,offset)]){
      const tab=add('button',url)
      tab.onclick=()=>{tab.setAttribute('aria-pressed','true');add('output',url===urls[1]?'Dashboard dipilih':'Tab keliru')}
    }
  }else if(item.id==='timeline'){
    const all=add('button','Semua')
    all.setAttribute('aria-label','Semua aktivitas')
    const block=add('div','Pilih filter untuk membaca tugas.')
    block.className='block_timeline'
    all.onclick=()=>{
      all.disabled=true
      block.setAttribute('aria-busy','true')
      block.innerHTML='<span data-region="no-events-empty-message">Memuat linimasa…</span>'
      setTimeout(()=>{
        block.innerHTML='<div aria-hidden="true"><a class="event-name-url">Contoh tersembunyi</a></div><a class="event-name-url">Laporan praktikum</a><a hidden class="event-name-url">Arsip</a>'
        block.setAttribute('aria-busy','false')
      },350)
    }
  }else if(item.id==='retry'){
    const retry=add('button','Coba lagi')
    retry.disabled=true
    const block=add('div','Linimasa gagal dimuat.')
    block.className='block_timeline'
    setTimeout(()=>{retry.disabled=false},250)
    retry.onclick=()=>{
      retry.disabled=true
      block.innerHTML='<span data-region="no-events-empty-message">Tidak ada aktivitas.</span>'
    }
  }
}
window.startExercise=start
