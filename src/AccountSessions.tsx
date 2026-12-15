import { useCallback, useEffect, useState } from 'react'
import { Laptop, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import type { CloudDevice } from './cloud/types'
import { supabase } from './supabase'

type Cloud = {
  saveDevice: (device: Awaited<ReturnType<typeof window.hermes.deviceSummary>>) => Promise<unknown>
  listDevices: (deviceId: string) => Promise<CloudDevice[]>
  removeDevice: (id: string) => Promise<unknown>
}
const names: Record<string, string> = {
  codex: 'ChatGPT · Codex', copilot: 'GitHub Copilot', hermes: 'Hermes', claude: 'Claude', gemini: 'Gemini', openai: 'OpenAI',
  deepseek: 'DeepSeek', mistral: 'Mistral', xai: 'Grok', groq: 'Groq', openrouter: 'OpenRouter', nous: 'Nous Portal', local: 'Model lokal',
}
function seen(at: string) {
  const minutes = Math.round((Date.now() - new Date(at).getTime()) / 60000)
  if (!Number.isFinite(minutes)) return ''
  if (minutes < 2) return 'aktif sekarang'
  if (minutes < 60) return minutes + ' menit lalu'
  if (minutes < 48 * 60) return Math.round(minutes / 60) + ' jam lalu'
  return new Date(at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

// One Google account across laptops: which devices are signed in, when they were last used and which
// models each has connected. Provider keys and logins stay on each laptop and are not listed here.
export function AccountSessions({ cloud }: { cloud: Cloud }) {
  const [devices, setDevices] = useState<CloudDevice[]>()
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setBusy('load'); setNotice('')
    try {
      const device = await window.hermes.deviceSummary()
      await cloud.saveDevice(device)
      setDevices(await cloud.listDevices(device.deviceId))
    } catch (error) {
      setNotice(error instanceof Error && error.message === 'beta_waitlist' ? 'Daftar sesi tersedia setelah akses akun disetujui.' : 'Daftar perangkat belum bisa dimuat. Coba lagi nanti.')
    } finally { setBusy('') }
  }, [cloud])
  useEffect(() => { const timer = setTimeout(() => void load(), 0); return () => clearTimeout(timer) }, [load])

  async function remove(device: CloudDevice) {
    setBusy(device.id)
    try { await cloud.removeDevice(device.id); setDevices(list => list?.filter(row => row.id !== device.id)) }
    catch { setNotice('Perangkat belum bisa dihapus dari daftar.') }
    finally { setBusy('') }
  }
  // Supabase ends every other session of this account; their rows are removed so the list matches.
  async function signOutOthers() {
    if (!supabase) return
    setBusy('others'); setNotice('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'others' })
      if (error) throw error
      for (const row of devices?.filter(d => !d.current) || []) await cloud.removeDevice(row.id).catch(() => {})
      setDevices(list => list?.filter(row => row.current))
      setNotice('Perangkat lain sudah dikeluarkan. Mereka perlu masuk dengan Google lagi.')
    } catch { setNotice('Perangkat lain belum bisa dikeluarkan. Coba lagi.') }
    finally { setBusy('') }
  }

  const others = devices?.filter(d => !d.current).length || 0
  return <div className="account-sessions">
    <div className="account-sessions-head"><b>Perangkat &amp; sesi</b>
      <button type="button" className="icon-button" aria-label="Muat ulang daftar perangkat" disabled={!!busy} onClick={() => void load()}><RefreshCw size={14} /></button></div>
    {devices === undefined && busy === 'load' && <p className="account-note">Memuat perangkat…</p>}
    {devices?.map(device => <div className="account-device" key={device.id}>
      <Laptop size={16} aria-hidden="true" />
      <div><b>{device.name}{device.current && <em> · perangkat ini</em>}</b>
        <span>{[device.platform, device.appVersion && 'v' + device.appVersion, device.lastSeenAt && seen(device.lastSeenAt)].filter(Boolean).join(' · ')}</span>
        <span>{device.providers.length ? 'Model tersambung: ' + device.providers.map(p => names[p] || p).join(', ') : 'Belum ada model tersambung'}</span></div>
      {!device.current && <button type="button" className="text-button" aria-label={'Hapus ' + device.name + ' dari daftar'} disabled={!!busy} onClick={() => void remove(device)}><Trash2 size={14} /></button>}
    </div>)}
    {others > 0 && <button type="button" className="secondary-button" disabled={!!busy} onClick={() => void signOutOthers()}><LogOut size={14} /> Keluarkan {others} perangkat lain</button>}
    {notice && <p className="account-note" role="status">{notice}</p>}
  </div>
}
