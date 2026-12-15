import { useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '').replace(/\*\*/g, '') : 'Belum berhasil. Coba lagi.'
const page = 'https://console.cloud.google.com'

// Connects the person's own Google account for calendar and mail. The app ships without a Google client of its own.
export function GoogleAccount() {
  const [state, setState] = useState<GoogleState>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => { void window.hermes.google().then(setState).catch(error => setNotice(reason(error))) }, [])
  const run = async (op: 'import' | 'connect' | 'disconnect') => {
    setNotice(''); setBusy(true)
    try { setState(await window.hermes.google(op)) } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  const missing = state?.connected ? [!state.calendar && 'kalender', !state.mail && 'membaca email', !state.send && 'mengirim email'].filter(Boolean) : []
  const text = !state ? 'Memeriksa…' : busy ? 'Selesaikan login di browser yang terbuka.'
    : state.connected ? 'Tersambung.' + (missing.length ? ' Belum diizinkan: ' + missing.join(', ') + '.' : ' Coba “jadwal hari ini” atau “cek email penting”.')
      : state.expired ? 'Izin sudah berakhir. Sambungkan lagi.' : state.client ? 'File client sudah ada. Tinggal login.' : 'Belum tersambung.'
  return <section className="settings-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><CalendarDays size={17} /></div><div><b>Google Calendar dan Gmail</b><p>Dibaca langsung dari laptop ini dan tidak dikirim ke model AI. Menambah jadwal dan mengirim email selalu minta izin dulu.</p></div></div>
    <div className="provider-settings-row background-setting-row google-row"><div><b>Akun Google</b><span role="status">{text}</span></div>
      <div>{busy ? <button type="button" className="text-button" onClick={() => void window.hermes.google('cancel')}>Batal</button>
        : state?.connected ? <button type="button" className="secondary-button" onClick={() => void run('disconnect')}>Putuskan</button>
          : state?.client ? <button type="button" className="secondary-button" onClick={() => void run('connect')}>Sambungkan</button>
            : <button type="button" className="secondary-button" disabled={!state} onClick={() => void run('import')}>Pilih file client</button>}</div></div>
    {notice && <p className="model-notice" role="alert">{notice}</p>}
    {state && !state.connected && <details className="google-steps"><summary>Cara menyiapkan file client</summary><ol>
      <li>Buka <a href={page + '/projectcreate'} target="_blank" rel="noreferrer">Google Cloud</a> dan buat proyek, namanya bebas.</li>
      <li>Aktifkan <a href={page + '/apis/library/calendar-json.googleapis.com'} target="_blank" rel="noreferrer">Calendar API</a> dan <a href={page + '/apis/library/gmail.googleapis.com'} target="_blank" rel="noreferrer">Gmail API</a>.</li>
      <li>Di <a href={page + '/auth/overview'} target="_blank" rel="noreferrer">Google Auth Platform</a>, isi nama aplikasi, pilih External, lalu tambahkan emailmu sebagai test user.</li>
      <li>Di <a href={page + '/auth/clients'} target="_blank" rel="noreferrer">Clients</a>, buat client jenis Desktop app dan unduh file JSON-nya.</li>
      <li>Pilih file itu di sini, lalu klik Sambungkan.</li></ol>
      <p>Selama proyeknya berstatus Testing, Google meminta login ulang tiap 7 hari.</p></details>}
    {state?.client && !state.connected && !busy && <button type="button" className="text-button" onClick={() => void run('import')}>Ganti file client</button>}
  </section>
}
