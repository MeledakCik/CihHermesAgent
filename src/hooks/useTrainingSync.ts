import { useEffect } from 'react'
import { supabase } from '../supabase'

export function useTrainingSync(folder?:string, run?:string|null) {
  useEffect(()=>{
    const auth=supabase?.auth
    if(!auth || !folder) return
    const {data}=auth.onAuthStateChange((_,session)=>{
      void window.hermes.trainingAuth(session?.user.id || '',session?.access_token || '').catch(()=>{})
    })
    const sync=()=>{void window.hermes.trainingPanel('sync').catch(()=>{})}
    const timer=setInterval(sync,180000)
    window.addEventListener('online',sync)
    return ()=>{clearInterval(timer);window.removeEventListener('online',sync);data.subscription.unsubscribe()}
  },[folder])
  useEffect(()=>{
    if(run || !folder)return
    const timer=setTimeout(()=>{void window.hermes.trainingPanel('sync').catch(()=>{})},1800)
    return ()=>clearTimeout(timer)
  },[run,folder])
}

