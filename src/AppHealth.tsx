import {Component,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import {Download,RotateCw} from 'lucide-react'
import {report} from './problems'

export class ScreenGuard extends Component<{children:ReactNode},{broken:boolean}>{
  state={broken:false}
  static getDerivedStateFromError(){return {broken:true}}
  componentDidCatch(error:Error){report('view',error)}
  render(){
    if(!this.state.broken)return this.props.children
    return <main className="screen-failed" role="alert"><h1>Tampilan berhenti bekerja</h1>
      <p>Chat dan data proyekmu yang sudah tersimpan tetap aman. Muat ulang untuk melanjutkan.</p>
      <button type="button" onClick={()=>location.reload()}>Muat ulang</button></main>
  }
}

function useUpdate(){
  const [state,setState]=useState<UpdateState>()
  useEffect(()=>{
    let alive=true
    const stop=window.hermes.onUpdate(next=>{if(alive)setState(next)})
    void window.hermes.updateState().then(next=>{if(alive)setState(current=>current??next)}).catch(()=>{})
    return ()=>{alive=false;stop()}
  },[])
  return state
}
const reason=(error:unknown)=>error instanceof Error?error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/,''):'Pembaruan belum bisa dipasang.'

export function UpdateNotice(){
  const state=useUpdate()
  const [later,setLater]=useState('')
  const [error,setError]=useState('')
  if(state?.status!=='ready'||later===state.version)return null
  return <section className="update-notice" aria-label="Pembaruan aplikasi">
    <b>Versi {state.version||'baru'} siap dipasang</b>
    <span role="status">{error||'Aplikasi ditutup sebentar lalu terbuka lagi.'}</span>
    <div><button type="button" className="secondary-button" onClick={()=>{setError('');void window.hermes.installUpdate().catch(e=>setError(reason(e)))}}><RotateCw size={14}/> Pasang</button>
      <button type="button" className="text-button" onClick={()=>setLater(state.version)}>Nanti</button></div>
  </section>
}

export function AppHealth(){
  const state=useUpdate()
  const [problems,setProblems]=useState<boolean>()
  const [error,setError]=useState('')
  useEffect(()=>{
    let alive=true
    void window.hermes.problemSettings().then(p=>{if(alive)setProblems(p.enabled)}).catch(()=>{})
    return ()=>{alive=false}
  },[])
  const status=state?.status
  const text=!status||status==='idle'?'Diperiksa otomatis di latar belakang.':
    status==='unsupported'?'Pembaruan otomatis hanya tersedia di aplikasi yang sudah dipasang.':
    status==='checking'?'Memeriksa versi baru…':status==='current'?'Kamu memakai versi terbaru.':
    status==='downloading'?'Mengunduh versi '+state!.version+' ('+state!.percent+'%).':
    status==='ready'?'Versi '+state!.version+' siap. Dipasang saat kamu keluar dari aplikasi, atau sekarang.':
    'Belum bisa memeriksa pembaruan. Akan dicoba lagi nanti.'
  const run=(action:()=>Promise<unknown>)=>{setError('');void action().catch(e=>setError(reason(e)))}
  return <section className="settings-card app-health">
    <div className="settings-card-heading"><div className="settings-icon blue"><Download size={17}/></div><div><b>Pembaruan dan laporan masalah</b><p>Versi terpasang: {__APP_VERSION__}</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>Pembaruan otomatis</b><span role="status">{error||text}</span></div>
      {status==='ready'?<button type="button" className="secondary-button" onClick={()=>run(window.hermes.installUpdate)}>Pasang sekarang</button>:
        <button type="button" className="secondary-button" disabled={!status||['unsupported','checking','downloading'].includes(status)} onClick={()=>run(window.hermes.checkUpdate)}>Periksa sekarang</button>}</div>
    <div className="provider-settings-row background-setting-row"><div><b>Kirim laporan masalah</b><span>Hanya versi aplikasi, versi Windows, jenis error, dan baris kode aplikasi yang bermasalah. Pesan error, isi chat, dan nama file kamu tidak ikut.</span></div>
      <label className="toggle"><input type="checkbox" aria-label="Kirim laporan masalah" checked={problems===true} disabled={problems===undefined} onChange={()=>run(async()=>setProblems((await window.hermes.problemSettings(!problems)).enabled))}/><span/></label></div>
  </section>
}
