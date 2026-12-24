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
  const run = (op: 'download' | 'ringan' | 'cancel' | 'remove') => { setConfirm(false); void window.hermes.localBrain(op).then(setBrain).catch(() => {}) }
  const light = brain?.light
  const text = !brain ? 'Memeriksa…'
    : brain.state === 'downloading' && light?.downloading ? 'Mengunduh versi ringan ' + Math.round(brain.progress * 100) + '% dari ' + gigabytes(light.size)
    : brain.state === 'ready' ? (brain.full && light?.ready ? brain.name + ' dan ' + light.name + ' siap. Versi ringan dipakai otomatis kalau RAM sedang tipis.' : brain.name + ' siap. Dipakai kalau model lain tidak bisa menjawab.')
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
    {light && !light.ready && brain?.state !== 'downloading' && <div className="model-entry"><div className="model-provider-row"><div><b>Versi ringan</b><span>{light.name}, unduh {gigabytes(light.size)}. Cukup sekitar {light.needs} GB RAM kosong, jadi tetap jalan waktu kamu main game atau banyak aplikasi terbuka. Jawabannya lebih sederhana.</span></div>
      <button type="button" className="secondary-button" onClick={() => run('ringan')}>Unduh</button></div></div>}
    {brain?.state === 'ready' && <div className="model-entry"><div className="model-provider-row"><div><b>Obrolan ringan di laptop</b><span>Sapaan dan pertanyaan singkat dijawab otak lokal dulu, jadi hemat kuota dan tidak keluar dari laptop. Bisa sedikit lebih lambat.</span></div>
      <label className="toggle"><input type="checkbox" aria-label="Obrolan ringan di laptop" checked={localFirst} onChange={() => void onPersist({ localFirst: !localFirst })} /><span /></label></div></div>}
  </>
}
