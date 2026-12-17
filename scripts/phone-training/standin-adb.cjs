// A stand-in for the TECNO SPARK 20C, used while the real phone is charging. It answers the same adb calls as
// electron/adb.cjs with screens recorded from the real phone (fixtures/tecno-*.xml) or built to its layout (WhatsApp,
// with made-up names), and waits as long as the real phone did: a layout dump 2.8 s, a screen hash 0.5 s, dumpsys
// 0.27 s, any adb call 0.14 s. `legacy:true` leaves out the quick-read calls, to time the old way of reading.
const fs=require('node:fs'),path=require('node:path')
const fixtures=path.join(__dirname,'fixtures')
const read=name=>fs.readFileSync(path.join(fixtures,name),'utf8')

const node=(a,children='')=>'<node index="0" text="'+(a.text||'')+'" resource-id="'+(a.id?(a.pkg||'com.whatsapp')+':id/'+a.id:'')+'" class="android.'+(a.cls||'widget.TextView')+'" package="'+(a.pkg||'com.whatsapp')+'" content-desc="'+(a.desc||'')+'" checkable="false" checked="false" clickable="'+!!a.click+'" enabled="true" focusable="'+!!a.click+'" focused="false" scrollable="'+!!a.scroll+'" long-clickable="'+!!a.click+'" password="false" selected="'+!!a.selected+'" bounds="'+a.bounds+'"'+(children?'>'+children+'</node>':' />')
const box=(x1,y1,x2,y2)=>'['+x1+','+y1+']['+x2+','+y2+']'

