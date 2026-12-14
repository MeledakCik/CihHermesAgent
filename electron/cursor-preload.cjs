const {ipcRenderer}=require('electron')
window.addEventListener('DOMContentLoaded',()=>{
  const pointer=document.getElementById('pointer')
  const box=document.getElementById('focus-box')
  ipcRenderer.on('indicator:point',(_,point)=>{
    box.hidden=!point.box
    if(point.box)Object.assign(box.style,{left:point.x+'px',top:point.y+'px',width:(point.box.width+8)+'px',height:(point.box.height+8)+'px'})
    pointer.style.transform='translate3d('+point.x+'px,'+point.y+'px,0)'
    pointer.classList.toggle('target',point.target)
  })
})
