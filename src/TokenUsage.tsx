import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'

type Settings = { budgetTokens: number; dailyTokens: number }
const number = (value: number) => value.toLocaleString('id-ID')

// Tokens used today and the two limits. Numbers marked with ~ are estimates for providers that report none.
export function TokenUsage({ initial, settings, onPersist }: { initial: TokenUsageView; settings: Settings; onPersist: (next: Partial<Settings>) => unknown }) {
  const [usage, setUsage] = useState(initial)
  const [request, setRequest] = useState(String(settings.budgetTokens))
  const [daily, setDaily] = useState(String(settings.dailyTokens))
  const load = () => window.hermes.usageView().then(setUsage).catch(() => {})
  useEffect(() => { void window.hermes.usageView().then(setUsage).catch(() => {}) }, [])
  const save = async (key: keyof Settings, text: string, low: number, high: number, show: (value: string) => void) => {
    const value = text.trim() && Number.isFinite(Number(text)) ? Math.max(low, Math.min(high, Math.round(Number(text)))) : settings[key]
    show(String(value))
    if (value !== settings[key]) { await onPersist({ [key]: value }); await load() }
  }
  const share = usage.limit ? Math.min(100, usage.used / usage.limit * 100) : 0
  return <section className="settings-card usage-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Pemakaian token hari ini</b><p>Tugas: {number(usage.used)} token{usage.limit ? ' dari batas ' + number(usage.limit) : ', tanpa batas harian'}. Obrolan: {number(usage.chat)} token, tanpa batas harian.</p></div></div>
    {usage.limit > 0 && <div className="usage-meter" role="progressbar" aria-label="Pemakaian token tugas hari ini" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)}><span style={{ width: share + '%' }} /></div>}
    <div className="usage-list">{usage.rows.map(row => <div key={row.id} className="usage-row"><div><b>{row.name}</b><span>{number(row.requests)} permintaan · {row.guessed ? '~' : ''}{number(row.tokens)} token</span></div></div>)}</div>
    <div className="budget-grid">
      <label>Batas per permintaan<input type="number" min="4000" max="1000000" step="1000" value={request} onChange={event => setRequest(event.target.value)} onBlur={() => void save('budgetTokens', request, 4000, 1000000, setRequest)} /></label>
      <label>Batas tugas per hari (0 = tanpa batas)<input type="number" min="0" max="10000000" step="10000" value={daily} onChange={event => setDaily(event.target.value)} onBlur={() => void save('dailyTokens', daily, 0, 10000000, setDaily)} /></label>
    </div>
    <div className="provider-refresh-row usage-reset-row"><button type="button" className="secondary-button" onClick={() => void window.hermes.resetUsage().then(load)}>Reset hitungan</button><span>Kalau batas tugas tercapai, aplikasi bertanya dulu sebelum lanjut. Kuota dari penyedia model tetap berlaku.</span></div>
  </section>
}
