// Never pick a dashboard based on its title, a domain suffix or an untrusted redirect.
function dashboardIndex(addresses,active=-1){
  const matches=addresses.flatMap((address,i)=>{
    try{
      const u=new URL(address)
      if(!u.username&&!u.password && u.origin==='https://lms.unikom.ac.id' && u.pathname==='/my/')return [i]
    }catch{/* blank tab */}
    return []
  })
  if(matches.includes(active))return active
  if(matches.length>1)throw Error('Ada beberapa dashboard LMS. Pilih satu dengan “pilih tab” dan nomornya.')
  return matches[0]??-1
}

// Shared by the bundled fixture and the isolated reader. The live caller checks origin and path inside the page.
function readBlock(){
  if(document.querySelector('input[type=password],input[autocomplete=one-time-code]'))return 'login'
  const visible=el=>el.getClientRects().length>0 && !el.closest('[hidden],[aria-hidden="true"],[inert]') &&
    getComputedStyle(el).visibility==='visible' && (!el.checkVisibility||el.checkVisibility({opacityProperty:true}))
  const blocks=Array.from(document.querySelectorAll('.block_timeline')).filter(visible)
  if(!blocks.length)return 'no-block'
  if(blocks.some(b=>b.getAttribute('aria-busy')==='true'||Array.from(b.querySelectorAll('[aria-busy="true"]')).some(visible)))return 'pending'
  const entries=blocks.flatMap(b=>Array.from(b.querySelectorAll('a.event-name-url')).filter(visible)
    .map(el=>(el.getAttribute('aria-label')||el.innerText).trim().slice(0,500)).filter(Boolean))
  if(entries.length)return {state:'events',entries:[...new Set(entries)].slice(0,25)}
  return blocks.every(b=>Array.from(b.querySelectorAll('[data-region="no-events-empty-message"],[data-region="no-courses-empty-message"]')).some(visible))?'empty':'pending'
}
const readerCode='(location.origin==="https://lms.unikom.ac.id" && location.pathname==="/my/" && document.body?.id==="page-my-index")?('+readBlock.toString()+')():null'
module.exports={dashboardIndex,readBlock,readerCode}
