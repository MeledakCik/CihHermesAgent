import { useEffect, useState } from 'react'
import { AlarmClock, BrainCircuit, Trash2 } from 'lucide-react'

type Memory = Awaited<ReturnType<typeof window.hermes.personal>>
type Reminder = Awaited<ReturnType<typeof window.hermes.reminders>>[number]
const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Perubahan belum tersimpan.'

// What Cik Hermes keeps about the person, and the reminders that are waiting. Both live on this laptop only.
export function MemorySettings() {
  const [memory, setMemory] = useState<Memory>()
  const [reminders, setReminders] = useState<Reminder[]>()
  const [confirm, setConfirm] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    let alive = true
    const load = () => {
      void window.hermes.personal().then(value => { if (alive) setMemory(value) }).catch(error => { if (alive) setNotice(reason(error)) })
      void window.hermes.reminders().then(value => { if (alive) setReminders(value) }).catch(error => { if (alive) setNotice(reason(error)) })
    }
    load()
    const timer = setInterval(load, 15000)
    return () => { alive = false; clearInterval(timer) }
  }, [])
  const change = (op: 'remove' | 'clear' | 'enable', value?: string | boolean) => {
    setNotice(''); setConfirm(false)
    void window.hermes.personal(op, value).then(setMemory).catch(error => setNotice(reason(error)))
  }
  const cancel = (id: string) => {
    setNotice('')
    void window.hermes.reminders('remove', id).then(setReminders).catch(error => setNotice(reason(error)))
  }
  const rows = memory?.rows || []
  return <>
    {notice && <div className="connection-message" role="alert">{notice}</div>}
    <section className="settings-card personal-card">
      <div className="settings-card-heading"><div className="settings-icon violet"><BrainCircuit size={17} /></div><div><b>Ingatan tentang kamu</b><p>Tersimpan terenkripsi di laptop ini dan tidak disinkronkan ke akun. Isinya ikut dikirim ke model AI yang menjawab supaya jawabannya cocok denganmu.</p></div></div>
      <div className="provider-settings-row background-setting-row"><div><b>Pakai ingatan saat menjawab</b><span>Kalau dimatikan, ingatan tidak dipakai dan tidak bertambah.</span></div>
        <label className="toggle"><input type="checkbox" aria-label="Pakai ingatan saat menjawab" checked={memory?.enabled === true} disabled={!memory} onChange={() => change('enable', !memory?.enabled)} /><span /></label></div>
      {memory && !rows.length && <p className="memory-empty">Belum ada. Ceritakan lewat chat, misalnya “panggil aku Ival” atau “ingat, aku lebih suka jawaban singkat”.</p>}
      <ul className="memory-list">{rows.map(row => <li key={row.id}><div><b>{row.text}</b><span>{row.label}</span></div>
        <button type="button" className="icon-button" aria-label={'Lupakan ' + row.text} onClick={() => change('remove', row.id)}><Trash2 size={14} /></button></li>)}</ul>
      {rows.length > 1 && <div className="memory-footer"><span>{rows.length} ingatan</span>{confirm
        ? <div><button type="button" className="secondary-button" onClick={() => change('clear')}>Ya, hapus semua</button><button type="button" className="text-button" onClick={() => setConfirm(false)}>Batal</button></div>
        : <button type="button" className="secondary-button" onClick={() => setConfirm(true)}>Hapus semua</button>}</div>}
    </section>
    <section className="settings-card personal-card">
      <div className="settings-card-heading"><div className="settings-icon amber"><AlarmClock size={17} /></div><div><b>Pengingat, alarm, dan timer</b><p>Berbunyi selama Cik Hermes menyala, termasuk saat jendelanya ada di tray.</p></div></div>
      {reminders && !reminders.length && <p className="memory-empty">Belum ada. Coba “ingetin aku jam 7 minum obat” atau “timer 10 menit”, di chat atau di bar tanya cepat.</p>}
      <ul className="memory-list">{reminders?.map(row => <li key={row.id}><div><b>{row.title}</b><span>{row.when}</span></div>
        <button type="button" className="icon-button" aria-label={'Hapus pengingat ' + row.title} onClick={() => cancel(row.id)}><Trash2 size={14} /></button></li>)}</ul>
    </section>
  </>
}
