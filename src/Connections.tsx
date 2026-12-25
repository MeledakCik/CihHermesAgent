import { useCallback, useEffect, useState } from 'react'
import { Headset, MessageCircle, Moon, Smartphone } from 'lucide-react'
import './connections.css'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Belum berhasil. Coba lagi.'
const states = { off: 'Mati', wait: 'Menyambung…', on: 'Tersambung', retry: 'Mencoba lagi', refused: 'Perlu diperbaiki' }
const kinds = [['tasks', 'Tugas lama selesai atau butuh izin'], ['jobs', 'Hasil tugas terjadwal'], ['reminders', 'Pengingat dan ringkasan pagi']] as const
const Link = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

function Steps({ id }: { id: string }) {
  if (id === 'telegram') return <ol>
    <li>Buka <Link to="https://t.me/BotFather">@BotFather</Link> di Telegram, kirim <code>/newbot</code>, lalu ikuti petunjuknya. Namanya bebas.</li>
    <li>BotFather memberi token. Salin, lalu tempel di bawah.</li>
    <li>Klik Sambungkan, lalu pasangkan HP-mu dengan kode yang muncul.</li></ol>
  return <ol>
    <li>Buka <Link to="https://discord.com/developers/applications">Discord Developer Portal</Link>, klik New Application, lalu buka halaman Bot.</li>
    <li>Klik Reset Token, salin, lalu tempel di bawah.</li>
    <li>Setelah tersambung, undang bot ke server milikmu sendiri lewat tautan yang muncul. Discord mewajibkan ini supaya kamu bisa mengirim DM ke bot.</li></ol>
}

function Toggle({ title, text, on, disabled, change }: { title: string; text: string; on: boolean; disabled?: boolean; change: () => void }) {
  return <div className="provider-settings-row background-setting-row"><div><b>{title}</b><span>{text}</span></div><label className="toggle"><input type="checkbox" aria-label={title} checked={on} disabled={disabled} onChange={change} /><span /></label></div>
}

function Card({ link, limits, apply }: { link: ConnectionLink; limits: ConnectionsState['limits']; apply: (state: ConnectionsState) => void }) {
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [name, setName] = useState(link.cs.name)
  const [info, setInfo] = useState(link.cs.info)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const run = async (op: ConnectionOp, value?: string | boolean | ConnectionChange, done = '') => {
    setBusy(true); setNotice('')
    try { apply(await window.hermes.connections(op, link.id, value)); setNotice(done); return true }
    catch (error) { setNotice(reason(error)); return false }
    finally { setBusy(false) }
  }
  const connect = async () => { if (await run('connect', token)) setToken('') }
  const test = async () => {
    setBusy(true); setAnswer(''); setNotice('')
    try { setAnswer(await window.hermes.connections('try', link.id, question)) } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  const edited = name !== link.cs.name || info !== link.cs.info
  return <section className="settings-card connection-card" data-link={link.id}>
    <div className="settings-card-heading"><div className="settings-icon blue"><MessageCircle size={17} /></div><div><b>{link.name}</b><p>{link.id === 'telegram' ? 'Pemberitahuan ke HP, pantau tugas, dan balas pelanggan lewat bot Telegram milikmu.' : 'Hal yang sama lewat DM ke bot Discord milikmu.'}</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>{link.bot?.name || 'Bot belum ada'}</b><span role="status">{link.connected ? states[link.state] + (link.note ? '. ' + link.note : '') : 'Belum tersambung.'}</span></div>
      {link.connected && <div className="connection-buttons">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void run('enable', !link.enabled)}>{link.enabled ? 'Matikan' : 'Nyalakan'}</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void run('disconnect')}>Hapus token</button></div>}</div>
    {(!link.connected || link.state === 'refused') && <>
      <div className="connection-steps"><Steps id={link.id} /></div>
      <form className="connection-token" onSubmit={event => { event.preventDefault(); void connect() }}>
        <input type="password" autoComplete="off" spellCheck={false} maxLength={200} aria-label={'Token bot ' + link.name} placeholder="Tempel token bot di sini" value={token} onChange={event => setToken(event.target.value)} />
        <button type="submit" className="primary-button" disabled={busy || !token.trim()}>Sambungkan</button></form>
      <p className="connection-hint">Token disimpan terenkripsi di laptop ini dan hanya dikirim ke {link.name}. Jangan tempel token di chat.</p></>}
    {link.connected && link.state !== 'refused' && <>
      {!link.owner ? <div className="connection-pair"><b><Smartphone size={14} /> Pasangkan HP-mu</b>
        {link.id === 'discord' && link.bot && <span>Undang bot dulu ke server milikmu: <Link to={link.bot.link}>buka undangan</Link>.</span>}
        {link.code ? <><span>Kirim kode ini sebagai pesan pribadi ke {link.id === 'telegram' && link.bot ? <Link to={link.bot.link}>{link.bot.name}</Link> : 'bot itu'}. Berlaku 10 menit dan hanya untuk satu akun.</span><code>{link.code.text}</code></>
          : <button type="button" className="secondary-button" disabled={busy} onClick={() => void run('code')}>Buat kode baru</button>}</div>
        : <div className="provider-settings-row background-setting-row"><div><b>HP milik {link.owner}</b><span>Hanya akun ini yang bisa memberi perintah. Isi pemberitahuan dan jawabannya lewat server {link.name}.</span></div>
          <div className="connection-buttons"><button type="button" className="secondary-button" disabled={busy} onClick={() => void run('hello', undefined, 'Pesan tes terkirim.')}>Kirim tes</button><button type="button" className="text-button" disabled={busy} onClick={() => void run('unpair')}>Lepas</button></div></div>}
      {link.owner && <>
        <div className="connection-kinds"><b>Beri tahu HP saat</b>{kinds.map(([key, text]) => <label key={key}><input type="checkbox" checked={link.notify[key]} disabled={busy} onChange={() => void run('set', { notify: { [key]: !link.notify[key] } })} />{text}</label>)}</div>
        <Toggle title="Terima perintah dari HP" text="Tugas yang kamu kirim dikerjakan di laptop ini. Langkah berisiko tetap minta izin lewat tombol di HP." on={link.commands} disabled={busy} change={() => void run('set', { commands: !link.commands })} />
        <details className="connection-cs" open={link.cs.on || link.waiting.length > 0}><summary><Headset size={14} /> Balas pelanggan otomatis (CS){link.cs.on && <em>menyala</em>}</summary>
          <p>Orang lain yang mengirim pesan ke bot ini dijawab AI hanya dari informasi di bawah. Kalau jawabannya tidak ada di sana, pesannya diteruskan ke HP-mu. Pesan pelanggan diproses model AI yang kamu pakai.</p>
          <label>Nama usaha<input value={name} maxLength={60} onChange={event => setName(event.target.value)} placeholder="Kopi Senja" /></label>
          <label>Informasi usaha<textarea rows={7} maxLength={limits.info} value={info} onChange={event => setInfo(event.target.value)} placeholder={'Jam buka: setiap hari 08.00 sampai 21.00\nEs kopi susu Rp18.000\nCara pesan: tulis nama, menu, dan alamat'} /></label>
          <p className="connection-hint">Semua yang ditulis di sini bisa terbaca pelanggan, jadi jangan isi sandi atau catatan pribadi. Batas: {limits.minute} balasan per menit dan {limits.day} per hari untuk satu orang, {limits.all} per hari untuk semua.</p>
          <div className="connection-buttons">
            <button type="button" className="secondary-button" disabled={busy || !edited} onClick={() => void run('cs', { on: link.cs.on, name, info }, 'Informasi usaha tersimpan.')}>Simpan informasi</button>
            <button type="button" className={link.cs.on ? 'secondary-button' : 'primary-button'} disabled={busy} onClick={() => void run('cs', { on: !link.cs.on, name, info })}>{link.cs.on ? 'Matikan balasan otomatis' : 'Nyalakan balasan otomatis'}</button></div>
          <form className="connection-token" onSubmit={event => { event.preventDefault(); void test() }}>
            <input value={question} maxLength={500} aria-label="Coba tanya sebagai pelanggan" placeholder="Coba tanya sebagai pelanggan" onChange={event => setQuestion(event.target.value)} />
            <button type="submit" className="secondary-button" disabled={busy || edited || !question.trim()}>Coba</button></form>
          {edited && <p className="connection-hint">Simpan dulu informasinya sebelum mencoba.</p>}
          {answer && <p className="connection-answer">{answer}</p>}
          {link.waiting.length > 0 && <div className="connection-waiting"><b>Menunggu kamu</b>{link.waiting.map(person => <div key={person.id}><span>{person.name}</span><button type="button" className="text-button" disabled={busy} onClick={() => void run('release', person.id)}>Kembalikan ke bot</button></div>)}</div>}
        </details></>}
    </>}
    {notice && <p className="model-notice" role="alert">{notice}</p>}
  </section>
}

