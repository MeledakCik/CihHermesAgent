const {ipcRenderer}=require('electron')

// The page has no script of its own. This preload fills it and sends only text, size and button presses.
let main,input,send,mic,chips,result,text
const plain=value=>String(value||'').replace(/\*\*(.+?)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1').replace(/^#{1,6}\s+/gm,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').trim().slice(0,6000)
function measure(){ipcRenderer.send('mini:size',document.body.scrollHeight)}
function render(state){
  main.dataset.state=state.state
  const showing=state.state!=='idle'
  result.hidden=!showing
  chips.hidden=showing||Boolean(input.value.trim())
  text.textContent=showing?plain(state.text)||(state.state==='working'?'Sedang berpikir…':''):''
  const busy=state.state==='working'||state.state==='listening'
  send.disabled=busy||!input.value.trim()
  mic.disabled=state.state==='working'||state.state==='listening'&&state.text==='Mengenali suara…'
  mic.title=state.state==='listening'?'Selesai bicara':'Bicara'
  mic.setAttribute('aria-label',mic.title)
  requestAnimationFrame(measure)
}
async function submit(value,spoken=false){
  const prompt=String(value||'').trim()
  if(!prompt||main.dataset.state==='working'||(!spoken&&main.dataset.state==='listening'))return
  render({state:'working',text:spoken?'“'+prompt+'”\n\nSedang berpikir…':'Sedang berpikir…'})
  const reply=await ipcRenderer.invoke('mini:submit',prompt,spoken).catch(()=>({state:'error',text:'Perintah gagal dikirim.'}))
  if(reply.state!=='working')input.value=''
  render(reply)
  if(reply.state!=='working')input.focus()
}
ipcRenderer.on('mini:state',(_,state)=>{
  if(state.state!=='working')input.value=''
  render(state)
})
ipcRenderer.on('mini:heard',(_,heard)=>{input.value=String(heard||'').slice(0,2000);void submit(input.value,true)})
ipcRenderer.on('mini:open',(_,{fresh})=>{
  if(fresh){input.value='';render({state:'idle'})}
  input.focus();input.select()
  requestAnimationFrame(measure)
})
window.addEventListener('DOMContentLoaded',()=>{
  main=document.querySelector('main');input=document.getElementById('input');send=document.getElementById('send');mic=document.getElementById('mic')
  chips=document.getElementById('chips');result=document.getElementById('result');text=document.getElementById('text')
  document.getElementById('form').addEventListener('submit',event=>{event.preventDefault();void submit(input.value)})
  input.addEventListener('input',()=>{
    send.disabled=main.dataset.state==='working'||!input.value.trim()
    if(main.dataset.state==='idle'){chips.hidden=Boolean(input.value.trim());requestAnimationFrame(measure)}
  })
  for(const chip of chips.querySelectorAll('button'))chip.addEventListener('click',()=>void submit(chip.dataset.text))
  mic.addEventListener('click',()=>{if(main.dataset.state!=='listening')render({state:'listening',text:'Mendengarkan…'});ipcRenderer.send('mini:listen')})
  document.getElementById('open').addEventListener('click',()=>ipcRenderer.send('mini:open-main'))
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.repeat){event.preventDefault();ipcRenderer.send('mini:hide')}
  })
  render({state:'idle'})
})
