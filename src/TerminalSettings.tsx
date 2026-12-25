import { useEffect, useState } from 'react'
import { SquareTerminal } from 'lucide-react'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Belum berhasil. Coba lagi.'

// The terminal UI (tui/) talks to this app over a pipe that is only open while this switch is on.
export function TerminalSettings({ advanced }: { advanced: boolean }) {
  const [state, setState] = useState<{ on: boolean; node: boolean }>()
  const [notice, setNotice] = useState('')
  const run = async (op: 'view' | 'on' | 'off' | 'open') => {
    setNotice('')
    try { setState(await window.hermes.terminalAccess(op)) } catch (error) { setNotice(reason(error)) }
  }
  useEffect(() => { void window.hermes.terminalAccess().then(setState).catch(error => setNotice(reason(error))) }, [])
  // Access that is on stays visible in the simple view, so it can always be switched off.
  if (!advanced && !state?.on) return null
  return <section className="settings-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><SquareTerminal size={17} /></div><div><b>Cik Hermes di terminal</b><p>Chat dengan Cik Hermes dari jendela PowerShell. Model, akun, dan riwayatnya sama dengan aplikasi ini.</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>Izinkan akses dari terminal</b><span>Selama aktif, program lain di akun Windows ini juga bisa membaca chat dan memberi tugas. Matikan kalau tidak dipakai.</span></div>
      <label className="toggle"><input type="checkbox" aria-label="Izinkan akses dari terminal" disabled={!state} checked={Boolean(state?.on)} onChange={() => void run(state?.on ? 'off' : 'on')} /><span /></label></div>
    {state?.on && <div className="provider-settings-row background-setting-row"><div><b>Buka terminal</b><span>{state.node ? 'Ketik /help di sana untuk daftar perintah.' : 'Perlu Node.js 22 atau lebih baru di laptop ini.'}</span></div>
      <button type="button" className="secondary-button" disabled={!state.node} onClick={() => void run('open')}>Buka</button></div>}
    {notice && <div className="connection-message" role="status">{notice}</div>}
  </section>
}
