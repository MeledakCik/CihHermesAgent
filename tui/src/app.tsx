import React, {useEffect, useRef, useState} from 'react'
import {Box, Static, Text, useApp, useInput, usePaste, useWindowSize, useAnimation} from 'ink'
import {randomUUID} from 'node:crypto'
import {Client} from './client.js'
import {Markdown} from './markdown.js'
import {Banner} from './banner.js'
import {theme} from './theme.js'
import {COMMANDS, complete} from './commands.js'

type Turn = {role: 'user' | 'assistant'; text: string; provider?: string; error?: boolean}
type Item = {key: string; kind: 'banner' | 'user' | 'assistant' | 'note'; text: string; provider?: string; error?: boolean; steps?: string[]; seconds?: number}
type PlanRow = {key: string; label: string; state: string}
type Live = {id: string; text: string; provider: string; steps: string[]; plan: PlanRow[]; status: string; started: number}
type Ask = {id: string; token: string; title: string; info: string; detail?: string; button?: string; kind?: string}
type Status = {version: string; provider: string; modelProvider: string; modelId: string; cikMode: string; mode: string; workspacePath: string; signedIn: boolean}
type Listed = {id: string; title: string; updatedAt: number; messageCount: number}

const SPIN = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']

export function modelLabel(s?: Status) {
  if (!s) return 'Model: menyambung…'
  const name = s.modelProvider && s.modelProvider !== 'default' ? s.modelProvider : 'Cik Hermes'
  return 'Model: ' + [name, s.modelId, s.cikMode].filter(Boolean).join(' · ')
}

function shortFolder(p = '') {
  const parts = p.split(/[\\/]/).filter(Boolean)
  return parts.length > 2 ? '…\\' + parts.slice(-2).join('\\') : p
}

function footerFolder(p = '', width: number) {
  const f = shortFolder(p)
  return f.length <= width / 3 ? f : '…\\' + (p.split(/[\\/]/).filter(Boolean).pop() || '')
}

function Spinner({label, started}: {label: string; started: number}) {
  const {frame} = useAnimation({interval: 90})
  const secs = Math.floor((Date.now() - started) / 1000)
  return (
    <Text>
      <Text color={theme.accent}>{SPIN[frame % SPIN.length]} </Text>
      <Text>{label}</Text>
      <Text dimColor> · {secs}d · Esc untuk stop</Text>
    </Text>
  )
}

function Row({item}: {item: Item}) {
  if (item.kind === 'user') return (
    <Box marginTop={1}>
      <Text color={theme.accent} bold>› </Text>
      <Text color={theme.user}>{item.text}</Text>
    </Box>
  )
  if (item.kind === 'note') return <Box marginTop={1}><Text dimColor>{item.text}</Text></Box>
  return (
    <Box flexDirection="column" marginTop={1}>
      {item.steps?.length ? (
        <Box flexDirection="column" marginBottom={1}>
          {item.steps.slice(-6).map((s, i) => <Text key={i} dimColor>  ⎿ {s}</Text>)}
        </Box>
      ) : null}
      <Box>
        <Text color={item.error ? theme.error : theme.accent}>● </Text>
        <Box flexDirection="column" flexGrow={1}>
          {item.error ? <Text color={theme.error}>{item.text}</Text> : <Markdown text={item.text || '(kosong)'} />}
        </Box>
      </Box>
      <Text dimColor>  {[item.provider, item.seconds != null ? item.seconds + ' detik' : ''].filter(Boolean).join(' · ')}</Text>
    </Box>
  )
}

