// Laptops with their own store, for the lesson sync tests. post(user,rows) is the cloud, real or stand-in.
const {createSelfLearning}=require('../electron/self-learning.cjs')
const user=text=>({role:'user',text}),good={role:'assistant',text:'Oke.'}
let stamp=0
const clock={now:Date.now()-1e6}
function laptop(post,{store={},skew=0,apps=['Spotify']}={}){
  const chats=[],device={store:()=>store,chats,online:true,changes:0}
  device.learn=createSelfLearning({read:async()=>structuredClone(store),write:async value=>{store=structuredClone(value)},chats:async()=>chats,
    apps:async()=>apps.map(Name=>({Name,AppID:Name})),now:()=>(clock.now+=1000)+skew,changed:()=>{device.changes++}})
  device.sync=(owner,all=true)=>device.learn.sync({owner,all,post:async rows=>{if(!device.online)throw Error('offline');return post(owner,rows)}})
  // A chat on this laptop in which the person corrects one sentence.
  device.correct=async(said,means)=>{const chat={id:'chat-'+ ++stamp,updatedAt:(clock.now+=1000)+skew,title:'x',messages:[user(said),good,user('maksudku '+means),good]};chats.push(chat);await device.learn.round();return chat.id}
  device.means=async said=>(await device.learn.apply(said))?.text||null
  device.rows=async()=>(await device.learn.view()).rows
  return device
}
module.exports={laptop,clock}
