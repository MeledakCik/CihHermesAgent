// Draws one world of the graph with WebGL, without a 3D library: soft points for the parts, thin ribbons for the links
// with light running from sender to receiver, and dust for the shape. It draws only while something moves.
import {CAPTURE,ROUND,TURNS,WAYS,rays,seen,type Rays} from './brain-light.ts'
import {DUST,placeOf,world,type Shape,type Vec,type World} from './brain-shapes.ts'

export type Look={hidden:string[];focus:string;picked:string;lit?:Set<string>}
type Events={stage:(id:string)=>void;slow:()=>void;lost:()=>void}
export const palette=['#5aa9ff','#ff8a4c','#2fd6b0','#ffc23d','#ff6fa8','#6fdc6a','#a896ff']
const tones=[...palette,'#8ea3c8','#fff0d2','#8ea3c8'].map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))
const FOV=.74,SEG=28,NODE=6,LINK=13,STAGE_SECONDS=1.7
const head=`#version 300 es
precision highp float;`
// Moves a point to where the camera sees it: its light went around the hole. The table is searched for the ray that
// arrives at the point. With Ghost the light that went the long way round is used, which gives the second, faint image.
const lens=`
uniform sampler2D Rays;uniform float Hole,Ghost;uniform vec3 Eye;uniform vec2 Grip;
vec3 bend(vec3 w){
  if(Hole<.5)return w;
  float far=length(w),r=max(far,1.35);vec3 n=w/max(far,1e-4),e=normalize(Eye);w=n*r;
  float c=clamp(dot(n,e),-1.,1.),phi=acos(c);vec3 side=n-e*c;float sl=length(side);side=sl>1e-4?side/sl:vec3(0.,1.,0.);
  if(Ghost>.5){phi=6.283185-phi;side=-side;}
  float want=1./r,row=(phi/${ROUND.toFixed(6)}*${(TURNS-1).toFixed(1)}+.5)/${TURNS.toFixed(1)},lo=0.,hi=1.;
  for(int i=0;i<11;i++){float mid=(lo+hi)*.5;if(textureLod(Rays,vec2((mid*${(WAYS-1).toFixed(1)}+.5)/${WAYS.toFixed(1)},row),0.).r>want)lo=mid;else hi=mid;}
  if(hi>.997)return w;
  float x=(lo+hi)*.5,k=${CAPTURE.toFixed(6)},b=x<.5?k*(1.-pow(1.-2.*x,3.)):k+(Grip.y-k)*pow(2.*x-1.,3.),s=min(1.,b*Grip.x);
  return Eye+(side*s-e*sqrt(1.-s*s))*distance(Eye,w);
}`
// The hole itself, the disk and the sky. For every point of the screen the ray is looked up, then the disk is met up to
// three times: directly, over the top of the hole, and once around it, which draws the thin ring of light.
const skyVertex=head+`
out vec2 at;void main(){at=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(at,0.,1.);}`
const skyFragment=head+`
in vec2 at;out vec4 o;
uniform sampler2D Rays,Ends;uniform vec3 Eye,F,R,U;uniform vec2 Scale,Grip;uniform float T,Raise,Fade,White,Fine;
const float K=${CAPTURE.toFixed(6)},ROUND=${ROUND.toFixed(6)};
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 sky(vec3 d){
  vec3 c=vec3(.004,.006,.014);
  for(int k=0;k<2;k++){vec3 p=d*(k==0?34.:61.),i=floor(p);float h=hash(i+float(k)*7.);
    if(h>.8){vec3 s=i+.25+.5*vec3(hash(i+3.1),hash(i+5.7),hash(i+9.3));float q=length(p-s);c+=mix(vec3(1.,.82,.6),vec3(.65,.8,1.),hash(i+1.7))*exp(-q*q*(k==0?170.:120.))*(h-.8)*(k==0?9.:4.);}}
  float band=exp(-pow(dot(d,vec3(.35,.86,.36))*2.6,2.)),n=noise(d*5.+4.)*.65+noise(d*13.)*.35;
  return c+band*n*n*mix(vec3(.07,.09,.22),vec3(.16,.07,.17),noise(d*2.5+9.));
}
// The colour of a glowing body at a temperature in kelvin.
vec3 heat(float t){t=clamp(t,1200.,24000.)/100.;
  vec3 c=t<66.?vec3(1.,.39*log(t)-.632,t<19.?0.:.543*log(t-10.)-1.196):vec3(1.293*pow(t-60.,-.1332),1.13*pow(t-60.,-.0755),1.);
  c=clamp(c,0.,1.);return c*c;}
const float IN=3.,OUT=6.5;
vec4 disk(vec3 p,float r,float spin){
  // Hottest a little outside the last stable circle, as in the standard thin disk.
  float hot=pow(IN/r,.75)*pow(max(0.,1.-sqrt(IN/r)),.25)/.488,w=sqrt(.5/(r*r*r));
  // Slower clocks turn the light red, and the side that comes towards the camera is bluer and much brighter.
  float shift=sqrt(1.-1.5/r)/(1.-w*spin),a=atan(p.z,p.x),grain=0.;
  for(int k=0;k<2;k++){float age=fract(T*.045+float(k)*.5),b=a-w*(age-.5)*150.;
    vec3 q=vec3(cos(b)*2.4,sin(b)*2.4,r*3.4+float(k)*11.);
    grain+=(noise(q)*.62+noise(q*vec3(2.3,2.3,3.1))*.38)*(1.-abs(age*2.-1.));}
  float edge=smoothstep(IN,IN+.25,r)*smoothstep(OUT,OUT-2.2,r),body=edge*mix(.35,1.5,smoothstep(.25,.8,grain));
  return vec4(heat(hot*shift*4700.)*pow(hot*shift,4.)*body*1.25,clamp(body*.95,0.,.94));
}
void main(){
  vec3 d=normalize(F+R*at.x*Scale.x+U*(at.y-Raise)*Scale.y);float r0=length(Eye);
  vec3 e=Eye/r0,c;float ca=-dot(d,e);vec3 side=d+e*ca;float sa=max(length(side),1e-5);side/=sa;
  float b=sa/Grip.x;
  if(ca<0.||b>=Grip.y){c=sky(d);}
  else{
    float x=b<K?.5*(1.-pow(1.-b/K,1./3.)):.5+.5*pow((b-K)/(Grip.y-K),1./3.),col=x*${(WAYS-1).toFixed(1)};
    col=b<K?min(col,${(WAYS/2-1).toFixed(3)}):max(col,${(WAYS/2).toFixed(1)});
    int i=int(col);vec2 end=mix(texelFetch(Ends,ivec2(i,0),0).rg,texelFetch(Ends,ivec2(min(i+1,${WAYS-1}),0),0).rg,fract(col));
    bool in_=b<K;float stop=in_?end.y:end.x,tx=(col+.5)/${WAYS.toFixed(1)};
    vec3 light=vec3(0.);float clear=1.;
    if(White<.5){
      float phi=atan(-e.y,side.y);if(phi<0.)phi+=3.14159265;
      float spin=b*cross(e,side).y;
      for(int n=0;n<3;n++){
        if(phi>=stop)break;
        float u=textureLod(Rays,vec2(tx,(phi/ROUND*${(TURNS-1).toFixed(1)}+.5)/${TURNS.toFixed(1)}),0.).r,r=1./max(u,1e-3);
        if(r>IN&&r<OUT){vec4 s=disk(e*cos(phi)+side*sin(phi),r,spin);light+=clear*s.rgb;clear*=1.-s.a;}
        phi+=3.14159265;
      }
    }else{
      // Nobody has seen a white hole. The bending is the same, the light that comes out is a picture of the idea.
      float streak=noise(side*7.+vec3(0.,0.,T*.12)),miss=b-K;
      if(in_){vec3 h=e*cos(stop)+side*sin(stop);float n=noise(h*2.2+T*.13)*.75+noise(h*5.-T*.2)*.25,rim=pow(b/K,3.);
        light=mix(vec3(.3,.56,1.),vec3(1.,.98,.95),clamp(.35+n*.7-rim*.35,0.,1.))*(1.15+.8*n+.9*rim);clear=0.;}
      else light=vec3(.45,.68,1.)*(exp(-miss*2.6)*1.15+exp(-miss*.55)*.42*(.35+1.3*streak*streak));
    }
    c=light;
    if(!in_)c+=clear*sky(e*cos(stop)+side*sin(stop));
  }
  c=1.-exp(-c*1.5);
  // A little noise hides the steps in dark colours.
  o=vec4(c*Fade+(hash(vec3(gl_FragCoord.xy,1.))-.5)/255.,1.);
}`
const dustVertex=head+lens+`
layout(location=0) in vec3 p;layout(location=1) in vec4 q;
uniform mat4 M;uniform vec3 Core;uniform float T,Fade,Px,Head,Dim;uniform vec3 Tone[10];uniform float Show[10],Orbit;uniform vec4 Ring[7];
out vec3 col;out float soft;
void main(){
  vec3 w=p;float b=.75,k=q.w;int tone=int(q.y+.5);soft=0.;
  if(k>.5&&k<1.5){
    float u=fract(p.y-T*.011*(.6+q.x*.8)),r=.3+11.*pow(u,.75),a=p.x+1.25*log(r/10.);
    w=vec3(cos(a)*r,1.6-14./(r+2.2)+p.z,sin(a)*r);
    b=smoothstep(0.,.05,u)*smoothstep(1.,.8,u)*(.55+1.5*pow(1.-u,2.));
  }else if(k>1.5&&k<2.5){
    w.y+=.1*sin(p.x*.9+T*.8)+.08*sin(p.z*1.2-T*.6);
    float far=length(p.xz),d=abs(mod(atan(p.z,p.x)-T*.35+3.14159,6.28318)-3.14159);
    b=.6+2.2*exp(-d*d*26.)*smoothstep(17.,3.,far);b*=smoothstep(16.5,11.,far);
  }else if(k>2.5&&k<3.5){
    w.x+=sin(T*.7+q.x*6.28+p.y*.8)*.07;w.z+=cos(T*.6+q.x*6.28+p.y*.7)*.05;b=.6;
  }else if(k>3.5&&k<4.5){
    float a=T*.4,c=T*.27;w.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*w.xz;w.yz=mat2(cos(c),sin(c),-sin(c),cos(c))*w.yz;w+=Core;b=.9;
  }else if(k>4.5&&k<5.5)b=.35+.35*sin(T*.9+q.x*40.);
  else if(k>5.5&&k<6.5){float back=Head-q.x;b=.3+(back>0.?2.6*exp(-back*42.):0.);if(back>0.&&back<.012)tone=8;}
  else if(k>6.5&&k<7.5){b=.12;soft=1.;}
  else if(k>7.5&&k<8.5){float f=fract(q.x+T*.022);w.y-=f*8.;w.x+=sin(T*.8+q.x*30.)*.5;b=.9*(1.-f)*smoothstep(0.,.1,f);}
  else if(k>9.5&&k<10.5){
    vec4 g=Ring[tone];float a=p.x+g.w*Orbit;w=vec3(cos(a)*p.y,0.,sin(a)*p.y);float d=-(g.x*w.x+g.z*w.z)/(1.+g.y);
    w=vec3(w.x+d*g.x,-(g.x*w.x+g.z*w.z),w.z+d*g.z)+g.xyz*p.z;b=.6;
  }else if(k>10.5&&k<11.5){
    // Seen from far away, falling matter slows down near the horizon and reddens until it fades.
    float f=fract(p.y+T*(.012+.01*q.x)),r=1.02+8.5*pow(1.-f,1.6),a=p.x+26.*pow(r,-1.1)+T*.05;
    w=vec3(cos(a)*r,p.z*smoothstep(1.,4.,r),sin(a)*r);float s=sqrt(max(0.,1.-1./r));b=1.1*s*smoothstep(0.,.12,f);soft=-1.-s;
  }else if(k>11.5&&k<12.5){
    float f=fract(q.x*7.31+T*(.018+.014*q.x)),r=1.05+10.5*pow(f,1.5);w=p*r;b=1.7*(1.-f)*smoothstep(0.,.08,f)+.12*(1.-f);
  }else if(k>12.5){
    // From the black mouth through the throat to the white one. Real space would not let anything cross.
    float f=fract(p.y+T*(.014+.012*q.x))*2.-1.,l=sign(f)*pow(abs(f),1.7),r=1.05+8.6*l*l,s=sqrt(max(0.,1.-1.05/r));
    float a=p.x+f*2.4+1.6/r;w=vec3(cos(a)*r,-sign(l)*2.*sqrt(1.05*max(0.,r-1.05))+p.z*.12,sin(a)*r);
    b=(f<0.?.5+1.2*s:1.9)*smoothstep(1.,.82,abs(f));soft=f<0.?-1.-s:0.;if(f>0.)tone=8;
  }else if(k>8.5)b=.3+1.7*exp(-pow((Head-q.x)*46.,2.));
  if(k<4.5||k>5.5)w=bend(w);
  gl_Position=M*vec4(w,1.);
  float size=q.z*Px*.085/gl_Position.w;
  if(soft<.5){b*=min(1.,size/1.3);size=clamp(size,1.3,9.);b*=clamp(1.5-gl_Position.w*.026,.25,1.);}
  gl_PointSize=min(size,900.);
  vec3 paint=Tone[tone];if(soft<-.5){paint=mix(vec3(1.,.3,.08),vec3(1.,.93,.82),clamp(-soft-1.,0.,1.));soft=0.;}
  if(Hole>.5&&k>4.5&&k<5.5)b=0.;
  col=paint*b*Fade*Show[tone]*mix(1.,.3,Dim);
}`
const dustFragment=head+`
in vec3 col;in float soft;out vec4 o;
void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;o=vec4(col*(soft>.5?pow(1.-d,2.):smoothstep(1.,.35,d)),1.);}`
const nodeVertex=head+lens+`
layout(location=0) in vec3 p;layout(location=1) in vec3 q;
uniform mat4 M;uniform float Px;uniform vec3 Tone[10];out vec3 col;out float ring;
void main(){gl_Position=M*vec4(bend(p),1.);gl_PointSize=clamp(q.y*Px/gl_Position.w,3.,130.)*(Ghost>.5?.7:1.);
  col=Tone[int(q.x+.5)]*abs(q.z)*clamp(1.6-gl_Position.w*.028,.35,1.)*(Ghost>.5?.3:1.);ring=q.z<0.?1.:0.;}`
