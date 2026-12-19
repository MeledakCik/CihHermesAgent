// The phone's screen while Cik Hermes works on it: the latest picture in a phone frame, a pointer that glides to the
// next tap with a ripple when it lands, the current step, and Stop. Frames come from the 'phone-frame' chat event.
import {useState} from 'react'
import {CircleStop, Smartphone} from 'lucide-react'

export type PhoneFrame={clear?:boolean;image?:string|null;w?:number;h?:number;tap?:{x:number;y:number};step?:string}

export function PhoneLive({frame,running,onStop}:{frame:PhoneFrame|null;running:boolean;onStop:()=>void}){
  const [view,setView]=useState<{seen:PhoneFrame|null;image:string|null;w:number;h:number;step:string;pointer:{x:number;y:number}|null;taps:number}>({seen:null,image:null,w:720,h:1600,step:'',pointer:null,taps:0})
  // Each event changes only what it carries: a picture, the size, the step, or where the next tap lands.
  if(frame&&frame!==view.seen)setView(v=>({seen:frame,image:frame.image||v.image,w:frame.w||v.w,h:frame.h||v.h,step:frame.step||v.step,pointer:frame.tap||v.pointer,taps:v.taps+(frame.tap?1:0)}))
  const {image,step,pointer}=view,size={w:view.w,h:view.h}
  if(!image&&!running)return null
  const left=pointer?pointer.x/size.w*100:50,top=pointer?pointer.y/size.h*100:50
  return <div style={styles.wrap} aria-live="polite">
    <style>{css}</style>
    <div style={{...styles.phone,aspectRatio:size.w+' / '+size.h}}>
      {image?<img src={image} alt="Layar HP sekarang" style={styles.screen} draggable={false}/>:<div style={styles.empty}><Smartphone size={22}/><span>Menunggu layar HP…</span></div>}
      {pointer&&<div className="phone-live-pointer" style={{left:left+'%',top:top+'%'}}>
        <span key={view.taps} className="phone-live-ripple"/>
      </div>}
    </div>
    <div style={styles.side}>
      <div style={styles.title}><span className={running?'phone-live-dot on':'phone-live-dot'}/>{running?'Cik Hermes memakai HP':'Tugas di HP selesai'}</div>
      <div style={styles.step}>{step||'Membaca layar…'}</div>
      {running&&<button type="button" style={styles.stop} onClick={onStop}><CircleStop size={14}/>Hentikan</button>}
    </div>
  </div>
}

const styles:Record<string,React.CSSProperties>={
  wrap:{display:'flex',gap:16,alignItems:'flex-start',margin:'8px 0 12px',padding:12,borderRadius:14,border:'1px solid rgba(255,255,255,.08)',background:'rgba(255,255,255,.03)',maxWidth:520},
  phone:{position:'relative',width:180,flex:'0 0 180px',borderRadius:22,border:'6px solid #111',boxShadow:'0 0 0 1px rgba(255,255,255,.12), 0 8px 24px rgba(0,0,0,.35)',overflow:'hidden',background:'#000'},
  screen:{display:'block',width:'100%',height:'100%',objectFit:'cover',userSelect:'none'},
  empty:{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:8,color:'rgba(255,255,255,.5)',fontSize:12},
  side:{display:'flex',flexDirection:'column',gap:8,minWidth:0,paddingTop:4},
  title:{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:600},
  step:{fontSize:13,opacity:.75,lineHeight:1.4,wordBreak:'break-word'},
  stop:{alignSelf:'flex-start',display:'inline-flex',alignItems:'center',gap:6,padding:'6px 12px',borderRadius:999,border:'1px solid rgba(255,255,255,.15)',background:'transparent',color:'inherit',fontSize:12,cursor:'pointer'},
}
const css=`
.phone-live-pointer{position:absolute;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(122,162,255,.85);border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5);transition:left .3s cubic-bezier(.2,.8,.2,1),top .3s cubic-bezier(.2,.8,.2,1);pointer-events:none}
.phone-live-ripple{position:absolute;left:50%;top:50%;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:2px solid rgba(122,162,255,.9);opacity:0;animation:phone-live-ripple .6s ease-out .3s forwards}
@keyframes phone-live-ripple{0%{transform:scale(.6);opacity:1}to{transform:scale(3);opacity:0}}
.phone-live-dot{width:8px;height:8px;border-radius:50%;background:#6b7280}
.phone-live-dot.on{background:#22c55e;animation:phone-live-blink 1.2s ease-in-out infinite}
@keyframes phone-live-blink{50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.phone-live-pointer{transition:none}.phone-live-ripple,.phone-live-dot.on{animation:none}}
`
