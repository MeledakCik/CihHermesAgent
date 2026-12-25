import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { chatName, clock, percent, resetTime, short } from './usage-format'
import './usage.css'

function useWeek(refresh: unknown) {
  const [week, setWeek] = useState<TokenWeek>()
  useEffect(() => {
    let live = true
    const load = () => void window.hermes.usageWeek().then(next => { if (live) setWeek(next) }).catch(() => {})
    load()
    const timer = setInterval(load, 10_000)
    return () => { live = false; clearInterval(timer) }
  }, [refresh])
  return week
}

function Bar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const share = percent(used, limit)
  return <div className={'use-bar' + (share >= 100 ? ' full' : share >= 80 ? ' near' : '')} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, share)}><span style={{ width: Math.min(100, share) + '%' }} /></div>
}

function Limits({ week }: { week: TokenWeek }) {
  const about = week.guessed ? '~' : ''
  return <>
    <div className="use-limit">
      <p><b>Minggu ini</b><span>Direset {resetTime(week.resets)}</span><strong>{week.limit ? percent(week.used, week.limit) + '%' : about + short(week.used)}</strong></p>
      {week.limit > 0 && <Bar label="Pemakaian minggu ini" used={week.used} limit={week.limit} />}
    </div>
    {week.today.limit > 0 && <div className="use-limit">
      <p><b>Tugas hari ini</b><span>Direset {clock(week.today.resets)}</span><strong>{percent(week.today.used, week.today.limit)}%</strong></p>
      <Bar label="Batas tugas hari ini" used={week.today.used} limit={week.today.limit} />
    </div>}
  </>
}

// In the account menu: the week, today's task limit and the chats that used the most.
export function UsageSummary({ conversations, onAll }: { conversations: HermesConversation[]; onAll: () => void }) {
  const week = useWeek(null)
  if (!week) return null
  return <div className="use-mini">
    <div className="use-mini-head"><span>Pemakaian token</span><button type="button" role="menuitem" onClick={onAll}>Lihat semua<ArrowRight size={13} /></button></div>
    <Limits week={week} />
    {week.chats.length > 0 && <ul>{week.chats.slice(0, 3).map(row => <li key={row.id}><span>{chatName(row.id, conversations).name}</span><small>{short(row.tokens)}</small></li>)}</ul>}
  </div>
}

function Rows({ rows, sum }: { rows: { key: string; name: string; note?: string; tokens: number; about?: boolean; quiet?: boolean; open?: () => void }[]; sum: number }) {
  return <ul className="use-rows">{rows.map(row => <li key={row.key} className={row.quiet ? 'quiet' : ''}>
    <span className="use-name">{row.open ? <button type="button" onClick={row.open} title={row.name}>{row.name}</button> : <b>{row.name}</b>}{row.note && <small>{row.note}</small>}</span>
    <span className="use-part"><i style={{ width: Math.min(100, sum ? row.tokens / sum * 100 : 0) + '%' }} /></span>
    <span className="use-count">{row.about ? '~' : ''}{short(row.tokens)} · {sum && row.tokens && row.tokens / sum < .01 ? '<1' : percent(row.tokens, sum)}%</span>
  </li>)}</ul>
}

export function UsagePage({ conversations, weeklyTokens, onWeekly, onOpen }: { conversations: HermesConversation[]; weeklyTokens: number; onWeekly: (value: number) => Promise<unknown>; onOpen: (chat: HermesConversation) => void }) {
  const week = useWeek(weeklyTokens)
  const [all, setAll] = useState(false)
  const [target, setTarget] = useState(weeklyTokens ? weeklyTokens.toLocaleString('id-ID') : '')
  if (!week) return <section className="lib use" aria-label="Pemakaian token"><p className="lib-empty" role="status">Membaca pemakaian…</p></section>
  const date = (time: number) => new Date(time).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' })
  const save = () => {
    const typed = Number(target.replace(/\D/g, '')), value = Math.min(100_000_000, typed || 0)
    setTarget(value ? value.toLocaleString('id-ID') : '')
    if (value !== weeklyTokens) void onWeekly(value)
  }
  const before = week.unknown > 0 ? [{ key: 'unknown', name: 'Belum tercatat', note: 'Dipakai sebelum rincian ini ada', tokens: week.unknown, quiet: true }] : []
  const chats = all ? week.chats : week.chats.slice(0, 8)
  return <section className="lib use" aria-label="Pemakaian token">
    <header className="lib-top"><h1>Pemakaian token</h1></header>
    <p className="use-lead"><strong>{week.guessed ? '~' : ''}{week.used.toLocaleString('id-ID')}</strong> token minggu ini. Hitungan mulai lagi {date(week.resets)} pukul {clock(week.resets)}.</p>
    <div className="use-limits"><Limits week={week} /></div>
    <label className="use-target">Batas mingguan<input inputMode="numeric" value={target} placeholder="Belum diatur" onChange={event => setTarget(event.target.value)} onBlur={save} onKeyDown={event => { if (event.key === 'Enter') save() }} /><span>Cuma penanda untuk persen di atas. Chat dan tugas tidak dihentikan.</span></label>

    {week.used === 0 ? <p className="lib-empty">Belum ada token yang terpakai minggu ini.</p> : <>
      <h2>Chat dengan pemakaian terbanyak</h2>
      <Rows sum={week.used} rows={[...chats.map(row => { const { chat, name } = chatName(row.id, conversations); return { key: row.id, name, tokens: row.tokens, open: chat && (() => onOpen(chat)) } }), ...before]} />
      {week.chats.length > 8 && <button type="button" className="lib-more-rows" onClick={() => setAll(!all)}>{all ? 'Tampilkan lebih sedikit' : 'Tampilkan semua (' + week.chats.length + ')'}</button>}

      <h2>Alat</h2>
      <p className="use-note">Perkiraan dari panjang hasil alat yang dibaca model, dihitung sekali per hasil.</p>
      <Rows sum={week.used} rows={[...week.tools.map(row => ({ key: row.name, name: row.name, note: row.calls.toLocaleString('id-ID') + ' hasil dibaca', tokens: row.tokens, about: true })), ...(week.talk ? [{ key: 'talk', name: 'Pesan, instruksi, dan jawaban', tokens: week.talk, about: week.tools.length > 0 }] : []), ...before]} />

      <h2>Model</h2>
      <Rows sum={week.used} rows={week.models.map(row => ({ key: row.id, name: row.name, note: row.requests.toLocaleString('id-ID') + ' permintaan', tokens: row.tokens, about: row.guessed }))} />
    </>}
    {week.local > 0 && <p className="use-note">Otak lokal memproses {short(week.local)} token di laptop ini. Itu gratis dan tidak masuk hitungan di atas.</p>}
    <p className="use-note">Tanda ~ berarti perkiraan. Teks yang dibaca ulang dari cache penyedia tidak dihitung. Kuota dari Groq dan penyedia lain punya batas dan waktu reset sendiri, jadi tidak ikut reset mingguan ini. Data ini hanya disimpan di laptop.</p>
  </section>
}
