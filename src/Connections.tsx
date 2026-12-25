import { useCallback, useEffect, useState } from 'react'
import { Headset, MessageCircle, Moon, Server, Smartphone } from 'lucide-react'
import './connections.css'

const reason = (error: unknown) => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '') : 'Belum berhasil. Coba lagi.'
const states = { off: 'Mati', wait: 'Menyambung…', on: 'Tersambung', retry: 'Mencoba lagi', refused: 'Perlu diperbaiki' }
const kinds = [['tasks', 'Tugas lama selesai atau butuh izin'], ['jobs', 'Hasil tugas terjadwal'], ['reminders', 'Pengingat dan ringkasan pagi']] as const
const Link = ({ to, children }: { to: string; children: string }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

const intro: Record<string, string> = {
  telegram: 'Pemberitahuan ke HP, pantau tugas, dan balas pelanggan lewat bot Telegram milikmu.',
  discord: 'Hal yang sama lewat DM ke bot Discord milikmu.',
  whatsapp: 'Balas pelanggan otomatis lewat nomor bisnis WhatsApp resmi.',
}
const fields: Record<string, [string, string][]> = { whatsapp: [['phoneId', 'Phone number ID'], ['token', 'Token akses'], ['secret', 'App secret']] }

function Steps({ id }: { id: string }) {
  if (id === 'whatsapp') return <ol>
    <li>Buat aplikasi di <Link to="https://developers.facebook.com/apps">Meta for Developers</Link> dengan pilihan Connect with customers through WhatsApp.</li>
    <li>Di API Setup, tambahkan nomor bisnismu, lalu salin Phone number ID.</li>
    <li>Di <Link to="https://business.facebook.com/latest/settings">Business Settings</Link>, buka System users, lalu buat token dengan izin whatsapp_business_messaging dan whatsapp_business_management. Token bawaan API Setup cepat kedaluwarsa.</li>
    <li>Salin App secret dari App settings → Basic.</li></ol>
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
  const [values, setValues] = useState<Record<string, string>>({})
  const inputs = fields[link.id]
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [name, setName] = useState(link.cs.name)
  const [info, setInfo] = useState(link.cs.info)
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const run = async (op: ConnectionOp, value?: string | boolean | ConnectionChange | Record<string, string>, done = '') => {
    setBusy(true); setNotice('')
    try { apply(await window.hermes.connections(op, link.id, value)); setNotice(done); return true }
    catch (error) { setNotice(reason(error)); return false }
    finally { setBusy(false) }
  }
  const connect = async () => { if (await run('connect', inputs ? values : token)) { setToken(''); setValues({}) } }
  const test = async () => {
    setBusy(true); setAnswer(''); setNotice('')
    try { setAnswer(await window.hermes.connections('try', link.id, question)) } catch (error) { setNotice(reason(error)) } finally { setBusy(false) }
  }
  const edited = name !== link.cs.name || info !== link.cs.info
  return <section className="settings-card connection-card" data-link={link.id}>
    <div className="settings-card-heading"><div className="settings-icon blue"><MessageCircle size={17} /></div><div><b>{link.name}</b><p>{intro[link.id]}</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>{link.bot?.name || (link.customersOnly ? 'Nomor belum ada' : 'Bot belum ada')}</b><span role="status">{link.connected ? states[link.state] + (link.note ? '. ' + link.note : '') : 'Belum tersambung.'}</span></div>
      {link.connected && <div className="connection-buttons">
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void run('enable', !link.enabled)}>{link.enabled ? 'Matikan' : 'Nyalakan'}</button>
        <button type="button" className="text-button" disabled={busy} onClick={() => void run('disconnect')}>Hapus token</button></div>}</div>
    {(!link.connected || link.state === 'refused') && <>
      <div className="connection-steps"><Steps id={link.id} /></div>
      <form className={inputs ? 'connection-token connection-fields' : 'connection-token'} onSubmit={event => { event.preventDefault(); void connect() }}>
        {inputs ? inputs.map(([key, label]) => <label key={key}>{label}<input type={key === 'phoneId' ? 'text' : 'password'} name={key} autoComplete="off" spellCheck={false} maxLength={600} value={values[key] || ''} onChange={event => { const text = event.target.value; setValues(old => ({ ...old, [key]: text })) }} /></label>) : <input type="password" autoComplete="off" spellCheck={false} maxLength={200} aria-label={'Token bot ' + link.name} placeholder="Tempel token bot di sini" value={token} onChange={event => setToken(event.target.value)} />}
        <button type="submit" className="primary-button" disabled={busy || (inputs ? inputs.some(([key]) => !values[key]?.trim()) : !token.trim())}>Sambungkan</button></form>
      <p className="connection-hint">Token disimpan terenkripsi di laptop ini dan hanya dikirim ke {link.customersOnly ? 'Meta' : link.name}. Jangan tempel token di chat.</p></>}
    {link.connected && link.state !== 'refused' && <>
      {link.hook && <Hook hook={link.hook} />}
      {link.customersOnly ? null : !link.owner ? <div className="connection-pair"><b><Smartphone size={14} /> Pasangkan HP-mu</b>
        {link.id === 'discord' && link.bot && <span>Undang bot dulu ke server milikmu: <Link to={link.bot.link}>buka undangan</Link>.</span>}
        {link.code ? <><span>Kirim kode ini sebagai pesan pribadi ke {link.id === 'telegram' && link.bot ? <Link to={link.bot.link}>{link.bot.name}</Link> : 'bot itu'}. Berlaku 10 menit dan hanya untuk satu akun.</span><code>{link.code.text}</code></>
          : <button type="button" className="secondary-button" disabled={busy} onClick={() => void run('code')}>Buat kode baru</button>}</div>
        : <div className="provider-settings-row background-setting-row"><div><b>HP milik {link.owner}</b><span>Hanya akun ini yang bisa memberi perintah. Isi pemberitahuan dan jawabannya lewat server {link.name}.</span></div>
          <div className="connection-buttons"><button type="button" className="secondary-button" disabled={busy} onClick={() => void run('hello', undefined, 'Pesan tes terkirim.')}>Kirim tes</button><button type="button" className="text-button" disabled={busy} onClick={() => void run('unpair')}>Lepas</button></div></div>}
      {link.owner && !link.customersOnly && <>
        <div className="connection-kinds"><b>Beri tahu HP saat</b>{kinds.map(([key, text]) => <label key={key}><input type="checkbox" checked={link.notify[key]} disabled={busy} onChange={() => void run('set', { notify: { [key]: !link.notify[key] } })} />{text}</label>)}</div>
        <Toggle title="Terima perintah dari HP" text="Tugas yang kamu kirim dikerjakan di laptop ini. Langkah berisiko tetap minta izin lewat tombol di HP." on={link.commands} disabled={busy} change={() => void run('set', { commands: !link.commands })} /></>}
      {(link.owner || link.customersOnly) && <details className="connection-cs" open={link.cs.on || link.waiting.length > 0}><summary><Headset size={14} /> Balas pelanggan otomatis (CS){link.cs.on && <em>menyala</em>}</summary>
          <p>Orang yang mengirim pesan ke {link.customersOnly ? 'nomor' : 'bot'} ini dijawab AI hanya dari informasi di bawah. Kalau jawabannya tidak ada di sana, pesannya diteruskan ke HP-mu{link.customersOnly && ' lewat Telegram atau Discord yang sudah dipasangkan'}. Pesan pelanggan diproses model AI yang kamu pakai.</p>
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
        </details>}
    </>}
    {notice && <p className="model-notice" role="alert">{notice}</p>}
  </section>
}