// A bright middle in a wide soft halo reads as light without a blur pass over the whole picture.
const nodeFragment=head+`
in vec3 col;in float ring;out vec4 o;
void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;
  float core=smoothstep(.36,.24,d),halo=.34*pow(1.-d,2.2),r=ring*smoothstep(.07,.02,abs(d-.56));
  o=vec4(col*(core+halo+r)+vec3(core*.16)*length(col),1.);}`
const linkVertex=head+lens+`
layout(location=0) in vec2 s;layout(location=1) in vec3 a;layout(location=2) in vec3 b;layout(location=3) in vec3 c;layout(location=4) in vec4 q;
uniform mat4 M;uniform vec2 Size;uniform vec3 Tone[10];out vec3 col;out float t,phase,side,strong;
vec3 on(float u){return bend(mix(mix(a,c,u),mix(c,b,u),u));}
void main(){t=s.x;vec4 p=M*vec4(on(t),1.),n=M*vec4(on(t+.02),1.);
  vec2 d=(n.xy/max(n.w,.1)-p.xy/max(p.w,.1))*Size;d=length(d)>1e-4?normalize(d):vec2(1.,0.);
  p.xy+=vec2(-d.y,d.x)*s.y*q.z/Size*p.w;gl_Position=p;
  col=Tone[int(q.x+.5)]*q.y*clamp(1.6-p.w*.028,.3,1.);phase=q.w;side=s.y;strong=q.z>2.?1.:0.;}`
