import { useEffect, useRef, useState } from 'react'
import { CalendarClock, History, Pause, Pencil, Play, Sparkles, Square, Trash2 } from 'lucide-react'
import './scheduled.css'

type View = Awaited<ReturnType<typeof window.hermes.scheduledJobs>>
type Job = View['jobs'][number]
type Template = Awaited<ReturnType<typeof window.hermes.scheduledTemplates>>[number]
type Draft = { id?: string; name: string; prompt: string; when: string; times: string; catchUp: boolean; useLast: boolean; from: string }
const empty: Draft = { name: '', prompt: '', when: '', times: '', catchUp: true, useLast: true, from: '' }
const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Perubahan belum tersimpan.'
const statusClass: Record<string, string> = { ok: 'ok', silent: 'quiet', failed: 'bad', stopped: 'bad', missed: 'quiet', interrupted: 'bad' }

// Scheduled tasks: prompts Cik Hermes runs by itself on a schedule. Based on the cron of Hermes Agent by Nous Research.
export function ScheduledJobs() {
  const [view, setView] = useState<View>()
  const [templates, setTemplates] = useState<Template[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [preview, setPreview] = useState<{ ok: boolean; text: string } | null>(null)
  const [open, setOpen] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const promptRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    let alive = true
    const load = () => void window.hermes.scheduledJobs().then(value => { if (alive) setView(value) }).catch(error => { if (alive) setNotice(reason(error)) })
    load()
    void window.hermes.scheduledTemplates().then(setTemplates).catch(() => {})
    const stop = window.hermes.onScheduleChanged(load)
    const timer = setInterval(load, 30000)
    return () => { alive = false; stop(); clearInterval(timer) }
  }, [])
  useEffect(() => {
    if (!draft?.when.trim()) { setPreview(null); return }
    let alive = true
    const timer = setTimeout(() => void window.hermes.schedulePreview(draft.when).then(value => { if (alive) setPreview(value) }).catch(() => {}), 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [draft?.when])
  const act = (op: 'pause' | 'resume' | 'remove' | 'run' | 'cancel', id: string) => {
    setNotice('')
    void window.hermes.scheduledJobs(op, id).then(value => { setView(value); if (op === 'run') setNotice('Berjalan di latar. Hasilnya muncul sebagai notifikasi.') }).catch(error => setNotice(reason(error)))
  }
  const save = async () => {
    if (!draft) return
    setBusy(true); setNotice('')
    try {
      const times = Number(draft.times)
      const value = { name: draft.name, prompt: draft.prompt, when: draft.when, times: Number.isInteger(times) && times > 0 ? times : null, catchUp: draft.catchUp, useLast: draft.useLast, from: draft.from || null }
      setView(await window.hermes.scheduledJobs(draft.id ? 'update' : 'add', draft.id || '', value))
      setDraft(null)
    } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  const edit = (job: Job) => setDraft({ id: job.id, name: job.name, prompt: job.prompt, when: job.whenInput || job.when, times: job.times ? String(job.times) : '', catchUp: job.catchUp, useLast: job.useLast, from: job.from || '' })
  const applyTemplate = (t: Template) => {
    setDraft({ ...empty, name: t.title, when: t.schedule, prompt: t.slot ? t.prompt.replaceAll('{' + t.slot.name + '}', t.slot.example) : t.prompt })
    setTimeout(() => promptRef.current?.focus(), 50)
  }
  const jobs = view?.jobs || []
  return <>
    {notice && <div className="connection-message" role="status">{notice}</div>}
    <section className="settings-card scheduled-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><CalendarClock size={17} /></div><div><b>Tugas terjadwal</b><p>Perintah yang dikerjakan Cik Hermes sendiri sesuai jadwal, lalu hasilnya muncul sebagai notifikasi dan tersimpan sebagai chat. Jalan selama Cik Hermes menyala, termasuk di tray. Daftarnya tersimpan terenkripsi di laptop ini.</p></div></div>
      {!draft && <div className="scheduled-actions"><button type="button" className="primary-button" onClick={() => setDraft({ ...empty })}>Tugas baru</button><span>Bisa juga lewat chat: “jadwalkan tiap senin jam 9: rangkum berita AI”.</span></div>}
      {!draft && templates.length > 0 && <div className="scheduled-templates"><span><Sparkles size={12} /> Template</span>{templates.map(t => <button type="button" key={t.id} onClick={() => applyTemplate(t)}>{t.title}</button>)}</div>}
      {draft && <form className="scheduled-form" onSubmit={event => { event.preventDefault(); void save() }}>
        <label>Perintah<textarea ref={promptRef} rows={4} maxLength={2000} value={draft.prompt} placeholder="Contoh: Cari 5 berita terpenting tentang AI hari ini dan rangkum dengan sumbernya." onChange={e => setDraft({ ...draft, prompt: e.target.value })} /></label>
        <div className="scheduled-row">
          <label>Jadwal<input value={draft.when} maxLength={80} placeholder="tiap hari jam 07.00" onChange={e => setDraft({ ...draft, when: e.target.value })} /></label>
          <label><span>Nama <i>(opsional)</i></span><input value={draft.name} maxLength={60} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        </div>
        <p className={'scheduled-preview ' + (preview ? preview.ok ? 'ok' : 'bad' : '')}>{preview ? preview.text : 'Contoh jadwal: tiap 2 jam · tiap senin jam 9 · hari kerja jam 8 · tiap tanggal 1 jam 8 · dalam 30 menit · 2026-12-31 20:00 · cron 0 9 * * 1-5'}</p>
        <details className="scheduled-more"><summary>Pilihan lain</summary>
          <label className="check"><input type="checkbox" checked={draft.catchUp} onChange={() => setDraft({ ...draft, catchUp: !draft.catchUp })} />Kalau terlewat karena laptop mati, jalankan sekali saat menyala lagi</label>
          <label className="check"><input type="checkbox" checked={draft.useLast} onChange={() => setDraft({ ...draft, useLast: !draft.useLast })} />Berikan hasil sebelumnya supaya laporannya tidak mengulang</label>
          <div className="scheduled-row">
            <label>Berhenti setelah (kali)<input type="number" min={1} max={999} value={draft.times} placeholder="terus" onChange={e => setDraft({ ...draft, times: e.target.value })} /></label>
            <label>Pakai hasil dari tugas<select value={draft.from} onChange={e => setDraft({ ...draft, from: e.target.value })}><option value="">Tidak</option>{jobs.filter(j => j.id !== draft.id).map(j => <option key={j.id} value={j.id}>{j.name}</option>)}</select></label>
          </div>
          <p className="scheduled-hint">Tulis di perintah “kalau tidak ada yang baru, jawab [DIAM]” supaya Cik Hermes tidak mengirim notifikasi kosong.</p>
        </details>
        <div className="scheduled-actions"><button type="submit" className="primary-button" disabled={busy || draft.prompt.trim().length < 4 || !preview?.ok}>{draft.id ? 'Simpan' : 'Jadwalkan'}</button><button type="button" className="text-button" onClick={() => setDraft(null)}>Batal</button></div>
      </form>}
      {view && !jobs.length && !draft && <p className="memory-empty">Belum ada tugas terjadwal.</p>}
      <ul className="memory-list scheduled-list">{jobs.map(job => {
        const runs = view?.runs[job.id] || []
        return <li key={job.id} className={job.enabled ? '' : 'paused'}>
          <div>
            <b>{job.name}{job.running && <em className="scheduled-badge">berjalan</em>}{job.queued && <em className="scheduled-badge">antre</em>}{!job.enabled && <em className="scheduled-badge muted">{job.times && job.done >= job.times || job.schedule.kind === 'once' ? 'selesai' : 'dijeda'}</em>}</b>
            <span>{job.when}{job.enabled && job.nextText ? ' · berikutnya ' + job.nextText : ''}{job.times ? ' · ' + job.done + '/' + job.times + ' kali' : ''}{runs[0] ? ' · terakhir ' + runs[0].label : ''}</span>
            {open === job.id && <div className="scheduled-runs">
              <p className="scheduled-prompt">{job.prompt}</p>
              {!runs.length && <p className="memory-empty">Belum pernah jalan.</p>}
              {runs.map((run, i) => <div key={i} className={'scheduled-run ' + (statusClass[run.status] || '')}><span>{run.when} · {run.label}{run.manual ? ' · manual' : ''}{run.provider ? ' · ' + run.provider : ''}{run.ms ? ' · ' + Math.max(1, Math.round(run.ms / 1000)) + ' dtk' : ''}</span>{run.text && <pre>{run.text}</pre>}</div>)}
            </div>}
          </div>
          <div className="scheduled-buttons">
            {job.running
              ? <button type="button" className="icon-button" aria-label={'Hentikan ' + job.name} title="Hentikan" onClick={() => act('cancel', job.id)}><Square size={14} /></button>
              : <button type="button" className="icon-button" aria-label={'Jalankan sekarang ' + job.name} title="Jalankan sekarang" disabled={job.queued} onClick={() => act('run', job.id)}><Play size={14} /></button>}
            <button type="button" className="icon-button" aria-label={(job.enabled ? 'Jeda ' : 'Lanjutkan ') + job.name} title={job.enabled ? 'Jeda' : 'Lanjutkan'} onClick={() => act(job.enabled ? 'pause' : 'resume', job.id)}>{job.enabled ? <Pause size={14} /> : <CalendarClock size={14} />}</button>
            <button type="button" className="icon-button" aria-label={'Riwayat ' + job.name} title="Riwayat" aria-pressed={open === job.id} onClick={() => setOpen(open === job.id ? '' : job.id)}><History size={14} /></button>
            <button type="button" className="icon-button" aria-label={'Ubah ' + job.name} title="Ubah" onClick={() => edit(job)}><Pencil size={14} /></button>
            <button type="button" className="icon-button" aria-label={'Hapus ' + job.name} title="Hapus" onClick={() => act('remove', job.id)}><Trash2 size={14} /></button>
          </div>
        </li>
      })}</ul>
    </section>
  </>
}
