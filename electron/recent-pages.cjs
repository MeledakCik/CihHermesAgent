const path=require('node:path')

// Store only addresses that are reasonable to offer as a shortcut later.
// Titles, forms, query strings, fragments and page content never enter this file.
function safePage(raw){
  if(typeof raw!=='string'||raw.length>360||/[\s\\?#]/.test(raw))return null
  try{
    const url=new URL(raw)
    if(url.username||url.password||url.href!==raw)return null
    if(url.protocol!=='https:'&&!(url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))return null
    const value=decodeURIComponent(url.pathname)
    if(!/^[/\p{L}\p{N}_.-]+$/u.test(value)||/[\w-]{28,}|\d{6,}|(?:login|signin|log-?out|sign-?out|masuk|keluar|password|reset|token|magic|invite|account|activation|callback|oauth|sso|saml|session|auth|verify|redirect|confirm|payment|checkout|delete|remove|unsubscribe)/i.test(value))return null
    return raw
  }catch{return null}
}
function createRecentPages({root,read,write,serialize}){
  const file=key=>path.join(root,'browser',key+'.secure')
  const clean=items=>Array.isArray(items)?[...new Set(items.map(safePage).filter(Boolean))].slice(0,8):[]
  return {
    load:key=>serialize(async()=>clean(await read(file(key),[]))),
    save:(key,items)=>serialize(()=>write(file(key),clean(items)))
  }
}
module.exports={safePage,createRecentPages}