const linkFragment=head+`
in vec3 col;in float t,phase,side,strong;uniform float T;out vec4 o;
void main(){float run=0.;if(phase>=0.){float d=fract(T*.16+phase)-t;run=d>0.?exp(-d*22.):0.;}
  o=vec4(col*(.55+.45*t+run*mix(5.,2.2,strong))*(1.-side*side*.6),1.);}`

const ease=(t:number)=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2
const lerp=(a:Vec,b:Vec,t:number):Vec=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
type Camera={yaw:number;pitch:number;far:number;at:Vec}

export class Space{
  private canvas=document.createElement('canvas')
  private words=document.createElement('canvas')
  private gl:WebGL2RenderingContext
  private pen:CanvasRenderingContext2D
  private programs:{dust:WebGLProgram;node:WebGLProgram;link:WebGLProgram;sky:WebGLProgram}
  private places=new Map<WebGLProgram,Map<string,WebGLUniformLocation|null>>()
  private shapes:{dust:WebGLVertexArrayObject;node:WebGLVertexArrayObject;link:WebGLVertexArrayObject}
  private buffers:{dust:WebGLBuffer;node:WebGLBuffer;strip:WebGLBuffer;link:WebGLBuffer}
  private tables:WebGLTexture[]
  private rays?:Rays
  private eye:Vec=[0,0,0]
  private axes:Vec[]=[[0,0,1],[1,0,0],[0,1,0]]
  // The clock of the circles. It waits while the pointer is on a part, so the part does not slip away.
  private orbit=0
  private graph?:BrainGraph
  private scene?:World
  private index=new Map<string,number>()
  private from:Vec[]=[]
  private now:Vec[]=[]
  private nodeData=new Float32Array(0)
  private linkData=new Float32Array(0)
  private dustCount=0
  private pending?:Float32Array
  private fade=0
  private morph=1
  private look:Look={hidden:[],focus:'',picked:''}
  private cam:Camera={yaw:0,pitch:.5,far:40,at:[0,0,0]}
  private goal:Camera={yaw:0,pitch:.5,far:20,at:[0,0,0]}
  private time=0
  private last=0
  private frame=0
  private moving=true
  private awake=true
  private dirty=true
  private stage=-1
  private level=0
  private pace:number[]=[]
  // Only the circles moved, so the calm frame rate is enough.
  private idle=false
  private touched=performance.now()
  private hovering=false
  private matrix=new Float32Array(16)
  // The buttons are at the bottom, so the picture sits a little higher.
  private raise=26
  private size={w:0,h:0,dpr:1}
  private watch:ResizeObserver
  drawn=0