function Hook({ hook }: { hook: NonNullable<ConnectionLink['hook']> }) {
  return <details className="connection-cs"><summary>Alamat untuk menerima pesan</summary>
    <p>Meta mengirim pesan ke alamat HTTPS, jadi laptop ini perlu satu alamat tetap. Selama laptop mati, Meta mencoba mengirim ulang sampai 7 hari. Pesan yang sudah lewat 24 jam tidak dijawab otomatis.</p>
    <div className="connection-steps"><ol>
      <li>Belum punya domain: pasang <Link to="https://ngrok.com/download">ngrok</Link>, lalu jalankan <code>ngrok http {hook.port}</code>. Akun gratisnya mendapat satu alamat tetap.</li>
      <li>Punya domain di Cloudflare: buat <Link to="https://dash.cloudflare.com/?to=/:account/tunnels">Tunnel</Link> ke <code>http://localhost:{hook.port}</code>.</li>
      <li>Di Meta, buka Configuration pada WhatsApp. Isi Callback URL dengan alamat itu ditambah <code>{hook.path}</code>, dan Verify token dengan <code className="connection-verify">{hook.verify}</code></li>
      <li>Aktifkan field messages, lalu pasang aplikasi Meta ke mode Live.</li></ol></div>
  </details>
}

// Chat apps the person connects with their own bot: notifications, orders from the phone, and customer answers.
export function Connections({ startAtLogin, onStartAtLogin }: { startAtLogin: boolean; onStartAtLogin: (on: boolean) => void }) {
  const [state, setState] = useState<ConnectionsState>()
  const [notice, setNotice] = useState('')
  const [folder, setFolder] = useState('')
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
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Moon size={17} /></div><div><b>Tetap jalan 24 jam</b><p>Sambungan bekerja selama laptop menyala, tidak tidur, dan online. Menutup layar laptop bisa tetap menidurkannya, tergantung pengaturan Windows.</p></div></div>
      <Toggle title="Jangan tidur selama dicolok" text="Layar tetap boleh mati. Saat memakai baterai, laptop tidur seperti biasa." on={state?.awake === true} disabled={!state} change={() => void window.hermes.connections('awake', '', !state?.awake).then(setState).catch(error => setNotice(reason(error)))} />
      <Toggle title="Mulai saat Windows masuk" text="Sambungan hidup lagi sendiri setelah laptop direstart dan kamu login." on={startAtLogin} change={() => onStartAtLogin(!startAtLogin)} />
    </section>
    <section className="settings-card connection-card" data-card="server">
      <div className="settings-card-heading"><div className="settings-icon blue"><Server size={17} /></div><div><b>Pakai server sendiri</b><p>CS tetap menjawab walaupun laptop mati. Server butuh Node.js 22, dan langkahnya ada di BACA-DULU.md. Token tidak ikut disalin, jadi kamu mengisinya di server.</p></div></div>
      <div className="provider-settings-row background-setting-row"><div><b>File server</b><span role="status">{folder ? 'Tersimpan di ' + folder : 'Berisi program CS dan informasi usahamu.'}</span></div>
        <div className="connection-buttons"><button type="button" className="secondary-button" onClick={() => void window.hermes.connections('server').then(setFolder).catch(error => setNotice(reason(error)))}>Siapkan file server</button></div></div>
    </section>
  </>
}
