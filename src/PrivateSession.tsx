import { useEffect, useRef, useState } from 'react'
import { Globe2, LockKeyhole, Monitor, X } from 'lucide-react'

export type SessionDraft = { id: string; action: PrivateAction; site: string; kind: 'app' | 'web' }
const labels: Record<PrivateAction, string> = { login: 'Masuk', logout: 'Keluar', check: 'Cek sesi' }

export function PrivateSession({ draft, onClose, onResult }: {
  draft: SessionDraft
  onClose: () => Promise<void>
  onResult: (result: PrivateResult) => void
}) {
  const [kind, setKind] = useState(draft.kind)
  const [address, setAddress] = useState(draft.site)
  const [action, setAction] = useState(draft.action)
  const [opened, setOpened] = useState('')
  const [busy, setBusy] = useState(false)
  const [observed, setObserved] = useState({ state: '', message: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [apps, setApps] = useState<{ key: string; label: string }[]>([])
  const [running, setRunning] = useState('')
  useEffect(() => {
    if (kind !== 'app') return
    let current = true
    void window.hermes.listPrivateApps(draft.id).then(rows => { if (current) setApps(rows) }).catch(() => {})
    return () => { current = false }
  }, [draft.id, kind])
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    if (!opened || busy) return
    let cancelled = false
    let timer: number
    async function poll() {
      try {
        const next = await window.hermes.checkPrivate(draft.id)
        if (!cancelled) setObserved(next)
      } catch {
        if (!cancelled) setObserved({ state: 'unknown', message: 'Status belum dapat dibaca.' })
      }
      if (!cancelled) timer = window.setTimeout(poll, 5000)
    }
    timer = window.setTimeout(poll, 1000)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [draft.id, opened, busy])

  async function open() {
    setBusy(true); setError('')
    try {
      const pickRunning = kind === 'app' && Boolean(running)
      const result = await window.hermes.openPrivate(draft.id, pickRunning ? 'running' : kind, pickRunning ? running : address, action)
      if (result && alive.current) setOpened(result.label)
    } catch (e) { setError(e instanceof Error ? e.message : 'Tujuan tidak dapat dibuka.') }
    finally { if (alive.current) setBusy(false) }
  }
  async function finish(choice: 'verify' | 'in' | 'out') {
    setBusy(true); setError('')
    try { onResult(await window.hermes.finishPrivate(draft.id, choice)) }
    catch (e) { setError(e instanceof Error ? e.message : 'Periksa kembali status sesi.') }
    finally { if (alive.current) setBusy(false) }
  }
  const verified = observed.state === 'in' || observed.state === 'out'
  async function recheck() {
    setBusy(true); setError('')
    try { setObserved(await window.hermes.recheckPrivate(draft.id)) }
    catch { setError('Pemeriksaan gagal. Coba lagi setelah halaman tujuan selesai dimuat.') }
    finally { setBusy(false) }
  }
  async function invoke(method: 'form' | 'google') {
    setBusy(true); setError('')
    try { setNotice(await window.hermes.invokePrivate(draft.id, method)) }
    catch { setError('Kontrol tidak dapat digunakan. Periksa jendela tujuan.') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop"><section className="mcp-modal private-session" role="dialog" aria-modal="true" aria-labelledby="session-title">
    <header className="modal-header"><div><span className="modal-icon"><LockKeyhole size={17}/></span><h2 id="session-title">Sesi privat</h2></div>
      <button className="close-modal" disabled={busy} aria-label="Tutup sesi privat" onClick={() => void onClose()}><X size={16}/></button></header>
    <div className="modal-body">
      {!opened ? <>
        <div className="session-options">{(['web','app'] as const).map(key => <button key={key} aria-pressed={kind === key} onClick={() => setKind(key)}>{key === 'web' ? <Globe2 size={14}/> : <Monitor size={14}/>} {key === 'web' ? 'Situs web' : 'Aplikasi Windows'}</button>)}</div>
        {kind === 'web' && <label>Alamat situs<input autoFocus value={address} placeholder="contoh.com" autoComplete="off" onChange={e => setAddress(e.target.value)}/></label>}
        {kind === 'app' && apps.length > 0 && <div className="session-options session-apps" aria-label="Aplikasi terbuka">
          <button aria-pressed={!running} onClick={() => setRunning('')}>Pilih file aplikasi…</button>
          {apps.map(app => <button key={app.key} aria-pressed={running === app.key} onClick={() => setRunning(app.key)}>{app.label}</button>)}</div>}
        <div className="session-options">{(Object.keys(labels) as PrivateAction[]).map(key => <button key={key} aria-pressed={action === key} onClick={() => setAction(key)}>{labels[key]}</button>)}</div>
      </> : <>
        <b>{labels[action]} · {opened}</b>
        <p>{action === 'login' ? 'Gunakan sesi yang aktif, autofill, username dan sandi, atau tombol Google jika tersedia pada tujuan.' : action === 'logout' ? 'Selesaikan proses keluar pada menu akun di tujuan.' : 'Periksa akun di jendela tujuan.'}</p>
        <div role="status">{observed.message || 'Memeriksa sesi…'}</div>
        {action !== 'check' && !(action === 'login' && observed.state === 'in') && !(action === 'logout' && observed.state === 'out') && <div className="session-options">
          <button disabled={busy} onClick={() => void invoke('form')}>{action === 'login' ? 'Tekan tombol masuk' : 'Tekan tombol keluar'}</button>
          {action === 'login' && <button disabled={busy} onClick={() => void invoke('google')}>Gunakan tombol Google</button>}</div>}
        {notice && <small role="status">{notice}</small>}
        {!verified && <div className="session-options"><button disabled={busy} onClick={() => void finish('in')}>Saya sudah masuk</button><button disabled={busy} onClick={() => void finish('out')}>Saya sudah keluar</button></div>}
      </>}
      <small>Selama sesi ini, kendali model dijeda. Hanya tujuan dan hasil sesi yang masuk ke chat.</small>
      {error && <div className="modal-error" role="alert">{error}</div>}
    </div>
    <footer className="modal-footer">{opened ? <>
      <button className="secondary-button" disabled={busy} onClick={() => void recheck()}>Periksa lagi</button>
      {verified && <button className="primary-button" disabled={busy} onClick={() => void finish('verify')}>Gunakan hasil</button>}
    </> : <button className="primary-button" disabled={busy || (kind === 'web' && !address.trim())} onClick={() => void open()}>{kind === 'app' ? running ? 'Gunakan aplikasi' : 'Pilih aplikasi…' : 'Buka di browser'}</button>}</footer>
  </section></div>
}