  private host?:HTMLElement
  private events!:Events
  constructor(){
    // The names are drawn by the processor: on the graphics chip this small layer took nearly 200 MB.
    const gl=this.canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'}),pen=this.words.getContext('2d',{willReadFrequently:true})
    if(!gl||!pen)throw Error('WebGL tidak tersedia.')
    this.gl=gl;this.pen=pen
    this.programs={dust:this.program(dustVertex,dustFragment),node:this.program(nodeVertex,nodeFragment),link:this.program(linkVertex,linkFragment),sky:this.program(skyVertex,skyFragment)}
    this.tables=[gl.createTexture()!,gl.createTexture()!]
    for(const t of this.tables){gl.bindTexture(gl.TEXTURE_2D,t);const how=t===this.tables[0]?gl.LINEAR:gl.NEAREST;gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,how);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,how);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)}
    const made=()=>gl.createBuffer()!,plan=()=>gl.createVertexArray()!
    this.buffers={dust:made(),node:made(),strip:made(),link:made()};this.shapes={dust:plan(),node:plan(),link:plan()}
    const field=(at:number,count:number,stride:number,offset:number,each=0)=>{gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,count,gl.FLOAT,false,stride*4,offset*4);gl.vertexAttribDivisor(at,each)}
    gl.bindVertexArray(this.shapes.dust);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.dust);field(0,3,DUST,0);field(1,4,DUST,3)
    gl.bindVertexArray(this.shapes.node);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.node);field(0,3,NODE,0);field(1,3,NODE,3)
    gl.bindVertexArray(this.shapes.link);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.strip)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(Array.from({length:SEG+1},(_,i)=>[i/SEG,-1,i/SEG,1]).flat()),gl.STATIC_DRAW);field(0,2,2,0)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.link);field(1,3,LINK,0,1);field(2,3,LINK,3,1);field(3,3,LINK,6,1);field(4,4,LINK,9,1)
    gl.bindVertexArray(null)
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.clearColor(.018,.027,.055,1)
    this.canvas.addEventListener('webglcontextlost',this.gone)
    this.watch=new ResizeObserver(()=>{this.measure();this.ask()})
  }
  open(host:HTMLElement,events:Events){
    clearTimeout(this.later)
    this.host=host;this.events=events;this.level=0;this.pace=[];this.last=0;this.look={hidden:[],focus:'',picked:''}
    host.append(this.canvas,this.words)
    document.addEventListener('visibilitychange',this.wake);window.addEventListener('focus',this.wake);window.addEventListener('blur',this.wake)
    this.awake=!document.hidden&&document.hasFocus()
    this.watch.observe(host);this.measure()
  }
  private gone=(e:Event)=>{e.preventDefault();if(shared===this)shared=undefined;if(this.host)this.events.lost()}
  // Another window in front, such as a game, stops every movement. A still picture stays.
  private wake=()=>{this.awake=!document.hidden&&document.hasFocus();this.last=0;this.pace=[];this.touched=performance.now();this.ask()}
  private later=0
  // Nothing runs after this. Going back and forth uses the same canvas again, because a new or resized one costs the
  // graphics process memory each time. After 15 seconds away everything is let go.
  close(){
    cancelAnimationFrame(this.frame);this.frame=0;this.watch.disconnect();this.host=undefined
    document.removeEventListener('visibilitychange',this.wake);window.removeEventListener('focus',this.wake);window.removeEventListener('blur',this.wake)
    this.graph=undefined;this.scene=undefined;this.weighed=undefined;this.weights.clear();this.index.clear();this.now=[];this.from=[];this.pending=undefined
    this.nodeData=new Float32Array(0);this.linkData=this.nodeData;this.dustCount=0
    for(const b of [this.buffers.dust,this.buffers.node,this.buffers.link]){this.gl.bindBuffer(this.gl.ARRAY_BUFFER,b);this.gl.bufferData(this.gl.ARRAY_BUFFER,4,this.gl.STATIC_DRAW)}
    this.canvas.remove();this.words.remove()
    this.later=window.setTimeout(()=>{
      if(shared===this)shared=undefined
      this.gl.getExtension('WEBGL_lose_context')?.loseContext()
      this.canvas.width=this.canvas.height=this.words.width=this.words.height=1
    },15_000)
  }
  private program(vertex:string,fragment:string){
    const gl=this.gl,program=gl.createProgram()!
    for(const [type,text] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
      const shader=gl.createShader(type)!
      gl.shaderSource(shader,text);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader)
    }
    gl.linkProgram(program)
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Gambar 3D gagal disiapkan: '+(gl.getProgramInfoLog(program)||gl.getAttachedShaders(program)?.map(s=>gl.getShaderInfoLog(s)).join(' ')))
    return program
  }
  private spot(program:WebGLProgram,name:string){
    let known=this.places.get(program)
    if(!known)this.places.set(program,known=new Map())
    if(!known.has(name))known.set(name,this.gl.getUniformLocation(program,name))
    return known.get(name)!
  }
  private measure(){
    if(!this.host)return
    const w=this.host.clientWidth,h=this.host.clientHeight,dpr=Math.min(window.devicePixelRatio||1,this.level?1:1.5)
    this.size={w,h,dpr}
    for(const c of [this.canvas,this.words]){const cw=Math.max(1,Math.round(w*dpr)),ch=Math.max(1,Math.round(h*dpr));if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}}
    this.dirty=true
  }
  private fit(){return Math.max(1,(this.scene?.camera.wide||1.5)/Math.max(.4,this.size.w/Math.max(1,this.size.h)))}

  show(graph:BrainGraph,shape:Shape){
    const fresh=graph!==this.graph,scene=world(shape,graph),old=new Map(this.graph?.nodes.map((n,i)=>[n.id,this.now[i]]))
    this.graph=graph;this.scene=scene;this.index=new Map(graph.nodes.map((n,i)=>[n.id,i]))
    this.from=graph.nodes.map((n,i)=>{
      const known=old.get(n.id)
      if(known)return known
      const up=1-2*(i+.5)/graph.nodes.length,wide=Math.sqrt(1-up*up)
      return [Math.cos(i*2.4)*wide*24,up*24,Math.sin(i*2.4)*wide*24]
    })
    this.now=this.from.slice()
    this.nodeData=new Float32Array(graph.nodes.length*NODE);this.linkData=new Float32Array(graph.links.length*LINK)
    this.pending=scene.dust;this.stage=-1;this.events.stage('')
    const c=scene.camera
    this.goal={yaw:c.yaw,pitch:c.pitch,far:c.far*this.fit(),at:c.target}
    if(fresh)this.cam={...this.goal,yaw:c.yaw-1.1,far:this.goal.far*1.9}
    else this.cam.yaw=c.yaw+Math.atan2(Math.sin(this.cam.yaw-c.yaw),Math.cos(this.cam.yaw-c.yaw))
    this.morph=this.moving?0:1
    if(!this.moving)this.settle()
    this.touch()
  }
  private settle(){this.morph=1;this.cam={...this.goal};if(this.pending)this.pour();this.fade=1;this.dirty=true}
  see(look:Look){
    const flew=look.picked!==this.look.picked
    this.look=look;this.dirty=true
    if(flew)this.fly()
    this.touch()
  }
  // The camera goes to the chosen part, and back to the whole picture when nothing is chosen.
  private fly(){
    if(!this.scene)return
    const c=this.scene.camera,i=this.index.get(this.look.picked),spot=i===undefined?undefined:this.scene.hole?this.now[i]:this.scene.at.get(this.look.picked)
    // Near a hole the camera only leans over. Flying to a part could end inside the hole.
    if(this.scene.hole){this.goal={...this.goal,at:spot?lerp(c.target,spot,.16):c.target,far:c.far*this.fit()*(spot?.84:1)};if(!this.moving)this.cam={...this.goal};return}
    this.goal=spot&&this.look.picked!=='inti'?{...this.goal,at:lerp(c.target,spot,.82),far:Math.min(this.goal.far,c.far*this.fit()*.56)}:{...this.goal,at:c.target,far:c.far*this.fit()}
    if(!this.moving)this.cam={...this.goal}
  }
  home(){if(!this.scene)return;const c=this.scene.camera;this.goal={yaw:this.cam.yaw+Math.atan2(Math.sin(c.yaw-this.cam.yaw),Math.cos(c.yaw-this.cam.yaw)),pitch:c.pitch,far:c.far*this.fit(),at:c.target};if(!this.moving)this.cam={...this.goal};this.touch()}
  zoom(by:number){this.goal.far=Math.min(48,Math.max(this.scene?.hole?9:3.5,this.goal.far/by));if(!this.moving)this.cam.far=this.goal.far;this.touch()}
  turn(dx:number,dy:number){
    this.goal.yaw+=dx;this.goal.pitch=Math.min(1.45,Math.max(-.6,this.goal.pitch+dy))
    this.cam.yaw=this.goal.yaw;this.cam.pitch=this.goal.pitch;this.touch()
  }
  motion(on:boolean){this.moving=on;if(on){if(this.level>2){this.level=2;this.pace=[]}}else if(this.scene)this.settle();this.last=0;this.touch()}
  hold(on:boolean){this.hovering=on}
  private touch(){this.touched=performance.now();this.dirty=true;this.ask()}
  private ask(){if(this.host&&!this.frame)this.frame=requestAnimationFrame(this.tick)}

  private pour(){
    const gl=this.gl
    // Weak machines get fewer grains. The order is mixed so that a part of the dust still draws the whole shape.
    const all=this.pending!,count=all.length/DUST,step=this.level>1?4:this.level?2:1,kept=new Float32Array(Math.ceil(count/step)*DUST)
    for(let i=0,k=0;i<count;i+=step,k++)kept.set(all.subarray(i*DUST,i*DUST+DUST),k*DUST)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.dust);gl.bufferData(gl.ARRAY_BUFFER,kept,gl.STATIC_DRAW)
    this.dustCount=kept.length/DUST;this.pending=undefined;this.fade=0
  }
  private tick=(at:number)=>{
    this.frame=0
    const alive=this.moving&&this.awake
    const busy=this.morph<1||this.fade<1||!!this.pending||Math.abs(this.goal.far-this.cam.far)>.01||Math.hypot(...this.goal.at.map((v,i)=>v-this.cam.at[i]))>.01||Math.abs(this.goal.yaw-this.cam.yaw)>.002||Math.abs(this.goal.pitch-this.cam.pitch)>.002
    // Nobody touched it for three minutes: keep the picture, stop the work.
    const ambient=alive&&at-this.touched<180_000
    if(!ambient&&!this.dirty&&!(alive&&busy)){this.last=0;return}
    if(ambient||alive&&busy)this.ask()
    if((!this.dirty||this.idle&&ambient)&&!busy&&this.last&&at-this.last<30)return
    const step=this.last?Math.min(.1,(at-this.last)/1000):.016
    if(this.last&&ambient&&!busy&&(!this.dirty||this.idle))this.rate(at-this.last)
    this.last=at
    if(alive){
      this.time+=step
      if(this.scene?.rings&&!this.hovering&&!this.look.picked&&this.morph>=1){this.orbit+=step;this.dirty=true;this.idle=true}else this.idle=false
      if(!this.hovering&&!this.look.picked){this.goal.yaw+=step*.05;this.cam.yaw+=step*.05}
      const pull=1-Math.exp(-step*4.2)
      this.cam.yaw+=(this.goal.yaw-this.cam.yaw)*(1-Math.exp(-step*9));this.cam.pitch+=(this.goal.pitch-this.cam.pitch)*pull;this.cam.far+=(this.goal.far-this.cam.far)*pull;this.cam.at=lerp(this.cam.at,this.goal.at,pull)
      if(this.morph<1){this.morph=Math.min(1,this.morph+step/1.7);this.dirty=true}
      if(this.pending){this.fade-=step*3.5;if(this.fade<=0)this.pour()}else if(this.fade<1)this.fade=Math.min(1,this.fade+step*.9)
    }else if(this.scene&&(this.pending||this.morph<1))this.settle()
    this.render()
  }
  // Three slow stretches in a row take away detail, and at the end the movement itself.
  private rate(ms:number){
    this.pace.push(ms)
    if(this.pace.length<45)return
    const mean=this.pace.reduce((a,b)=>a+b,0)/this.pace.length;this.pace=[]
    if(mean<58)return
    this.level++
    if(this.level>2){this.events.slow();return}
    this.measure()
    if(this.scene){this.pending=this.scene.dust;this.pour();this.fade=1}
  }
  private fill(){
    const graph=this.graph!,scene=this.scene!,{hidden,focus,picked,lit}=this.look,tone=new Map(graph.groups.map((g,i)=>[g.id,i]))
    const shown=(n:BrainNode)=>n.id==='inti'||!hidden.includes(n.group)
    const here=(id:string)=>this.stage>=0&&scene.near.get(id)===this.stage
    graph.nodes.forEach((n,i)=>{
      const wait=(i*.618034%1)*.35,t=ease(Math.min(1,Math.max(0,(this.morph-wait)/(1-.35))))
      const home=placeOf(scene,n,tone.get(n.group)??-1,this.orbit),p=this.now[i]=this.morph>=1?home:lerp(this.from[i],home,t)
      const on=!lit||lit.has(n.id),ring=n.hub||n.id===picked||n.id===focus||scene.stages.includes(n.id)
      const light=!shown(n)||n.id==='inti'&&scene.hole?0:lit?(on?1.25:.1):here(n.id)?1.5:scene.stages.length?(scene.near.has(n.id)?.6:.26):.82
      const size=n.id==='inti'?1:n.id===picked||n.id===focus?1.15:n.hub?.85:lit&&on?.72:here(n.id)?.68:.42+Math.min(.3,(this.weight.get(n.id)||0)*.012)
      this.nodeData.set([...p,n.id==='inti'?8:tone.get(n.group)??9,size,ring?-Math.max(light,1e-4):light],i*NODE)
    })
    graph.links.forEach((l,i)=>{
      const a=this.index.get(l.from)!,b=this.index.get(l.to)!,from=graph.nodes[a],to=graph.nodes[b],seen=shown(from)&&shown(to)
      const strong=!!focus&&(l.from===focus||l.to===focus),step=here(l.from)&&here(l.to)
      const light=!seen?0:strong?.6:lit?.012:l.kind==='alur'?.5:step?.4:l.kind==='isi'?(l.from==='inti'?.13:.035):scene.stages.length?.035:.075
      const p=this.now[a],r=this.now[b],c:Vec=l.kind==='alur'&&scene.stages.length?[(p[0]+r[0])*.525,(p[1]+r[1])/2,(p[2]+r[2])*.525]:scene.bend(p,r)
      this.linkData.set([...this.now[a],...this.now[b],...c,from.id==='inti'?8:tone.get(from.group)??9,light,strong?2.4:l.kind==='alur'?1.6:1,strong||step||l.kind==='alur'||!lit&&l.kind!=='isi'&&i%3===0?i*.618034%1:-1],i*LINK)
    })
    const gl=this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.node);gl.bufferData(gl.ARRAY_BUFFER,this.nodeData,gl.DYNAMIC_DRAW)
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers.link);gl.bufferData(gl.ARRAY_BUFFER,this.linkData,gl.DYNAMIC_DRAW)
  }
  private weighed?:BrainGraph
  private weights=new Map<string,number>()
  private get weight(){
    if(this.weighed!==this.graph){this.weighed=this.graph;this.weights=new Map();for(const l of this.graph!.links)if(l.kind!=='isi')for(const id of [l.from,l.to])this.weights.set(id,(this.weights.get(id)||0)+1)}
    return this.weights
  }
  private aim(){
    const {yaw,pitch,far,at}=this.cam,{w,h}=this.size,cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw)
    // The eye looks along f, with r to the right and u up.
    const f:Vec=[-cp*sy,-sp,-cp*cy],r:Vec=[cy,0,-sy],u:Vec=[-sp*sy,cp,-sp*cy],eye:Vec=[at[0]-f[0]*far,at[1]-f[1]*far,at[2]-f[2]*far]
    const s=1/Math.tan(FOV/2),sx=s*h/w,dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],n=.1,z=150
    const m=this.matrix
    for(let i=0;i<3;i++){m[i*4]=r[i]*sx;m[i*4+1]=u[i]*s;m[i*4+2]=f[i]*(z+n)/(z-n);m[i*4+3]=f[i]}
    for(const k of [0,4,8])m[k+1]+=m[k+3]*this.raise*2/h
    m[12]=-dot(r,eye)*sx;m[13]=-dot(u,eye)*s-dot(f,eye)*this.raise*2/h;m[14]=-dot(f,eye)*(z+n)/(z-n)-2*z*n/(z-n);m[15]=-dot(f,eye)
    this.eye=eye;this.axes=[f,r,u]
  }
  // The table of rays is made again only when the distance to the hole changed enough to see.
  private light(){
    const gl=this.gl,far=Math.max(4,Math.hypot(...this.eye))
    if(!this.rays||Math.abs(far/this.rays.from-1)>.004){
      this.rays=rays(far,this.rays)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tables[1]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,WAYS,1,0,gl.RG,gl.FLOAT,this.rays.ends)
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tables[0]);gl.texImage2D(gl.TEXTURE_2D,0,gl.R16F,WAYS,TURNS,0,gl.RED,gl.FLOAT,this.rays.u)
    }
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.tables[1]);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.tables[0])
  }
  // The same bending as in the shaders, so names and clicks are where the part is seen.
  private bent(p:Vec):Vec{
    const r=Math.hypot(...p),far=Math.hypot(...this.eye)
    if(!this.scene?.hole||!this.rays||r<1.35)return p
    const e=this.eye.map(v=>v/far) as Vec,n=p.map(v=>v/r) as Vec,c=Math.max(-1,Math.min(1,n[0]*e[0]+n[1]*e[1]+n[2]*e[2])),side=n.map((v,i)=>v-e[i]*c) as Vec,wide=Math.hypot(...side),angle=seen(this.rays,Math.acos(c),r)
    if(angle===undefined||wide<1e-4)return p
    const away=Math.hypot(p[0]-this.eye[0],p[1]-this.eye[1],p[2]-this.eye[2]),s=Math.sin(angle)/wide,q=Math.cos(angle)
    return this.eye.map((v,i)=>v+(side[i]*s-e[i]*q)*away) as Vec
  }
  private flat(at:Vec){
    const p=this.bent(at),m=this.matrix,w=m[3]*p[0]+m[7]*p[1]+m[11]*p[2]+m[15]
    if(w<.2)return undefined
    return {x:((m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12])/w+1)/2*this.size.w,y:(1-(m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13])/w)/2*this.size.h,w}
  }
  private render(){
    const {gl,scene,graph}=this
    if(!scene||!graph||!this.size.w||!this.size.h||gl.isContextLost())return
    const steps=scene.stages.length,head=steps?this.time/STAGE_SECONDS/steps%1:0
    if(steps&&this.morph>=1){
      const stage=Math.floor(head*steps)
      if(stage!==this.stage){this.stage=stage;this.dirty=true;this.events.stage(scene.stages[stage])}
    }
    if(this.dirty){this.fill();this.dirty=false}
    this.drawn++
    this.aim()
    if(scene.hole)this.light()
    const {dpr,w,h}=this.size,px=h*dpr/(2*Math.tan(FOV/2)),show=[...graph.groups.map(g=>this.look.hidden.includes(g.id)?0:1),...Array(10).fill(1)].slice(0,10)
    gl.viewport(0,0,this.canvas.width,this.canvas.height);gl.clear(gl.COLOR_BUFFER_BIT)
    if(scene.hole){
      const {sky}=this.programs,at=(name:string)=>this.spot(sky,name),s=Math.tan(FOV/2)
      gl.useProgram(sky);gl.disable(gl.BLEND);gl.uniform1i(at('Rays'),0);gl.uniform1i(at('Ends'),1)
      gl.uniform3fv(at('Eye'),this.eye);gl.uniform3fv(at('F'),this.axes[0]);gl.uniform3fv(at('R'),this.axes[1]);gl.uniform3fv(at('U'),this.axes[2])
      gl.uniform2f(at('Scale'),s*w/h,s);gl.uniform2f(at('Grip'),this.rays!.grip,this.rays!.widest);gl.uniform1f(at('T'),this.time);gl.uniform1f(at('Raise'),this.raise*2/h)
      gl.uniform1f(at('Fade'),Math.max(0,this.fade)*(this.look.lit?.6:1));gl.uniform1f(at('White'),scene.hole==='putih'?1:0)
      gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.BLEND)
    }
    const begin=(program:WebGLProgram)=>{gl.useProgram(program);gl.uniformMatrix4fv(this.spot(program,'M'),false,this.matrix);gl.uniform3fv(this.spot(program,'Tone'),tones.flat());gl.uniform1f(this.spot(program,'T'),this.time);gl.uniform1f(this.spot(program,'Px'),px)
      gl.uniform1i(this.spot(program,'Rays'),0);gl.uniform1f(this.spot(program,'Hole'),scene.hole?1:0);gl.uniform1f(this.spot(program,'Ghost'),0);gl.uniform3fv(this.spot(program,'Eye'),this.eye);if(this.rays)gl.uniform2f(this.spot(program,'Grip'),this.rays.grip,this.rays.widest)}
    const {dust,node,link}=this.programs
    begin(dust);gl.uniform3fv(this.spot(dust,'Core'),this.now[this.index.get('inti')!]||[0,0,0]);gl.uniform1f(this.spot(dust,'Fade'),Math.max(0,this.fade));gl.uniform1f(this.spot(dust,'Head'),head)
    gl.uniform1f(this.spot(dust,'Dim'),this.look.lit?1:0);gl.uniform1fv(this.spot(dust,'Show'),show)
    if(scene.rings?.length){gl.uniform1f(this.spot(dust,'Orbit'),this.orbit);gl.uniform4fv(this.spot(dust,'Ring'),scene.rings.slice(0,7).flatMap(g=>[...g.up,g.speed]))}
    gl.bindVertexArray(this.shapes.dust);gl.drawArrays(gl.POINTS,0,this.dustCount)
    begin(link);gl.uniform2f(this.spot(link,'Size'),w,h)
    gl.bindVertexArray(this.shapes.link);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(SEG+1)*2,graph.links.length)
    begin(node);gl.bindVertexArray(this.shapes.node);gl.drawArrays(gl.POINTS,0,graph.nodes.length)
    if(scene.hole&&!this.level){gl.uniform1f(this.spot(node,'Ghost'),1);gl.drawArrays(gl.POINTS,0,graph.nodes.length)}
    gl.bindVertexArray(null)
    this.names()
  }
  private names(){
    const {pen:c,graph,scene}=this,{w,h,dpr}=this.size,{hidden,focus,lit}=this.look
    c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h)
    if(this.morph<.75)return
    c.globalAlpha=Math.min(1,(this.morph-.75)*4)
    const close=this.cam.far<scene!.camera.far*.5,rows:{text:string;x:number;y:number;rank:number;far:number}[]=[]
    graph!.nodes.forEach((n,i)=>{
      if(n.id!=='inti'&&hidden.includes(n.group))return
      const step=scene!.stages.indexOf(n.id)
      const rank=n.id===focus?0:step>=0&&step===this.stage&&!lit?0:lit?.has(n.id)?(n.hub?2:3):lit?9:n.id==='inti'?1:n.hub?(scene!.stages.length?9:2):step>=0?3:close?4:9
      if(rank>8)return
      const p=this.flat(this.now[i])
      if(!p||p.x<0||p.y<0||p.x>w||p.y>h||rank===4&&p.w>this.cam.far*1.15)return
      rows.push({text:n.title,x:p.x,y:p.y+(n.hub?-15:n.id==='inti'?30:13),rank,far:p.w})
    })
    const taken:number[][]=[]
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';c.lineWidth=4;c.strokeStyle='rgba(5,8,16,.82)'
    for(const n of rows.sort((a,b)=>a.rank-b.rank||a.far-b.far).slice(0,90)){
      const text=n.text.length>32?n.text.slice(0,31)+'…':n.text
      c.font=(n.rank<3?'600 13px':'11.5px')+' "Segoe UI Variable","Segoe UI",sans-serif'
      const half=c.measureText(text).width/2+4,box=[n.x-half,n.y-9,n.x+half,n.y+9]
      if(n.rank&&taken.some(t=>box[0]<t[2]&&box[2]>t[0]&&box[1]<t[3]&&box[3]>t[1]))continue
      taken.push(box);c.strokeText(text,n.x,n.y);c.fillStyle=n.rank<3?'#f2f5fb':'#b9c5da';c.fillText(text,n.x,n.y)
    }
    c.globalAlpha=1
  }
  hit(x:number,y:number){
    if(!this.graph||!this.scene)return ''
    let best='',far=1
    this.graph.nodes.forEach((n,i)=>{
      if(n.id!=='inti'&&this.look.hidden.includes(n.group))return
      const p=this.flat(this.now[i])
      if(!p)return
      const d=Math.hypot(p.x-x,p.y-y)/(n.id==='inti'?(this.scene!.hole?Math.max(26,.8*this.size.h/(2*Math.tan(FOV/2))*2.6/p.w):26):Math.max(10,130/p.w))+p.w*.002
      if(d<far){far=d;best=n.id}
    })
    return best
  }
}

// One drawing context is used again when the page is opened again soon.
let shared:Space|undefined
export function openSpace(host:HTMLElement,events:Events){
  shared??=new Space()
  shared.open(host,events)
  return shared
}
