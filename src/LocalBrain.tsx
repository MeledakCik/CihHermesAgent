import { useEffect, useState } from 'react'

const gigabytes = (bytes: number) => (bytes / 1e9).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' GB'

// What happens when a model is out of quota: move on to another connected one, and at the end to the model on this laptop.
export function LocalBrain({ autoFallback, localFirst, onPersist }: { autoFallback: boolean; localFirst: boolean; onPersist: (next: { autoFallback?: boolean; localFirst?: boolean }) => unknown }) {
  const [brain, setBrain] = useState<LocalBrainState>()
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    void window.hermes.localBrain().then(setBrain).catch(() => {})
    return window.hermes.onLocalBrain(setBrain)
  }, [])
  const run = (op: 'download' | 'cancel' | 'remove') => { setConfirm(false); void window.hermes.localBrain(op).then(setBrain).catch(() => {}) }
  const text = !brain ? 'Memeriksa…'
    : brain.state === 'ready' ? brain.name + ' siap. Dipakai kalau model lain tidak bisa menjawab.'
      : brain.state === 'downloading' ? 'Mengunduh ' + Math.round(brain.progress * 100) + '% dari ' + gigabytes(brain.size)
        : 'Cadangan tanpa internet dan tanpa kuota. Opsional, unduh ' + gigabytes(brain.size) + ' sekali, perlu sekitar 4 GB RAM kosong saat dipakai.'
  return <>
    <div className="model-entry"><div className="model-provider-row"><div><b>Pindah model otomatis</b><span>Kalau kuota satu model habis, permintaan dilanjutkan oleh model lain yang kamu sambungkan.</span></div>
      <label className="toggle"><input type="checkbox" aria-label="Pindah model otomatis" checked={autoFallback} onChange={() => void onPersist({ autoFallback: !autoFallback })} /><span /></label></div></div>
    <div className="model-entry"><div className="model-provider-row"><div><b>Otak lokal</b><span role="status">{text}</span></div>
      {brain?.state === 'missing' && <button type="button" className="secondary-button" onClick={() => run('download')}>Unduh</button>}
      {brain?.state === 'downloading' && <button type="button" className="secondary-button" onClick={() => run('cancel')}>Hentikan</button>}
      {brain?.state === 'ready' && (confirm
        ? <><button type="button" className="secondary-button" onClick={() => run('remove')}>Ya, hapus</button><button type="button" className="text-button" onClick={() => setConfirm(false)}>Batal</button></>
        : <button type="button" className="text-button" onClick={() => setConfirm(true)}>Hapus</button>)}</div>
      {brain?.error && <p className="model-notice" role="alert">{brain.error}</p>}</div>
    {brain?.state === 'ready' && <div className="model-entry"><div className="model-provider-row"><div><b>Obrolan ringan di laptop</b><span>Sapaan dan pertanyaan singkat dijawab otak lokal dulu, jadi hemat kuota dan tidak keluar dari laptop. Bisa sedikit lebih lambat.</span></div>
      <label className="toggle"><input type="checkbox" aria-label="Obrolan ringan di laptop" checked={localFirst} onChange={() => void onPersist({ localFirst: !localFirst })} /><span /></label></div></div>}
  </>
}