export function App({client}: {client: Client}) {
  const {exit} = useApp()
  const {columns} = useWindowSize()
  const [items, setItems] = useState<Item[]>([{key: 'banner', kind: 'banner', text: ''}])
  const [status, setStatusState] = useState<Status>()
  const statusRef = useRef<Status | undefined>(undefined)
  const setStatus = (s: Status) => { statusRef.current = s; setStatusState(s) }
  const [, setTick] = useState(0)
  const liveRef = useRef<Live | null>(null)
  const live = liveRef.current
  const setLive = (fn: Live | null | ((l: Live | null) => Live | null)) => {
    liveRef.current = typeof fn === 'function' ? fn(liveRef.current) : fn
    setTick(t => t + 1)
  }
  const [ask, setAsk] = useState<Ask | null>(null)
  const askAt = useRef(0)
  const [draft, setDraft] = useState('')
  const [cursor, setCursor] = useState(0)
  const [picker, setPicker] = useState<{rows: Listed[]; index: number} | null>(null)
  const [quitArmed, setQuitArmed] = useState(false)
  const [disconnected, setDisconnected] = useState(false)
  const turns = useRef<Turn[]>([])
  const convo = useRef<string>(randomUUID())
  const sent = useRef<string[]>([])
  const sentIndex = useRef(-1)

  const note = (text: string) => setItems(cur => [...cur, {key: randomUUID(), kind: 'note', text}])

  useEffect(() => {
    client.call<Status>('status').then(setStatus).catch(() => {})
    const onChat = (e: any) => {
      const cur = liveRef.current
      if (!cur || e.id !== cur.id) return
      if (e.type === 'chunk') setLive(l => l && {...l, text: l.text + (e.text || '')})
      else if (e.type === 'provider') setLive(l => l && {...l, provider: e.text || ''})
      else if (e.type === 'activity' && e.text) setLive(l => l && {...l, steps: [...l.steps, e.text].slice(-30), status: e.text})
      else if (e.type === 'status' && e.text) setLive(l => l && {...l, status: e.text})
      else if (e.type === 'plan' && Array.isArray(e.data?.rows)) setLive(l => l && {...l, plan: e.data.rows})
      else if (e.type === 'operation') {
        if (e.data?.clear) setAsk(null)
        else if (e.data?.token) { askAt.current = Date.now(); setAsk({id: e.id, token: e.data.token, title: e.data.title || 'Izinkan?', info: e.data.info || '', detail: e.data.detail, button: e.data.button, kind: e.data.kind}) }
      } else if (e.type === 'done' || e.type === 'error') finish(e.type === 'error' ? e.text || 'Gagal.' : '')
    }
    const onClosed = () => setDisconnected(true)
    client.on('chat', onChat)
    client.on('closed', onClosed)
    return () => { client.off('chat', onChat); client.off('closed', onClosed) }
  }, [])

  function finish(error: string) {
    const cur = liveRef.current
    if (!cur) return
    setLive(null)
    setAsk(null)
    const text = error ? (cur.text ? cur.text + '\n\n' : '') + error : cur.text
    const seconds = Math.round((Date.now() - cur.started) / 1000)
    setItems(list => [...list, {key: cur.id, kind: 'assistant', text, provider: cur.provider, error: Boolean(error) && !cur.text, steps: cur.steps, seconds}])
    turns.current.push({role: 'assistant', text: text || '(kosong)', provider: cur.provider, ...(error ? {error: true} : {})})
    // Keep the chat in the desktop app's history too.
    void client.call('conversation.save', {conversation: {
      id: convo.current, workspacePath: statusRef.current?.workspacePath || '',
      messages: turns.current.map(t => ({id: randomUUID(), ...t})),
    }}).catch(() => {})
  }

  async function send(prompt: string) {
    const history = turns.current.filter(t => !t.error).map(({role, text}) => ({role, text}))
    setItems(list => [...list, {key: randomUUID(), kind: 'user', text: prompt}])
    turns.current.push({role: 'user', text: prompt})
    const id = randomUUID()
    const l: Live = {id, text: '', provider: '', steps: [], plan: [], status: 'Menyiapkan agent…', started: Date.now()}
    setLive(l)
    try {
      await client.call('chat.start', {id, prompt, history})
    } catch (error: any) {
      finish(error?.message || 'Gagal memulai agent.')
    }
  }

  async function command(line: string) {
    const [name, ...rest] = line.trim().split(/\s+/)
    const arg = rest.join(' ')
    switch (name) {
      case '/help':
        return note(COMMANDS.map(c => c.name.padEnd(10) + c.help).join('\n') + '\n\nEnter kirim · \\ lalu Enter baris baru · ↑/↓ pesan sebelumnya · Tab lengkapi perintah · Esc stop')
      case '/baru':
        turns.current = []
        convo.current = randomUUID()
        return note('Percakapan baru dimulai.')
      case '/status': {
        const s = await client.call<Status>('status').catch(() => undefined)
        if (s) setStatus(s)
        return note(s ? [modelLabel(s), 'Mode: ' + s.mode, 'Folder: ' + s.workspacePath, 'Akun: ' + (s.signedIn ? 'masuk' : 'belum masuk'), 'Aplikasi: v' + s.version].join('\n') : 'Tidak bisa membaca status.')
      }
      case '/riwayat': {
        const rows = await client.call<Listed[]>('conversation.list').catch(() => [])
        if (!rows.length) return note('Belum ada riwayat.')
        return setPicker({rows: rows.slice(0, 20), index: 0})
      }
      case '/jadwal': {
        const jobs = await client.call('jobs.list').catch(() => null)
        return note(jobs ? (typeof jobs === 'string' ? jobs : JSON.stringify(jobs, null, 2)) : 'Tugas terjadwal belum tersedia di versi app ini.')
      }
      case '/bersih':
        process.stdout.write('\x1b[2J\x1b[3J\x1b[H')
        return setItems([{key: randomUUID(), kind: 'banner', text: ''}])
      case '/keluar':
        client.close()
        return exit()
      default:
        return note('Perintah tidak dikenal: ' + name + '. Ketik /help.' + (arg ? '' : ''))
    }
  }

  async function open(row: Listed) {
    setPicker(null)
    const c = await client.call<any>('conversation.load', {id: row.id}).catch(() => null)
    if (!c) return note('Riwayat tidak bisa dibuka.')
    convo.current = c.id
    turns.current = c.messages.map((m: any) => ({role: m.role, text: m.text, provider: m.provider, ...(m.error ? {error: true} : {})}))
    setItems(list => [...list, {key: randomUUID(), kind: 'note', text: '── ' + c.title + ' ──'},
      ...c.messages.slice(-10).map((m: any) => ({key: randomUUID(), kind: m.role === 'user' ? 'user' : 'assistant', text: m.text, provider: m.provider, error: m.error} as Item))])
  }

  function submit() {
    const text = draft.trim()
    if (!text) return
    sent.current = [text, ...sent.current.filter(s => s !== text)].slice(0, 50)
    sentIndex.current = -1
    setDraft('')
    setCursor(0)
    if (text.startsWith('/')) return void command(text)
    if (live) return note('Tunggu jawaban selesai, atau Esc untuk stop.')
    void send(text)
  }

  usePaste(text => {
    if (ask || picker) return
    const clean = text.replace(/\r\n?/g, '\n')
    setDraft(d => d.slice(0, cursor) + clean + d.slice(cursor))
    setCursor(c => c + clean.length)
  })

  useInput((input, key) => {
    if (key.ctrl && input === 'c') {
      if (live) return void client.call('chat.cancel', {id: live.id}).catch(() => {})
      if (draft) { setDraft(''); setCursor(0); return }
      if (quitArmed) { client.close(); return exit() }
      setQuitArmed(true)
      setTimeout(() => setQuitArmed(false), 2000)
      return
    }
    if (ask) {
      // A card can appear while the person is typing, so early keys and Enter never answer it.
      if (Date.now() - askAt.current < 1000) return
      if (input === 'y' || input === 'Y') { void client.call('chat.decide', {id: ask.id, token: ask.token, allow: true}); setAsk(null) }
      else if (input === 'n' || input === 'N' || key.escape) { void client.call('chat.decide', {id: ask.id, token: ask.token, allow: false}); setAsk(null) }
      return
    }
    if (picker) {
      if (key.upArrow) setPicker(p => p && {...p, index: Math.max(0, p.index - 1)})
      else if (key.downArrow) setPicker(p => p && {...p, index: Math.min(p.rows.length - 1, p.index + 1)})
      else if (key.return) void open(picker.rows[picker.index])
      else if (key.escape) setPicker(null)
      return
    }
    if (key.escape) {
      if (live) void client.call('chat.cancel', {id: live.id}).catch(() => {})
      return
    }
    if (key.return) {
      if (draft.slice(0, cursor).endsWith('\\')) {
        setDraft(d => d.slice(0, cursor - 1) + '\n' + d.slice(cursor))
        return
      }
      return submit()
    }
    if (key.tab) {
      const done = complete(draft)
      if (done) { setDraft(done); setCursor(done.length) }
      return
    }
    if (key.upArrow || key.downArrow) {
      const next = Math.max(-1, Math.min(sent.current.length - 1, sentIndex.current + (key.upArrow ? 1 : -1)))
      sentIndex.current = next
      const value = next < 0 ? '' : sent.current[next]
      setDraft(value)
      setCursor(value.length)
      return
    }
    if (key.leftArrow) return setCursor(c => Math.max(0, c - 1))
    if (key.rightArrow) return setCursor(c => Math.min(draft.length, c + 1))
    if (key.home || (key.ctrl && input === 'a')) return setCursor(0)
    if (key.end || (key.ctrl && input === 'e')) return setCursor(draft.length)
    if (key.ctrl && input === 'u') { setDraft(d => d.slice(cursor)); setCursor(0); return }
    if (key.backspace || key.delete) {
      if (key.delete && !key.backspace && cursor < draft.length && process.platform !== 'win32') {
        setDraft(d => d.slice(0, cursor) + d.slice(cursor + 1))
        return
      }
      if (cursor === 0) return
      setDraft(d => d.slice(0, cursor - 1) + d.slice(cursor))
      setCursor(c => c - 1)
      return
    }
    if (input && !key.ctrl && !key.meta) {
      setDraft(d => d.slice(0, cursor) + input + d.slice(cursor))
      setCursor(c => c + input.length)
    }
  })

  const width = Math.max(20, columns || 80)
  const hint = draft.startsWith('/') && !draft.includes(' ') ? COMMANDS.filter(c => c.name.startsWith(draft)) : []

  return (
    <Box flexDirection="column">
      <Static items={items}>
        {item => item.kind === 'banner'
          ? <Banner key={item.key} width={width} version={status?.version || client.version} model={modelLabel(status)} folder={shortFolder(status?.workspacePath)} />
          : <Row key={item.key} item={item} />}
      </Static>

      {live ? (
        <Box flexDirection="column" marginTop={1}>
          {live.plan.length ? (
            <Box flexDirection="column" marginBottom={1}>
              {live.plan.map((r, i) => (
                <Text key={i}>
                  <Text color={r.state === 'done' ? theme.ok : r.state === 'active' ? theme.accent : r.state === 'failed' ? theme.error : theme.border}>
                    {r.state === 'done' ? '  ✓ ' : r.state === 'active' ? '  ✱ ' : r.state === 'failed' ? '  ✗ ' : '  ○ '}
                  </Text>
                  <Text dimColor={r.state !== 'active'}>{r.label}</Text>
                </Text>
              ))}
            </Box>
          ) : null}
          {live.steps.slice(-4).map((s, i) => <Text key={i} dimColor>  ⎿ {s}</Text>)}
          {live.text ? (
            <Box>
              <Text color={theme.accent}>● </Text>
              <Box flexDirection="column" flexGrow={1}><Markdown text={live.text} /></Box>
            </Box>
          ) : null}
          <Spinner label={live.text ? 'Menulis…' : live.status} started={live.started} />
        </Box>
      ) : null}

      {ask ? (
        <Box flexDirection="column" borderStyle="round" borderColor={theme.warn} paddingX={1} marginTop={1}>
          <Text bold color={theme.warn}>Cik Hermes minta izin</Text>
          <Text bold>{ask.title}</Text>
          {ask.info ? <Text dimColor>{ask.info}</Text> : null}
          {ask.detail ? <Text color={theme.code}>{String(ask.detail)}</Text> : null}
          <Text>
            <Text color={theme.ok} bold>[y] </Text><Text>{ask.button || 'Izinkan'}</Text>
            <Text>   </Text>
            <Text color={theme.error} bold>[n] </Text><Text>Tolak</Text>
          </Text>
        </Box>
      ) : null}

      {picker ? (
        <Box flexDirection="column" borderStyle="round" borderColor={theme.accent} paddingX={1} marginTop={1}>
          <Text bold>Riwayat percakapan</Text>
          {picker.rows.map((r, i) => (
            <Text key={r.id} color={i === picker.index ? theme.accent : undefined}>
              {i === picker.index ? '› ' : '  '}{r.title.slice(0, Math.max(10, width - 30))}
              <Text dimColor>  {r.messageCount} pesan · {new Date(r.updatedAt).toLocaleDateString('id-ID')}</Text>
            </Text>
          ))}
          <Text dimColor>↑/↓ pilih · Enter buka · Esc tutup</Text>
        </Box>
      ) : null}

      <Box borderStyle="round" borderColor={disconnected ? theme.error : live ? theme.border : theme.accent} paddingX={1} marginTop={1}>
        <Text color={theme.accent} bold>› </Text>
        <Box flexGrow={1}>
          {draft ? (
            <Text>
              {draft.slice(0, cursor)}
              <Text inverse>{draft[cursor] && draft[cursor] !== '\n' ? draft[cursor] : ' '}</Text>
              {draft[cursor] === '\n' ? '\n' : ''}{draft.slice(cursor + 1)}
            </Text>
          ) : (
            <Text><Text inverse> </Text><Text dimColor>{live ? 'Cik Hermes sedang bekerja…' : 'Tanya apa saja, atau /help'}</Text></Text>
          )}
        </Box>
      </Box>
      {hint.length ? (
        <Box flexDirection="column" paddingX={2}>
          {hint.map(c => <Text key={c.name}><Text color={theme.accent}>{c.name.padEnd(10)}</Text><Text dimColor>{c.help}</Text></Text>)}
        </Box>
      ) : (
        <Box paddingX={2}>
          <Box flexGrow={1} flexShrink={1} marginRight={2}><Text dimColor wrap="truncate-end">{disconnected ? 'Terputus dari app. Buka Cik Hermes lalu jalankan ulang.' : quitArmed ? 'Tekan Ctrl+C sekali lagi untuk keluar' : modelLabel(status) + ' · ' + (status?.mode || '')}</Text></Box>
          <Box flexShrink={0}><Text dimColor wrap="truncate-start">{footerFolder(status?.workspacePath, width)}</Text></Box>
        </Box>
      )}
    </Box>
  )
}
