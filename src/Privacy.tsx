import {useEffect,useRef,useState} from 'react'
import ReactMarkdown from 'react-markdown'
import {ShieldCheck,X} from 'lucide-react'
import policy from '../docs/kebijakan-privasi.md?raw'

export function PrivacyPolicy({onClose}:{onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current
    if(el&&!el.open)el.showModal()
  },[])
  return <dialog className="privacy-dialog" ref={dialog} aria-label="Kebijakan privasi" onClose={onClose} onMouseDown={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
    <div className="privacy-sheet">
      <button type="button" className="close-modal" aria-label="Tutup kebijakan privasi" onClick={()=>dialog.current?.close()}><X size={17}/></button>
      <div className="markdown-body"><ReactMarkdown components={{a:({href,children})=><a href={href} target="_blank" rel="noreferrer">{children}</a>}}>{policy}</ReactMarkdown></div>
    </div>
  </dialog>
}

// Asked once per account, never blocks the app, and stays off unless the person says yes.
export function TrainingInvite(){
  const [show,setShow]=useState(false)
  const [busy,setBusy]=useState(false)
  const [policyOpen,openPolicy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{
    let alive=true
    const check=()=>{void window.hermes.trainingPanel().then(d=>{if(alive)setShow(d.consent.signedIn&&d.status!=='waitlist'&&!d.consent.asked)}).catch(()=>{})}
    check()
    const timer=setInterval(check,15000)
    return ()=>{alive=false;clearInterval(timer)}
  },[])
  if(!show)return null
  const answer=async(value:boolean)=>{
    setBusy(true);setError('')
    try{await window.hermes.trainingPanel('contribute',value);setShow(false)}
    catch{setError('Pilihan belum tersimpan. Coba lagi.')}
    finally{setBusy(false)}
  }
  return <section className="training-invite" aria-label="Izin melatih model">
    <ShieldCheck size={18}/>
    <div><b>Boleh pakai contoh permintaanmu untuk melatih model Cik Hermes?</b>
      <p>Hanya permintaan singkat yang berhasil, misalnya “cek file dan skrip”. Jawaban model, isi file, dan kunci akses tidak ikut. Bisa dimatikan kapan saja di Pengaturan.</p>
      {error&&<p role="alert">{error}</p>}
      <div><button type="button" className="secondary-button" disabled={busy} onClick={()=>void answer(true)}>Ya, boleh</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={()=>void answer(false)}>Tidak</button>
        <button type="button" className="text-button" onClick={()=>openPolicy(true)}>Baca kebijakan privasi</button></div></div>
    {policyOpen&&<PrivacyPolicy onClose={()=>openPolicy(false)}/>}
  </section>
}
