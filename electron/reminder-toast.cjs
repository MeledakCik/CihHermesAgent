const {Notification}=require('electron')
const {createCard,hushed}=require('./reminder-card.cjs')
const {lengthText,clockText}=require('./reminder-time.cjs')
// Windows keeps an alarm on screen and repeats its sound until a button is pressed.
// oxlint-disable-next-line no-control-regex
const escape=text=>String(text).replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const heads={alarm:'Alarm',timer:'Waktu habis',reminder:'Pengingat'}
const isLoud=({kind,late})=>kind!=='reminder'&&!late
const noteText=({kind,late,at})=>late?'Terlewat '+lengthText(late)+' lalu, seharusnya jam '+clockText(at)+'.':heads[kind]+' · Cik Hermes'
function toastXml({id,kind,title,late=0,at}){
  const loud=isLoud({kind,late})
  const button=(name,op)=>'<action content="'+name+'" activationType="foreground" arguments="type=action&#38;action='+(op==='snooze'?0:1)+'&#38;tag='+escape(id)+'&#38;cik='+op+'&#38;rid='+escape(id)+'"/>'
  return '<toast scenario="'+(loud?'alarm':'reminder')+'" launch="type=click&#38;tag='+escape(id)+'&#38;cik=open&#38;rid='+escape(id)+'"><visual><binding template="ToastGeneric">'+
    '<text>'+escape(title)+'</text><text>'+escape(noteText({kind,late,at}))+'</text></binding></visual>'+
    '<audio src="ms-winsoundevent:'+(loud?'Notification.Looping.Alarm" loop="true':'Notification.Reminder')+'"/>'+
    '<actions>'+button('Tunda 10 menit','snooze')+button('Selesai','done')+'</actions></toast>'
}
// The card in the corner takes over when Windows cannot show the notification or keeps it silent.
function createToasts({onSnooze,onOpen,quiet=hushed}){
  const shown=new Map()
  const finish=(op,id)=>{
    shown.get(id)?.close();shown.delete(id);card.remove(id)
    if(op==='snooze')onSnooze(id)
    else if(op==='open')onOpen()
  }
  const card=createCard({act:finish})
  if(process.platform==='win32')Notification.handleActivation?.(details=>{
    const args=new URLSearchParams(String(details.arguments||'')),id=args.get('rid')
    if(id&&/^[0-9a-f-]{36}$/i.test(id))finish(args.get('cik'),id)
  })
  return {
    show(row){
      const fallback=()=>card.show({id:row.id,title:row.title,note:noteText(row),loud:isLoud(row)})
      if(!Notification.isSupported())return fallback()
      const note=new Notification({id:row.id,toastXml:toastXml(row)})
      note.on('failed',fallback)
      // Kept here because a notification that is garbage collected stops answering its buttons.
      shown.set(row.id,note)
      if(shown.size>30)shown.delete(shown.keys().next().value)
      note.show()
      void quiet().then(hidden=>{if(hidden&&shown.has(row.id))fallback()})
    },
    dispose:()=>card.dispose(),
  }
}
module.exports={createToasts,toastXml}
