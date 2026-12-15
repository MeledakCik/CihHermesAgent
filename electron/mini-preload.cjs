const {ipcRenderer}=require('electron')

// The page has no script of its own. This preload fills it and sends only text, size and button presses.
let main,input,send,chips,result,text
const plain=value=>String(value||'').replace(/\*\*(.+?)\*\*/g,'$1').replace(/`([^`]+)`/g,'$1').replace(/^#{1,6}\s+/gm,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').trim().slice(0,6000)
function measure(){ipcRenderer.send('mini:size',document.body.scrollHeight)}
function render(state){
  main.dataset.state=state.state
  const showing=state.state!=='idle'
  result.hidden=!showing
  chips.hidden=showing||Boolean(input.value.trim())
  text.textContent=showing?plain(state.text)||(state.state==='working'?'Sedang berpikir…':''):''
  send.disabled=state.state==='working'||!input.value.trim()
  requestAnimationFrame(measure)
}
async function submit(value){
  const prompt=String(value||'').trim()
  if(!prompt||main.dataset.state==='working')return
  render({state:'working',text:'Sedang berpikir…'})
  const reply=await ipcRenderer.invoke('mini:submit',prompt).catch(()=>({state:'error',text:'Perintah gagal dikirim.'}))
  if(reply.state!=='working')input.value=''
  render(reply)
  if(reply.state!=='working')input.focus()
}
ipcRenderer.on('mini:state',(_,state)=>{
  if(state.state!=='working')input.value=''
  render(state)
})
ipcRenderer.on('mini:open',(_,{fresh})=>{
  if(fresh){input.value='';render({state:'idle'})}
  input.focus();input.select()
  requestAnimationFrame(measure)
})
window.addEventListener('DOMContentLoaded',()=>{
  main=document.querySelector('main');input=document.getElementById('input');send=document.getElementById('send')
  chips=document.getElementById('chips');result=document.getElementById('result');text=document.getElementById('text')
  document.getElementById('form').addEventListener('submit',event=>{event.preventDefault();void submit(input.value)})
  input.addEventListener('input',()=>{
    send.disabled=main.dataset.state==='working'||!input.value.trim()
    if(main.dataset.state==='idle'){chips.hidden=Boolean(input.value.trim());requestAnimationFrame(measure)}
  })
  for(const chip of chips.querySelectorAll('button'))chip.addEventListener('click',()=>void submit(chip.dataset.text))
  document.getElementById('open').addEventListener('click',()=>ipcRenderer.send('mini:open-main'))
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!event.repeat){event.preventDefault();ipcRenderer.send('mini:hide')}
  })
  render({state:'idle'})
})