// WhatsApp's chat list as the TECNO shows it: the window is cut 80 px short, so the bottom bar is a 6 px strip whose
// labels have no size (the same thing the real Clock app showed). Names and messages are made up.
const people=[
  {name:'Budi Santoso',time:'10.42',unread:3,preview:'Nanti sore jadi ketemu?'},
  {name:'Grup Kelas 12 IPA',time:'10.15',unread:27,preview:'Rina: PR fisika dikumpul besok',muted:true},
  {name:'Mama',time:'09.58',unread:0,preview:'Iya nak, hati-hati',mine:true},
  {name:'Toko Sinar Jaya',time:'08.30',unread:1,preview:'Pesanan Anda sudah dikirim'},
  {name:'Dewi Lestari',time:'Kemarin',unread:0,preview:'Makasih ya!'},
  {name:'Pak RT',time:'Kemarin',unread:0,preview:'Oke, siap',mine:true},
  {name:'Andi Wijaya',time:'Senin',unread:2,preview:'Bro, jadi main?'},
  {name:'Kurir Paket',time:'Senin',unread:0,preview:'Paket sudah di depan'},
  {name:'Sari',time:'14/12/26',unread:0,preview:'Foto',mine:true},
  {name:'Tante Lina',time:'13/12/26',unread:5,preview:'Jangan lupa arisan minggu depan'},
  {name:'Komunitas Sepeda',time:'12/12/26',unread:0,preview:'Gowes Minggu pagi',muted:true},
]
function whatsapp(page,pkg='com.whatsapp'){
  const rows=people.slice(page*7,page*7+7).map((p,i)=>{
    const y=330+i*150
    const parts=[
      node({pkg,id:'conversations_row_contact_name',text:p.name,bounds:box(170,y+22,520,y+70)}),
      node({pkg,id:'conversations_row_date',text:p.time,bounds:box(560,y+22,690,y+60)}),
      ...(p.mine?[node({pkg,id:'status_indicator',cls:'widget.ImageView',desc:'Dibaca',bounds:box(170,y+82,200,y+112)})]:[]),
      node({pkg,id:'single_msg_tv',text:p.preview,bounds:box(p.mine?205:170,y+78,600,y+118)}),
      ...(p.unread?[node({pkg,id:'conversations_row_message_count',text:String(p.unread),desc:p.unread+' pesan belum dibaca',bounds:box(640,y+80,690,y+120)})]:[]),
      ...(p.muted?[node({pkg,id:'mute_indicator',cls:'widget.ImageView',desc:'Dibisukan',bounds:box(600,y+82,630,y+112)})]:[]),
    ].join('')
    return node({pkg,id:'contact_row_container',cls:'widget.RelativeLayout',click:true,bounds:box(0,y,720,y+150)},
      node({pkg,id:'contact_photo',cls:'widget.ImageView',click:true,desc:'Foto profil',bounds:box(30,y+25,140,y+125)})+parts)
  }).join('')
  const tabs=['Chat','Pembaruan','Komunitas','Panggilan'].map((t,i)=>node({pkg,id:'navigation_bar_item',cls:'widget.FrameLayout',bounds:box(i*180,1468,i*180+180,1474)},
    node({pkg,id:'navigation_bar_item_icon_view',cls:'widget.ImageView',click:true,desc:t,selected:i===0,bounds:'[0,0][0,0]'})+node({pkg,id:'navigation_bar_item_small_label_view',text:t,selected:i===0,bounds:'[0,0][0,0]'})))
  const top=node({pkg,text:pkg==='com.whatsapp'?'WhatsApp':'WhatsApp Business',bounds:box(34,100,400,150)})+
    node({pkg,id:'menuitem_camera',cls:'widget.ImageButton',click:true,desc:'Kamera',bounds:box(520,90,600,170)})+node({pkg,id:'menuitem_overflow',cls:'widget.ImageView',click:true,desc:'Opsi lainnya',bounds:box(620,90,700,170)})+
    node({pkg,id:'search_bar',cls:'widget.TextView',click:true,text:'Tanya Meta AI atau Cari',bounds:box(20,190,700,270)})+
    (page===0?node({pkg,id:'archived_row',cls:'widget.LinearLayout',click:true,bounds:box(0,280,720,330)},node({pkg,text:'Diarsipkan',bounds:box(170,285,400,325)})+node({pkg,text:'4',bounds:box(640,285,690,325)})):'')
  return '<?xml version=\'1.0\' encoding=\'UTF-8\' standalone=\'yes\' ?><hierarchy rotation="0">'+node({pkg,cls:'widget.FrameLayout',bounds:box(0,0,720,1474)},
    top+node({pkg,id:'list',cls:'widget.ListView',scroll:true,bounds:box(0,280,720,1380)},rows)+node({pkg,id:'navigation_bar',cls:'widget.LinearLayout',bounds:box(0,1468,720,1474)},tabs))+'</hierarchy>'
}
function openChat(name){
  const pkg='com.whatsapp'
  return '<?xml version=\'1.0\' encoding=\'UTF-8\' standalone=\'yes\' ?><hierarchy rotation="0">'+node({pkg,cls:'widget.FrameLayout',bounds:box(0,0,720,1474)},
    node({pkg,id:'back',cls:'widget.ImageButton',click:true,desc:'Kembali',bounds:box(0,90,80,170)})+node({pkg,id:'conversation_contact_name',text:name,bounds:box(170,100,500,150)})+
    node({pkg,id:'entry',cls:'widget.EditText',click:true,text:'Pesan',bounds:box(20,1380,600,1460)})+node({pkg,id:'voice_note_btn',cls:'widget.ImageButton',click:true,desc:'Pesan suara',bounds:box(610,1380,700,1460)}))+'</hierarchy>'
}
const home=()=>'<?xml version=\'1.0\' encoding=\'UTF-8\' standalone=\'yes\' ?><hierarchy rotation="0">'+node({pkg:'com.transsion.hilauncher',cls:'widget.FrameLayout',bounds:box(0,0,720,1474)},
  ['Telepon','Pesan','Chrome','Kamera','Play Store','Sosmed'].map((t,i)=>node({pkg:'com.transsion.hilauncher',cls:'widget.TextView',click:true,text:t,desc:t,bounds:box(20+(i%4)*175,1100+Math.floor(i/4)*200,175+(i%4)*175,1280+Math.floor(i/4)*200)})).join(''))+'</hierarchy>'

