import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Belum berhasil. Coba lagi.'

// Phone use: Cik Hermes on this laptop works on the person's Android phone through adb, over USB or Wireless debugging.
export function PhoneSettings({ advanced }: { advanced: boolean }) {
  const [state, setState] = useState<PhoneState>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [wireless, setWireless] = useState(false)
  const [pairAt, setPairAt] = useState('')
  const [code, setCode] = useState('')
  const [connectAt, setConnectAt] = useState('')
  const run = async (op: PhoneOp, first?: string, second?: string, done?: string) => {
    setNotice(''); setBusy(true)
    try { setState(await window.hermes.phone(op, first, second)); if (done) setNotice(done) } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  useEffect(() => { void window.hermes.phone().then(setState).catch(error => setNotice(reason(error))) }, [])
  const ready = state?.devices.filter(d => d.state === 'device') || []
  const waiting = state?.devices.some(d => d.state === 'unauthorized')
  const text = !state ? 'Memeriksa…' : !state.adb ? 'adb belum ada di laptop ini.'
    : ready.length ? ready.length + ' HP tersambung. Coba “pakai HP: buka WhatsApp”.'
      : waiting ? 'HP terlihat, tapi belum diizinkan. Ketuk Izinkan di layar HP.' : 'Belum ada HP yang tersambung.'
  return <section className="settings-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><Smartphone size={17} /></div><div><b>HP</b><p>Cik Hermes membaca layar HP-mu dan mengetuk sendiri lewat kabel USB atau Wireless debugging. Mouse laptop tidak dipakai. Aplikasi bank, dompet digital, dan sandi yang dikenali tidak disentuh, dan kirim, bayar, atau hapus selalu minta izin dulu.</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>Status</b><span role="status">{text}</span></div>
      <div>{!state?.adb ? <button type="button" className="secondary-button" disabled={!state || busy} onClick={() => void run('install', undefined, undefined, 'adb sudah diunduh.')}>{busy ? 'Mengunduh…' : 'Unduh adb'}</button>
        : <button type="button" className="text-button" disabled={busy} onClick={() => void run('view')}>Cek lagi</button>}</div></div>
    {ready.length > 1 && ready.map(d => <label className="provider-settings-row background-setting-row" key={d.serial}><div><b>{d.model}</b><span>{d.wireless ? 'Wireless' : 'USB'}</span></div>
      <input type="radio" name="phone" checked={state?.chosen ? state.chosen === d.serial : d === ready[0]} onChange={() => void run('choose', d.serial)} /></label>)}
    {state?.adb && <div className="provider-settings-row background-setting-row"><div><b>Tanpa kabel</b><span>HP dan laptop di Wi-Fi yang sama. Di HP: Opsi pengembang → Wireless debugging → Sambungkan perangkat dengan kode pairing.</span></div>
      <button type="button" className="text-button" onClick={() => setWireless(!wireless)}>{wireless ? 'Tutup' : 'Sambungkan'}</button></div>}
    {wireless && <div className="phone-wireless">
      <input aria-label="Alamat pairing" placeholder="192.168.1.5:37123" value={pairAt} onChange={e => setPairAt(e.target.value.trim())} />
      <input aria-label="Kode pairing" placeholder="Kode 6 angka" inputMode="numeric" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} />
      <button type="button" className="secondary-button" disabled={busy || !pairAt || code.length !== 6} onClick={() => void run('pair', pairAt, code, 'Pairing berhasil. Sekarang isi alamat di layar Wireless debugging (bukan yang pairing).')}>Pairing</button>
      <input aria-label="Alamat HP" placeholder="192.168.1.5:41235" value={connectAt} onChange={e => setConnectAt(e.target.value.trim())} />
      <button type="button" className="secondary-button" disabled={busy || !connectAt} onClick={() => void run('connect', connectAt, undefined, 'HP tersambung tanpa kabel.')}>Hubungkan</button>
    </div>}
    {!ready.length && state?.adb && !wireless && <p className="model-notice">Lewat kabel: di HP buka Pengaturan → Tentang ponsel, ketuk Nomor bentukan 7 kali, lalu nyalakan Opsi pengembang → USB debugging dan colok ke laptop.</p>}
    {state?.virtual && (advanced || state.virtual.running) && <div className="provider-settings-row background-setting-row"><div><b>HP virtual</b><span>{state.virtual.running ? 'Menyala tanpa jendela (' + state.virtual.running + '). Cik Hermes bisa latihan di sini tanpa menyentuh HP-mu.'
      : state.virtual.ready ? 'Emulator Android dari Android Studio (' + state.virtual.avds[0] + '). Butuh sekitar 2,5 GB RAM; matikan sebelum main game.' : state.virtual.reason}</span></div>
      {state.virtual.running ? <button type="button" className="text-button" disabled={busy} onClick={() => void run('vstop', undefined, undefined, 'HP virtual dimatikan.')}>Matikan</button>
        : <button type="button" className="secondary-button" disabled={busy || !state.virtual.ready} onClick={() => void run('vstart', state.virtual?.avds[0], undefined, 'HP virtual menyala dan dipilih.')}>{busy ? 'Menyalakan…' : 'Nyalakan'}</button>}</div>}
    {advanced && state?.sandbox && <div className="provider-settings-row background-setting-row"><div><b>Windows Sandbox</b><span>{state.sandbox.ready ? 'Windows sekali pakai tanpa internet, untuk mencoba installer atau file asing. Isinya hilang saat ditutup.' : state.sandbox.reason}</span></div>
      {state.sandbox.ready && <button type="button" className="text-button" disabled={busy} onClick={() => void run('sandbox', undefined, undefined, 'Windows Sandbox dibuka.')}>Buka</button>}</div>}
    {notice && <p className="model-notice" role="status">{notice}</p>}
  </section>
}