// Chat apps the person connects with their own bot: notifications, orders from the phone, and customer answers.
export function Connections({ startAtLogin, onStartAtLogin }: { startAtLogin: boolean; onStartAtLogin: (on: boolean) => void }) {
  const [state, setState] = useState<ConnectionsState>()
  const [notice, setNotice] = useState('')
  const load = useCallback(() => void window.hermes.connections().then(setState).catch(error => setNotice(reason(error))), [])
  useEffect(() => {
    load()
    const stop = window.hermes.onConnectionsChanged(load)
    // Pairing codes run out without an event.
    const timer = setInterval(load, 30000)
    return () => { stop(); clearInterval(timer) }
  }, [load])
  return <>
    {notice && <p className="model-notice" role="alert">{notice}</p>}
    {state?.links.map(link => <Card key={link.id + (link.bot?.name || '')} link={link} limits={state.limits} apply={setState} />)}
    <section className="settings-card connection-card">
      <div className="settings-card-heading"><div className="settings-icon"><MessageCircle size={17} /></div><div><b>WhatsApp Business</b><p>Belum tersedia. WhatsApp resmi butuh nomor bisnis di Meta dan server yang selalu menyala untuk menerima pesan.</p></div></div>
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Moon size={17} /></div><div><b>Tetap jalan 24 jam</b><p>Sambungan bekerja selama laptop menyala, tidak tidur, dan online. Menutup layar laptop bisa tetap menidurkannya, tergantung pengaturan Windows.</p></div></div>
      <Toggle title="Jangan tidur selama dicolok" text="Layar tetap boleh mati. Saat memakai baterai, laptop tidur seperti biasa." on={state?.awake === true} disabled={!state} change={() => void window.hermes.connections('awake', '', !state?.awake).then(setState).catch(error => setNotice(reason(error)))} />
      <Toggle title="Mulai saat Windows masuk" text="Sambungan hidup lagi sendiri setelah laptop direstart dan kamu login." on={startAtLogin} change={() => onStartAtLogin(!startAtLogin)} />
    </section>
  </>
}
