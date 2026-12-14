// The older settings and activity sheets use literal dark swatches. Pair them
// at build time so nested menus and portals follow the root color-scheme too.
export function legacyPalette(css:string,id:string){
  if(!/\/src\/[\w-]+\.css$/.test(id)||id.endsWith('/studio.css'))return
  return css.replace(/#([0-9a-f]{3,8})\b/gi,(literal:string,hex:string)=>{
    if(![3,4,6,8].includes(hex.length))return literal
    if(hex.length<5)hex=hex.split('').map(c=>c+c).join('')
    const rgb=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16))
    const y=rgb[0]*.25+rgb[1]*.65+rgb[2]*.1
    const target=y<45?255-(y-13)*.88:y<110?224-(y-45)*1.42:Math.max(30,128-(y-110)*.81)
    const light=rgb.map(n=>Math.min(255,Math.max(0,Math.round(target+(n-y)*(y<50?.5:1.25)))).toString(16).padStart(2,'0')).join('')
    return 'light-dark(#'+light+hex.slice(6)+','+literal+')'
  })
}
