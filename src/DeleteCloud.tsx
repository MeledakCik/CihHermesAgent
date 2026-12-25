import {useState} from 'react'

// Deletes what this account saved on the server, in every project. Data on the laptop and the account itself stay.
export function DeleteCloud(){
  const [busy,setBusy]=useState(false)
  const [confirm,setConfirm]=useState(false)
  const [notice,setNotice]=useState('')
  async function erase(){
    if(!confirm){setConfirm(true);return}
    setBusy(true);setNotice('')
    try{await window.hermes.trainingPanel('deleteCloud');setNotice('Data cloud terhapus di semua proyek. Penyimpanan ke akun dimatikan.')}
    catch{setNotice('Data cloud belum terhapus. Pastikan kamu sudah masuk dan internet tersambung.')}
    finally{setConfirm(false);setBusy(false)}
  }
  return <div className="delete-cloud">
    <button type="button" className="text-button" disabled={busy} onBlur={()=>setConfirm(false)} onClick={()=>void erase()}>{confirm?'Hapus permanen dari semua proyek?':'Hapus data cloud'}</button>
    <span role="status">{notice||'Hanya data akunmu di server. Data di laptop tetap ada.'}</span>
  </div>
}
