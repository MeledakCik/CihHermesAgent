const {ipcRenderer}=require('electron')
window.addEventListener('DOMContentLoaded',()=>{
  const pointer=document.getElementById('pointer'),box=document.getElementById('focus-box'),ripple=document.getElementById('ripple')
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let at=null,frame=0
  const put=(x,y)=>{at=[x,y];pointer.style.transform='translate3d('+x+'px, '+y+'px, 0px)'}
  const mark=point=>{
    box.hidden=!point.box
    if(point.box)Object.assign(box.style,{left:point.box.x+'px',top:point.box.y+'px',width:(point.box.width+8)+'px',height:(point.box.height+8)+'px'})
  }
  // The person's own mouse is being used: only a light around it.
  ipcRenderer.on('indicator:point',(_,point)=>{
    cancelAnimationFrame(frame)
    mark(point)
    pointer.className=point.hidden?'away':'halo'
    put(point.x,point.y)
  })
  ipcRenderer.on('indicator:box',(_,point)=>mark(point))
  ipcRenderer.on('indicator:glide',(_,{path,ms,text,covered})=>{
    cancelAnimationFrame(frame)
    const end=path.at(-1)
    pointer.className='own'+(text?' text':'')+(covered?' covered':'')
    if(still.matches||!ms||path.length<2)return put(...end)
    // Called away halfway: go on from where the cursor is, not from where it should have been.
    const off=at?[at[0]-path[0][0],at[1]-path[0][1]]:[0,0],start=performance.now()
    const step=now=>{
      const t=Math.min(1,Math.max(0,(now-start)/ms)),spot=t*(path.length-1),i=Math.floor(spot),next=path[Math.min(i+1,path.length-1)],part=spot-i
      put(path[i][0]+(next[0]-path[i][0])*part+off[0]*(1-t),path[i][1]+(next[1]-path[i][1])*part+off[1]*(1-t))
      if(t<1)frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
  })
  ipcRenderer.on('indicator:press',()=>{
    if(!at||still.matches)return
    Object.assign(ripple.style,{left:at[0]+'px',top:at[1]+'px'})
    for(const item of [ripple,pointer]){item.classList.remove('press');void item.offsetWidth;item.classList.add('press')}
  })
})
