import { useEffect, useState } from 'react'
import { Globe } from 'lucide-react'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '').replace(/\*\*/g, '') : 'Belum berhasil. Coba lagi.'

// Connects the person's own Depup account, which puts their websites on a public link.
export function DepupAccount() {
  const [state, setState] = useState<DepupState>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => { void window.hermes.depup().then(setState).catch(error => setNotice(reason(error))) }, [])
  const run = async (op: 'connect' | 'disconnect') => {
    setNotice(''); setBusy(true)
    try { setState(await window.hermes.depup(op)) } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  const text = !state ? 'Memeriksa…' : busy ? 'Selesaikan login di browser yang terbuka.'
    : state.connected ? 'Tersambung. Buka proyek website, lalu ketik “publikasikan web ini”.'
      : state.expired ? 'Izin sudah berakhir. Sambungkan lagi.' : 'Belum tersambung.'
  return <section className="settings-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><Globe size={17} /></div><div><b>Website publik lewat Depup</b><p>Tayangkan website dari proyek ke link yang bisa dibuka siapa saja, paling lama 7 hari dan bisa diperpanjang. Selalu minta izin dulu.</p></div></div>
    <div className="provider-settings-row background-setting-row google-row"><div><b>Akun Depup</b><span role="status">{text}</span></div>
      <div>{busy ? <button type="button" className="text-button" onClick={() => void window.hermes.depup('cancel')}>Batal</button>
        : state?.connected ? <button type="button" className="secondary-button" onClick={() => void run('disconnect')}>Putuskan</button>
          : <button type="button" className="secondary-button" disabled={!state} onClick={() => void run('connect')}>Sambungkan</button>}</div></div>
    {notice && <p className="model-notice" role="alert">{notice}</p>}
  </section>
}