function createStandin({legacy=false,speed=1,overlay=true}={}){
  const wait=ms=>new Promise(r=>setTimeout(r,Math.round(ms*speed)))
  const sent=[],timings={dumps:0,hashes:0,calls:0}
  const clock=read('tecno-clock-timer.xml')
  const s={app:'com.transsion.hilauncher',page:0,chat:'',clockTab:'Timer',awake:true}
  const screen=()=>{
    if(s.app==='com.whatsapp'||s.app==='com.whatsapp.w4b')return s.chat?openChat(s.chat):whatsapp(s.page,s.app)
    if(s.app==='com.transsion.deskclock')return clock.replace(/selected="true"/g,'selected="false"').replace(new RegExp('(text="'+s.clockTab+'" resource-id="com.transsion.deskclock:id/os_foot_opt_bar_item_text"[^>]*?)selected="false"'),'$1selected="true"')
    if(s.app==='com.transsion.calculator')return read('tecno-calculator.xml')
    return home()
  }
  // A screen's “pixels”: the same screen gives the same hash.
  const hash=()=>require('node:crypto').createHash('md5').update(screen()+s.clockTab).digest('hex')
  const call=async ms=>{timings.calls++;await wait(140+(ms||0))}
  const focus=()=>'mCurrentFocus=Window{abc1 u0 '+s.app+'/.Main}\n    mAwake='+s.awake+'\n    mShowingLockscreen=false'
  const windows=()=>focus()+'\n  Window #3 Window{abc1 u0 '+s.app+'/.Main}:\n    mOwnerUid=10001 package='+s.app+' appop=NONE\n    mAttrs={(0,0)(fillxfill) ty=BASE_APPLICATION\n    Frames: parent=[0,80][720,1554] display=[0,80][720,1554] frame=[0,80][720,1554] last=[0,80][720,1554]\n    isVisible=true'+
    (overlay?'\n  Window #5 Window{ad59b2 u0 com.shopee.foody.driver.id}:\n    mOwnerUid=10327 package=com.shopee.foody.driver.id appop=SYSTEM_ALERT_WINDOW\n    mAttrs={(0,1324)(58x58) gr=BOTTOM START CENTER ty=APPLICATION_OVERLAY fmt=TRANSLUCENT\n    Frames: parent=[0,80][720,1554] display=[0,80][720,1554] frame=[0,172][58,230] last=[0,172][58,230]\n    isVisible=true':'')
  // Which element of the current screen is under a tap, and what that does.
  function tapAt(x,y){
    const xml=screen()
    if(s.app.startsWith('com.whatsapp')&&!s.chat){
      const i=Math.floor((y-330)/150)+s.page*7
      if(y>=330&&y<1380&&people[i])s.chat=people[i].name
      return
    }
    if(s.app==='com.transsion.deskclock'&&y>1468&&y<1554)s.clockTab=['Alarm','Jam dunia','Timer','Stopwatch'][Math.min(3,Math.floor((x-14)/173))]
    if(s.app==='com.transsion.hilauncher'){
      const m=[...xml.matchAll(/text="([^"]+)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/g)].find(m=>x>=+m[2]&&x<=+m[4]&&y>=+m[3]&&y<=+m[5])
      if(m?.[1]==='Chrome')s.app='com.android.chrome'
    }
  }
  const adb={
    file:'standin',sent,timings,phone:s,
    devices:async()=>{await call();return [{serial:'10841153CT003571',state:'device',model:'TECNO BG7n',wireless:false}]},
    packages:async()=>{await call(300);return ['com.whatsapp','com.transsion.deskclock','com.transsion.calculator','com.android.chrome','com.android.settings','com.transsion.hilauncher','com.google.android.youtube']},
    state:async()=>{await call(130);return {pkg:s.app,awake:s.awake,locked:false}},
    layout:async()=>{await call(2650);timings.dumps++;return screen()},
    shell:async(serial,cmd)=>{await call();sent.push(['shell',cmd]);return /get system show_touches/.test(cmd)?'0\n':''},
    screenshot:async()=>{await call(800);return fs.readFileSync(path.join(fixtures,'tecno-clock-timer.png'))},
    wake:async()=>{await call();s.awake=true},
    launch:async(serial,pkg)=>{await call(250);sent.push(['launch',pkg]);s.app=pkg;s.page=0;s.chat=''},
    intent:async(serial,action)=>{await call(250);sent.push(['intent',action]);s.app='com.android.settings'},
    tap:async(serial,x,y)=>{await call();sent.push(['tap',Math.round(x),Math.round(y)]);tapAt(x,y)},
    hold:async(serial,x,y)=>{await call(700);sent.push(['hold',Math.round(x),Math.round(y)])},
    swipe:async(serial,a,b)=>{await call(350);sent.push(['swipe']);if(s.app.startsWith('com.whatsapp')&&!s.chat&&b.y<a.y&&s.page<1)s.page++},
    type:async(serial,text)=>{await call();sent.push(['type',text])},
    clear:async()=>{await call();sent.push(['clear'])},
    key:async(serial,name)=>{await call();sent.push(['key',name]);if(name==='beranda'){s.app='com.transsion.hilauncher';s.chat=''}else if(name==='kembali'){if(s.chat)s.chat='';else s.app='com.transsion.hilauncher'}},
  }
  if(!legacy)Object.assign(adb,{
    geometry:async()=>({w:720,h:1612,header:16,top:80,skip:230416}),
    glance:async()=>{await call(130+360);timings.hashes++;return {pkg:s.app,awake:s.awake,locked:false,hash:hash()}},
    // first hash a second into the dump, second right after: the stand-in's screens hold still, so they match.
    snapshot:async()=>{await call(2650+360+270);timings.dumps++;timings.hashes+=2;const h=hash();return {pkg:s.app,awake:s.awake,locked:false,...require('../../electron/adb.cjs').readWindows(windows()),first:h,hash:h,xml:screen()}},
    strip:async()=>{await call(80);return null},
    forget:async()=>{await call()},
  })
  return adb
}
module.exports={createStandin,whatsapp,people,openChat}
