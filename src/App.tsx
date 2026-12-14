import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, BookOpen, Bot, Check, ChevronDown,
  CircleAlert, CircleCheck, FolderOpen, Globe2, LogIn, LogOut, Mic, Monitor,
  MessageSquare, MoreHorizontal, MousePointer2, Network, Plus, Search, Settings2, ShieldCheck, UserRound,
  Trash2, Volume2, X, BrainCircuit, Database, Terminal, Sparkles, Square, Power,
} from 'lucide-react'
import { supabase, supabaseConfigured } from './supabase'
import { useCikHarmesCloud } from './hooks/useCikHarmesCloud'
import './App.css'
import { Training } from './Training'
import { ProjectSync } from './ProjectSync'
import {OperationView,type LocalOperation} from './OperationView'
import {ActivityTrail} from './ActivityTrail'
import { useTrainingSync } from './hooks/useTrainingSync'
import './training.css'
import { ToolPrompt } from './ToolPrompt'
import { ModelMenu } from './ModelMenu'
import { WorkspacePanel, type PanelRequest } from './WorkspacePanel'
import {useStudio} from './useStudio'
import {Studio, ExportAnswer} from './Studio'
import { PanelLeft, PanelRight, Pencil, RotateCw, Paperclip, ListChecks } from 'lucide-react'
import './workbench.css'
import {PlanView,Launchpad} from './PlanView'
import {recoveryDraft} from './recovery'
import {flushSync} from 'react-dom'
import { PrivateSession, type SessionDraft } from './PrivateSession'

type Page = 'chat' | 'skills' | 'mcp' | 'settings'
type ProviderKey = 'codex' | 'hermes'
type ActivityKind = 'browser' | 'desktop' | 'terminal' | 'file' | 'agent'
type Message = HermesStoredMessage & { status?: string; activityKind?: ActivityKind;paused?:boolean;hint?:string }
// Keep space for a full user/assistant pair and a partial plan without trimming earlier turns.
function needsContinuation(messages:Message[]){
  return messages.length>238||messages.reduce((sum,m)=>sum+m.text.length+(m.partial?.length||0),0)>1_250_000
}
function settleTrace(rows?:ActivityRow[]):ActivityRow[]|undefined{
  return rows?.map(r=>r.state==='running'?{...r,state:'stopped'}:r)
}
function interrupted(message:Message,reason:string):Message{
  const rows=message.plan||[]
  const index=rows.some(r=>r.state==='failed'||r.state==='stopped')?-1:rows.findIndex(r=>r.state!=='done')
  return {...message,status:'',activityKind:undefined,paused:false,error:true,text:message.text.trim()||reason,
    trace:settleTrace(message.trace),
    plan:message.plan?.map((row,i)=>i===index?{...row,state:'stopped'}:row)}
}

const providerOrder: ProviderKey[] = ['codex', 'hermes']
const providerLabels: Record<ProviderKey, string> = { codex: 'Codex CLI', hermes: 'Hermes Agent' }
const hermesModelLabels: Record<HermesSettings['hermesProvider'], string> = {
  default: 'Hermes · model default', nous: 'Nous Portal · satu langganan', 'openai-codex': 'Codex · ChatGPT',
  anthropic: 'Claude', gemini: 'Gemini', deepseek: 'DeepSeek', custom: 'Endpoint khusus',
}

function AppMark(){
  return <svg aria-hidden="true" className="app-mark" width="26" height="26" viewBox="0 0 32 32" fill="none">
    <path d="M25 8 16 3 4.5 9.5v13L16 29l9-5" stroke="currentColor" strokeWidth="3.1" strokeLinejoin="round" strokeLinecap="round"/>
    <path d="M12.5 12.5v7M21 12.5v7M13 16h8m0 0h7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"/>
  </svg>
}

function AgentActivity({ status, kind }: { status: string; kind?: ActivityKind }) {
  const Icon = kind === 'browser' ? Globe2
    : kind === 'desktop' ? MousePointer2
      : kind === 'terminal' ? Terminal
        : kind === 'file' ? FolderOpen
          : kind === 'agent' ? Sparkles : null
  return <div className={`agent-status ${kind ? 'remote-activity' : ''}`} role="status" aria-live="polite" aria-atomic="true">
    <span className={`agent-activity-icon ${kind ? `activity-${kind}` : ''}`} aria-hidden="true">
      {Icon ? <Icon size={14} /> : <span className="loading-ring" />}
    </span>
    <span className="agent-activity-label">{status}</span>
    {kind && <span className="agent-activity-pulse" aria-hidden="true"><i /><i /><i /></span>}
  </div>
}

function redactCredentialText(text: string) {
  return text
    .replace(/(\b(?:password|passwd|pwd|pw|sandi|kata\s+sandi)\b\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[disamarkan]')
    .replace(/(\b(?:username|user\s*name|nim|akun|login)\s+)[^\s,;]+(?=\s*[,;]|\s+(?:password|passwd|pwd|pw|sandi)\b)/gi, '$1[disamarkan]')
}

const sameFolder = (a: string, b: string) => a?.replace(/[\\/]+$/, '').toLowerCase() === b?.replace(/[\\/]+$/, '').toLowerCase()
const folderLabel = (folder: string) => folder.split(/[\\/]/).filter(Boolean).at(-1) || folder

function IconButton({ label, onClick, children, className = '' }: { label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return <button className={`icon-button ${className}`} aria-label={label} title={label} onClick={onClick}>{children}</button>
}

type SelectOption = { value: string; label: string; description?: string; disabled?: boolean }
type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean }
type SpeechRecognizer = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<SpeechResult> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function AppSelect({ value, options, onChange, ariaLabel, className = '', icon: Icon, searchable = false, allowCustomValue = false, searchPlaceholder = 'Cari…' }: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
  icon?: React.ComponentType<{ size?: number }>
  searchable?: boolean
  allowCustomValue?: boolean
  searchPlaceholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const selected = options.find((option) => option.value === value)
  const filtered = options.filter((option) => `${option.label} ${option.description || ''}`.toLowerCase().includes(query.trim().toLowerCase()))
  const customQuery = query.trim()
  const validCustom = allowCustomValue && /^[A-Za-z0-9][A-Za-z0-9_.:/+-]{0,159}$/.test(customQuery) && !options.some((option) => option.value === customQuery)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus() }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    const list=rootRef.current?.querySelector<HTMLElement>('.app-select-options')
    const keepVisible=new ResizeObserver(()=>{
      const row=list?.querySelector<HTMLButtonElement>('[role="option"]:focus')
      if(row)row.scrollIntoView({block:'nearest',behavior:'instant'})
    })
    if(list)keepVisible.observe(list)
    const focusFrame = requestAnimationFrame(() => {
      const target = searchable
        ? rootRef.current?.querySelector<HTMLInputElement>('.app-select-search input')
        : rootRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]:not(:disabled)')
          ?? rootRef.current?.querySelector<HTMLButtonElement>('[role="option"]:not(:disabled)')
      target?.focus({preventScroll:true})
      if(!searchable)target?.scrollIntoView({block:'nearest',behavior:'instant'})
    })
    return () => {
      keepVisible.disconnect()
      cancelAnimationFrame(focusFrame)
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open, searchable])

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]:not(:disabled)') || [])
    if (!rows.length) return
    event.preventDefault()
    const current = rows.indexOf(document.activeElement as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? (current + 1) % rows.length : (current <= 0 ? rows.length - 1 : current - 1)
    rows[next]?.focus()
  }

  return <div className={`app-select ${className}`} ref={rootRef} onKeyDown={moveFocus}>
    <button ref={triggerRef} type="button" className="app-select-trigger" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open} title={selected?.label || ariaLabel} onClick={() => { setQuery(''); setOpen((current) => !current) }} onKeyDown={(event) => { if (event.key === 'ArrowDown' && !open) { event.preventDefault(); setOpen(true) } }}>
      {Icon && <Icon size={14} />}
      <span className="app-select-value">{selected?.label || value || 'Pilih…'}</span>
      <ChevronDown size={12} />
    </button>
    {open && <div className="app-select-menu" role="listbox" aria-label={ariaLabel}>
      {searchable && <label className="app-select-search"><Search size={13} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={searchPlaceholder} aria-label={`Cari ${ariaLabel.toLowerCase()}`} /></label>}
      <div className="app-select-options">
        {filtered.map((option) => <button key={option.value} type="button" role="option" aria-selected={option.value === value} className="app-select-option" disabled={option.disabled} onClick={() => choose(option.value)}>
          <span><b>{option.label}</b>{option.description && <small>{option.description}</small>}</span>
          {option.value === value && <Check size={14} />}
        </button>)}
        {validCustom && <button type="button" role="option" aria-selected={false} className="app-select-option custom-option" onClick={() => choose(customQuery)}><span><b>Gunakan model “{customQuery}”</b><small>ID model harus didukung provider yang dipilih.</small></span><ArrowRight size={14} /></button>}
        {!filtered.length && !validCustom && <div className="app-select-empty">Tidak ada pilihan yang cocok.</div>}
      </div>
    </div>}
  </div>
}

function toSpeechText(value: string) {
  return value
    .replace(/```[\s\S]*?```/g, ' blok kode ')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[`*_#>~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function formatProviderError(message: string) {
  if (/resolved without credentials|no endpoint or API key|no provider configured/i.test(message)) return 'Koneksi model belum dikonfigurasi. Pilih model yang sudah terhubung atau buka Pengaturan.'
  if (/rate.limit|quota.exceeded|usage.limit|out of (?:codex|credits)|insufficient.quota|too many requests|HTTP\s*429|batas penggunaan/i.test(message)) return 'Batas pemakaian model tercapai. Pilih model lain di bawah kotak chat atau tunggu kuota pulih. Riset cepat, pintasan lokal, dan Browser kerja tetap tersedia.'
  const match = /^(codex|claude|gemini|hermes) berhenti dengan kode (\d+)\.$/i.exec(message.trim())
  if (!match) return message
  const provider = match[1].toLowerCase() === 'codex' ? 'Codex CLI' : match[1].toLowerCase() === 'hermes' ? 'Hermes Agent' : match[1].toLowerCase() === 'claude' ? 'Claude Code' : 'Gemini CLI'
  return `${provider} berhenti dengan kode ${match[2]}. Jalankan CLI provider untuk melihat pesan error lengkap.`
}

function ChatDigest({ messages }: {messages: Message[]}) {
  const turns: {id:string; goal:string; result:string}[] = []
  for (const message of messages) {
    if (message.role === 'user') turns.push({id:message.id,goal:message.text,result:''})
    else {
      const result = toSpeechText(message.text || message.status || '')
      if (!turns.length) turns.push({id:message.id,goal:'Sesi lokal',result})
      else if (result) {
        const turn = turns[turns.length - 1]
        turn.result = turn.result ? turn.result + ' · ' + result : result
      }
    }
  }
  return <details className="chat-digest"><summary><BookOpen size={14}/> Ringkasan chat <ChevronDown size={13}/></summary>
    <div>{turns.length > 3 && <small>{turns.length} permintaan · tiga hasil terakhir</small>}
      {turns.slice(-3).map(turn => <section key={turn.id}><b>{turn.goal.slice(0,160)}</b><p>{turn.result.slice(0,360) || 'Belum ada hasil.'}</p></section>)}</div>
  </details>
}

function ProgressPanel({messages,active,onClose}:{messages:Message[];active:string|null;onClose:()=>void}) {
  const taskIndex = messages.findLastIndex(message=>message.role==='user')
  const last = messages.slice(taskIndex<0 ? 0 : taskIndex+1).findLast(message=>message.role==='assistant')
  const task = messages[taskIndex]
  const steps = last?.steps || []
  const completedSteps = last?.plan?.filter(s=>s.state==='done').length??steps.length
  const stateLabel = active ? last?.paused?'Jeda diminta':'Sedang berjalan' : last?.error ? 'Perlu ditinjau' : last?.plan?.some(s=>s.state==='stopped')?'Dihentikan':last?.plan?.every(s=>s.state==='pending')?'Rencana siap':last?.text ? 'Selesai' : 'Menunggu jawaban'
  return <aside className="progress-panel" aria-label="Progres tugas">
    <header><div className="progress-heading-icon"><Activity size={15}/></div><div><strong>Progres</strong><small>Ringkasan tugas</small></div><IconButton label="Tutup progres" onClick={onClose}><X size={15}/></IconButton></header>
    {task ? <>
      <section className="progress-summary-card"><div className={`progress-orb ${active ? 'running' : last?.error ? 'review' : last?.text ? 'done' : ''}`}><span>{active ? '...' : last?.error ? '!' : last?.text ? '✓' : '—'}</span></div><div><p className="progress-state">{stateLabel}</p><h3>{task.text.slice(0,140)}</h3></div></section>
      <section className="progress-metrics"><div><b>{completedSteps}</b><span>Langkah tercatat</span></div><div><b>{last?.outputs?.length || 0}</b><span>File terubah</span></div></section>
      {last?.plan?.length?<PlanView rows={last.plan} running={!!active} paused={last.paused}/>:steps.length > 0 && <section className="progress-timeline"><b>Aktivitas terakhir</b><ol>{steps.slice(-6).map((step,i)=><li key={i}><span>{i+1}</span><p>{step}</p></li>)}</ol></section>}
      {last?.status && <section className="progress-current"><b>Sedang dikerjakan</b><p role="status">{last.status}</p></section>}
      {(last?.error||last?.plan?.some(step=>step.state==='stopped'))&&<section className="progress-checkpoint"><b>Checkpoint aman</b><p>Periksa hasil di aplikasi tujuan sebelum mengulang. Langkah yang terputus tidak dijalankan ulang saat chat dibuka.</p></section>}
      {last?.text && <section className="progress-result"><b>Hasil terakhir</b><p>{toSpeechText(last.text).slice(0,380)}</p></section>}
      {Boolean(last?.outputs?.length) && <section className="progress-files"><b>File yang diubah</b>{last?.outputs?.map(file=><p key={file}><code>{file}</code></p>)}</section>}
      {last?.provider && <section className="progress-provider"><b>Ditangani oleh</b><p>{last.provider}</p></section>}
    </> : <div className="progress-empty"><div>◌</div><b>Belum ada tugas aktif</b><p>Ringkasan langkah, file, dan hasil akan muncul saat Anda mengirim prompt.</p></div>}
  </aside>
}

function providerStatusText(provider: HermesBootstrap['providers'][ProviderKey]) {
  if (!provider.available) return 'Belum terpasang'
  if (provider.command === 'hermes') return 'Runtime tersedia'
  if (provider.authenticated === true) return 'Login aktif'
  if (provider.authenticated === false) return 'Perlu login'
  return 'Login belum dicek'
}

function App() {
  const [page, setPage] = useState<Page>('chat')
  const [trainingShortcut,showTraining] = useState(false)
  useEffect(()=>{if(page!=='settings')showTraining(false)},[page])
  const [revealPage,revealPanel]=useState<PanelRequest>({view:'web'})
  const [panelOpen,setPanelOpen] = useState(false)
  const [progressOpen, setProgressOpen] = useState(false)
  const [boot, setBoot] = useState<HermesBootstrap | null>(null)
  const [loading, setLoading] = useState(true)
  const [messages, setMessages] = useState<Message[]>([])
  const [conversations, setConversations] = useState<HermesConversation[]>([])
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const chatDrafts=useRef(new Map<string,string>())
  const [retryFile,keepFile]=useState<{id:string;file:StudioAttachment}>()
  const swapDraft=(target?:string)=>{
    if(currentSessionId&&messages.length){
      if(draft.trim())chatDrafts.current.set(currentSessionId,draft)
      else chatDrafts.current.delete(currentSessionId)
    }
    setDraft(target?chatDrafts.current.get(target)||'':'')
    keepFile(undefined)
  }
  const [activeChat, setActiveChat] = useState<string | null>(null)
  const [operation,setOperation]=useState<LocalOperation>()
  useTrainingSync(boot?.settings.workspacePath,activeChat)
  const [privateDraft, setPrivateDraft] = useState<SessionDraft | null>(null)
  const dispatching = useRef(false)
  const [testingServer, setTestingServer] = useState<string | null>(null)
  const [serverTools, setServerTools] = useState<Record<string, { name: string; description?: string }[]>>({})
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [mcpImportNotice, setMcpImportNotice] = useState('')
  const [showAddServer, setShowAddServer] = useState(false)
  const [refreshingProviders, setRefreshingProviders] = useState(false)
  const [providerRefreshError, setProviderRefreshError] = useState('')
  const [appError, setAppError] = useState('')
  const [workspaceMemory, setWorkspaceMemory] = useState('')
  const [memorySaving, setMemorySaving] = useState(false)
  const [memoryNotice, setMemoryNotice] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const activeChatRef = useRef<string | null>(null)

  const settings = boot?.settings as HermesSettings
  const skills = boot?.skills ?? []
  const enabledServers = settings?.mcpServers.filter((server) => server.enabled) ?? []
  const autoProviderKey = boot
    ? providerOrder.find((key) => boot.providers[key].available && boot.providers[key].authenticated === true)
      || providerOrder.find((key) => boot.providers[key].available && boot.providers[key].authenticated === null)
    : undefined
  const effectiveProviderKey: ProviderKey | undefined = settings?.provider === 'auto' ? autoProviderKey : settings?.provider
  const effectiveProviderStatus = effectiveProviderKey && boot ? boot.providers[effectiveProviderKey] : undefined
  const providerName = effectiveProviderKey ? providerLabels[effectiveProviderKey] : 'Belum terhubung'

  useEffect(() => {
    let cancelled = false
    const openWorkspace = async () => {
      try {
        const initialBoot = await window.hermes.bootstrap()
        let recent: HermesConversation[] = []
        let active: HermesConversationData | null = null
        try {
          recent = await window.hermes.listConversations()
          const latest = recent.find(row => sameFolder(row.workspacePath, initialBoot.settings.workspacePath))
          active = latest ? await window.hermes.loadConversation(latest.id) : null
        } catch (error) {
          if (!cancelled) setAppError(error instanceof Error ? error.message : 'Riwayat chat lokal tidak dapat dibaca.')
        }
        if (cancelled) return
        setBoot(initialBoot)
        try {
          await window.hermes.listAgentTools()
        } catch {}
        setConversations(recent)
        setCurrentSessionId(active?.id || crypto.randomUUID())
        setMessages(active?.messages || [])
        if (active?.workspacePath && active.workspacePath !== initialBoot.settings.workspacePath) {
          const resumed = await window.hermes.saveSettings({ ...initialBoot.settings, workspacePath: active.workspacePath })
          if (!cancelled) setBoot(resumed)
        }
      } catch (error) {
        if (!cancelled) setAppError(error instanceof Error ? error.message : 'Ruang kerja tidak dapat dibuka.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void openWorkspace()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    const workspacePath = boot?.settings.workspacePath
    if (!workspacePath) return
    let cancelled = false
    void window.hermes.loadWorkspaceMemory(workspacePath).then((memory) => {
      if (!cancelled) setWorkspaceMemory(memory)
    }).catch((error) => {
      if (!cancelled) setAppError(error instanceof Error ? error.message : 'Memori workspace tidak dapat dibaca.')
    })
    return () => { cancelled = true }
  }, [boot?.settings.workspacePath])

  const conversationWorkspace = boot?.settings.workspacePath
  const chatToSave = useRef<{id:string;workspacePath:string;messages:Message[]} | null>(null)
  useLayoutEffect(() => {
    chatToSave.current = conversationWorkspace && currentSessionId && messages.length ? {id:currentSessionId,workspacePath:conversationWorkspace,messages} : null
  }, [conversationWorkspace,currentSessionId,messages])
  useEffect(() => {
    window.flushChatOnClose = async () => {
      if (!chatToSave.current) return
      const running = Boolean(activeChatRef.current)
      const snapshot = running
        ? {
            ...chatToSave.current,
            messages: chatToSave.current.messages.map((message, index, all) =>
              message.role === 'assistant' && index === all.length - 1
                ? {
                    ...interrupted(message,'Tugas terputus sebelum jawaban selesai karena aplikasi ditutup. Periksa hasil sebelum melanjutkan.'),
                    steps: [...(message.steps || []), 'Aplikasi ditutup sebelum tugas selesai'].slice(-10),
                  }
                : message,
            ),
          }
        : chatToSave.current
      await window.hermes.saveConversation(snapshot)
    }
    return () => { delete window.flushChatOnClose }
  }, [])
  useEffect(() => {
    if (!conversationWorkspace || !currentSessionId || !messages.length) return
    const save = () => {
      void window.hermes.saveConversation({ id: currentSessionId, workspacePath: conversationWorkspace, messages })
        .then((summary) => setConversations((current) => [summary, ...current.filter((item) => item.id !== summary.id)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100)))
        .catch((error) => setAppError(error instanceof Error ? error.message : 'Percakapan belum tersimpan.'))
    }
    if (!activeChatRef.current) { save(); return }
    const timer = window.setTimeout(save, 350)
    return () => window.clearTimeout(timer)
  }, [conversationWorkspace, currentSessionId, messages])

  useEffect(() => window.hermes.onChatEvent((event: HermesChatEvent) => {
    if (event.id !== activeChatRef.current) return
    if(event.type==='trace'){
      setMessages(current=>current.map(message=>{
        if(message.id!==event.id)return message
        const rows=message.trace||[]
        const found=rows.some(r=>r.id===event.data.id)
        return {...message,trace:found?rows.map(r=>r.id===event.data.id?event.data:r):[...rows,event.data].slice(-40)}
      }))
      return
    }
    if(event.type==='plan'){
      setMessages(current=>current.map(message=>message.id===event.id?{...message,plan:event.data.rows,paused:event.data.paused,hint:event.data.hint,partial:event.data.partial}:message))
      return
    }
    if(event.type==='operation'){
      const {clear,append,...data}=event.data
      setOperation(previous=>{
        if(clear)return undefined
        if(data.kind&&data.title)return {id:event.id,kind:data.kind,title:data.title,info:data.info||'',...data}
        if(!previous||previous.id!==event.id)return previous
        return {...previous,...data,...(append?{log:((previous.log||'')+append).slice(-24000)}:{})}
      })
      return
    }
    if(event.type==='panel'){
      setProgressOpen(false);setPanelOpen(true)
      revealPanel({view:event.text==='cmd'||event.text==='powershell'?event.text:'web'})
    } else if (event.type === 'provider') {
      setMessages(current => current.map(message => message.id === event.id ? {...message, provider:event.text} : message))
    } else if (event.type === 'output') {
      setMessages(current=>current.map(message=>message.id===event.id ? {...message,outputs:[...new Set([...(message.outputs || []),event.text])].slice(0,24)} : message))
    } else if (event.type === 'status') {
      setMessages((current) => current.map((message) => message.id === event.id ? { ...message, status: event.text, activityKind: undefined } : message))
    } else if (event.type === 'activity') {
      setMessages((current) => current.map(message => {
        if (message.id !== event.id) return message
        const steps = message.steps || []
        return { ...message, status: event.text, activityKind: event.activityKind, steps: steps.at(-1) === event.text ? steps : [...steps, event.text].slice(-10) }
      }))
    } else if (event.type === 'chunk') {
      if(event.text)keepFile(undefined)
      setMessages((current) => current.map((message) => message.id === event.id ? { ...message, status: '', activityKind: undefined, partial:undefined, text: message.text + event.text } : message))
    } else if (event.type === 'done') {
      activeChatRef.current = null
      setActiveChat(null)
      setMessages((current) => current.map((message) => message.id === event.id ? { ...message, trace:settleTrace(message.trace),status: '', activityKind: undefined } : message))
    } else if (event.type === 'error') {
      setOperation(old=>old?.token?undefined:old?.kind==='terminal'&&old.info.startsWith('Menjalankan')?{...old,info:'Terputus'}:old)
      activeChatRef.current = null
      setActiveChat(null)
      setMessages((current) => current.map((message) => message.id === event.id ? interrupted({...message,text:''},formatProviderError(event.text)) : message))
    }
  }), [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages,operation?.token,operation?.image])

  const persist = async (patch: Partial<HermesSettings>) => {
    if (!boot) return false
    try {
      if (patch.modelProvider && !patch.provider) {
        const id = patch.modelProvider
        patch={provider:id==="default"?"auto":id==="codex"?"codex":"hermes",codexModel:"",hermesProvider:"default",modelId:"",localModel:"",hermesModel:"",thinking:"",...patch}
      }
      const switched = patch.workspacePath && !sameFolder(boot.settings.workspacePath, patch.workspacePath)
      if (switched && (activeChatRef.current || privateDraft)) throw new Error('Selesaikan tugas aktif sebelum berpindah proyek.')
      if (switched && currentSessionId && messages.length) {
        const summary = await window.hermes.saveConversation({id:currentSessionId, workspacePath:boot.settings.workspacePath, messages})
        setConversations(rows => [summary, ...rows.filter(row => row.id !== summary.id)])
      }
      const next = await window.hermes.saveSettings({ ...boot.settings, ...patch })
      if (switched) {
        setOperation(undefined)
        const latest = conversations.find(row => sameFolder(row.workspacePath, next.settings.workspacePath))
        const chat = latest ? await window.hermes.loadConversation(latest.id) : null
        setCurrentSessionId(chat?.id || crypto.randomUUID())
        setMessages(chat?.messages || [])
        setDraft('')
        chatDrafts.current.clear();keepFile(undefined)
        setWorkspaceMemory('')
      }
      setBoot(next)
      setAppError('')
      return true
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Pengaturan tidak dapat disimpan.')
      return false
    }
  }

  const refreshProviders = async () => {
    setRefreshingProviders(true)
    setProviderRefreshError('')
    try { setBoot(await window.hermes.refreshProviders()) } catch (error) {
      setProviderRefreshError(error instanceof Error ? error.message : 'Status provider tidak dapat diperbarui.')
    } finally {
      setRefreshingProviders(false)
    }
  }

  const beginPrivate = async (action: PrivateAction = 'check', site = '', kind: 'web' | 'app' = 'web') => {
    try {
      const id = await window.hermes.beginPrivate()
      setPrivateDraft({ id, action, site, kind })
      return true
    } catch (e) { setAppError(e instanceof Error ? e.message : 'Sesi privat belum tersedia.'); return false }
  }

  const send = async (retry=false,attachment?:StudioAttachment) => {
    const previous=messages.at(-2)
    if(retry&&(!messages.at(-1)?.error||previous?.role!=='user'||messages.at(-1)?.outputs?.length||(!previous.hasAttachment&&messages.at(-1)?.steps?.length)||messages.at(-1)?.plan?.length))return
    if(retry&&previous?.hasAttachment){
      attachment=retryFile?.id===previous.id?retryFile.file:undefined
      if(!attachment){setAppError('Lampirkan kembali file untuk mencoba ulang.');return}
    }
    const prompt = retry?previous?.text.trim():draft.trim()
    const context=retry?messages.slice(0,-2):messages
    if (!prompt || !boot || activeChat || !currentSessionId || privateDraft || dispatching.current) return
    const splitChat=!retry&&needsContinuation(messages)
    let displayPrompt=redactCredentialText(prompt)
    dispatching.current = true
    try {
      if(splitChat&&chatToSave.current){
        try { await window.hermes.saveConversation(chatToSave.current) }
        catch { setAppError('Bagian chat sebelumnya belum tersimpan. Draf tetap tersedia.');return }
      }
      const intent = await window.hermes.privateIntent(prompt, context.slice(-12).map(({role,text}) => ({role,text})))
      if(intent.nativeTyping)displayPrompt='Kontrol Windows · isi disamarkan'
      if (intent.action) {
        const kind = !intent.site && /\b(?:app|aplikasi|desktop)\b/i.test(prompt) ? 'app' : 'web'
        if (await beginPrivate(intent.action, intent.site || '', kind) && !retry) setDraft('')
        return
      }
    } catch { setAppError('Pemeriksaan sesi privat gagal. Coba kirim kembali.'); return }
    finally { dispatching.current = false }
    const id = crypto.randomUUID()
    const providerAtSend = boot.settings.provider === 'auto'
      ? 'Otomatis'
      : effectiveProviderKey === 'hermes'
        ? hermesModelLabels[boot.settings.hermesProvider]
        : effectiveProviderKey ? providerLabels[effectiveProviderKey] : 'Auto provider'
    const conversationHistory = context
      .filter((message,index) => !message.error && message.text.trim()&&message.provider!=='Catatan lokal'&&!(message.role==='user'&&context[index+1]?.provider==='Catatan lokal')&&!message.hasAttachment&&!(message.role==='assistant'&&context[index-1]?.hasAttachment))
      .slice(-96)
      .map(({ role, text, provider },i,turns) => role==='assistant' && /^(Web lokal|Tool proyek|Evaluasi lokal|Antrean|Catatan lokal)$/.test(provider||'')
        ? {role,provider,text:provider==='Web lokal'?'Halaman diperiksa secara lokal.':'Pemeriksaan lokal selesai.'}
        : { role, text: role==='assistant' && i<turns.length-2 && /^(?:Tool lokal|Tool tersimpan|Kontrol lokal)$/.test(provider||'') ? text.split('\n').filter(line=>line.startsWith('**')).join(' ').slice(0,240)||'Tugas lokal selesai.' : text })
    if(!retry)setDraft('')
    const reply:Message={id,role:'assistant',text:'',status:'Menyiapkan agent…',provider:providerAtSend}
    const question:Message={id:crypto.randomUUID(),role:'user',text:displayPrompt,...(attachment?{hasAttachment:true}:{}),...(splitChat?{previousChat:currentSessionId}:{})}
    if(!retry)keepFile(attachment?{id:question.id,file:attachment}:undefined)
    if(splitChat)setCurrentSessionId(crypto.randomUUID())
    setMessages(current=>retry?[...current.slice(0,-1),reply]:splitChat?[question,reply]:[...current,question,reply])
    activeChatRef.current = id
    setOperation(undefined)
    setActiveChat(id)
    try {
      await window.hermes.startChat({
        id,
        prompt,
        attachment,
        conversationHistory,
        provider: boot.settings.provider,
        mode: boot.settings.mode,
        skillId: boot.settings.selectedSkill,
        workspacePath: boot.settings.workspacePath,
        mcpServerIds: boot.settings.mcpServers.filter((server) => server.enabled).map((server) => server.id),
        sandbox: boot.settings.sandbox,
      })
    } catch (error) {
      activeChatRef.current = null
      setActiveChat(null)
      const message = error instanceof Error ? error.message : 'Gagal memulai agent.'
      setMessages((current) => current.map((entry) => entry.id === id ? { ...entry, status: '', text: formatProviderError(message), error: true } : entry))
    }
    return true
  }

  const cancel = async () => {
    setOperation(undefined)
    const id=activeChatRef.current
    if (!id || !await window.hermes.cancelChat(id) || activeChatRef.current!==id) return
    activeChatRef.current = null
    flushSync(()=>{
      setMessages(current=>current.map(message=>message.id===id?interrupted(message,'Proses dihentikan.'):message))
      setActiveChat(null)
    })
  }

  const leaveChat = async () => {
    if(dispatching.current)return false
    try {
      await cancel()
      if(activeChatRef.current)return false
      if(chatToSave.current){
        const summary = await window.hermes.saveConversation(chatToSave.current)
        setConversations((current) => [summary, ...current.filter((item) => item.id !== summary.id)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 100))
      }
      return !activeChatRef.current
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Percakapan belum tersimpan.')
      return false
    }
  }

  const newChat = async () => {
    if(!await leaveChat())return
    setPage('chat')
    swapDraft()
    setCurrentSessionId(crypto.randomUUID())
    setMessages([])
  }

  const openConversation = async (id: string) => {
    if(id===currentSessionId){setPage('chat');return}
    if(!await leaveChat())return
    try {
      const conversation = await window.hermes.loadConversation(id)
      if (!conversation) throw new Error('Percakapan tidak ditemukan.')
      swapDraft(conversation.id)
      setCurrentSessionId(conversation.id)
      setMessages(conversation.messages)
      setPage('chat')
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Percakapan tidak dapat dibuka.')
    }
  }

  const removeConversation = async (id: string) => {
    if (!window.confirm('Hapus percakapan ini dari perangkat?')) return
    try {
      await window.hermes.deleteConversation(id)
      chatDrafts.current.delete(id)
      const remaining = conversations.filter((item) => item.id !== id)
      setConversations(remaining)
      if (currentSessionId === id) {
        setCurrentSessionId(crypto.randomUUID())
        setDraft('')
        keepFile(undefined)
        setMessages([])
      }
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Percakapan tidak dapat dihapus.')
    }
  }

  const saveWorkspaceMemory = async () => {
    if (!boot) return
    setMemorySaving(true)
    setMemoryNotice('')
    try {
      const saved = await window.hermes.saveWorkspaceMemory(boot.settings.workspacePath, workspaceMemory)
      setWorkspaceMemory(saved)
      setMemoryNotice('Memori workspace tersimpan di perangkat ini.')
    } catch (error) {
      setMemoryNotice(error instanceof Error ? error.message : 'Memori tidak dapat disimpan.')
    } finally {
      setMemorySaving(false)
    }
  }

  const importMcp = async () => {
    try {
      const result = await window.hermes.importMcp()
      setBoot((current) => current ? { ...current, settings: result.settings } : current)
      setMcpImportNotice(result.added.length ? `${result.added.length} server berhasil diimpor dalam keadaan nonaktif.` : 'Tidak ada server baru yang diimpor.')
    } catch (error) {
      setMcpImportNotice(error instanceof Error ? error.message : 'File MCP tidak dapat diimpor.')
    }
  }

  const importExistingMcp = async () => {
    try {
      const result = await window.hermes.importExistingMcp()
      setBoot((current) => current ? { ...current, settings: result.settings } : current)
      setMcpImportNotice(result.added.length ? `${result.added.length} server ditemukan. Server baru ditambahkan dalam keadaan nonaktif.` : 'Tidak ada konfigurasi MCP baru yang ditemukan.')
    } catch (error) {
      setMcpImportNotice(error instanceof Error ? error.message : 'Konfigurasi MCP tidak dapat diimpor.')
    }
  }

  const testMcp = async (server: HermesMcpServer) => {
    setTestingServer(server.id)
    setServerErrors((current) => ({ ...current, [server.id]: '' }))
    try {
      const tools = await window.hermes.testMcp(server.id)
      setServerTools((current) => ({ ...current, [server.id]: tools }))
    } catch (error) {
      setServerErrors((current) => ({ ...current, [server.id]: error instanceof Error ? error.message : 'Koneksi gagal.' }))
    } finally {
      setTestingServer(null)
    }
  }

  const title = useMemo(() => ({
    chat: ['Ruang kerja', 'Percakapan dengan konteks skill dan MCP pilihan Anda'],
    skills: ['Pustaka skill', `${skills.length} skill terdeteksi dari folder plugin`],
    mcp: ['Koneksi MCP', 'Kelola tools dan sumber data yang boleh dipakai agent'],
    settings: ['Pengaturan', 'Akun, model, folder proyek, dan izin komputer'],
  } satisfies Record<Page, [string, string]>)[page], [page, skills.length])

  const openTerminal=()=>{setPage('chat');setProgressOpen(false);setPanelOpen(true);revealPanel({view:'terminal'})}
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(!e.ctrlKey||e.altKey||e.metaKey||e.code!=='Backquote'||privateDraft||e.repeat)return
      e.preventDefault()
      if(document.querySelector('.shell-pane'))setPanelOpen(false)
      else openTerminal()
    }
    window.addEventListener('keydown',shortcut,true)
    return ()=>window.removeEventListener('keydown',shortcut,true)
  },[privateDraft])
  const ui=useStudio(!!(operation||privateDraft||showAddServer))
  const [notice,notifyQueue]=useState('')
  useEffect(()=>{
    let timer:number|undefined
    const stop=window.hermes.onStudioNotice(text=>{
      window.clearTimeout(timer)
      notifyQueue(text)
      timer=window.setTimeout(()=>notifyQueue(''),5500)
    })
    return ()=>{window.clearTimeout(timer);stop()}
  },[])
  if (loading || !boot) return <div className="boot-screen"><div className="brand-mark large"><Sparkles size={23} /></div><span>Membuka ruang kerja…</span></div>
  const projectChats = conversations.filter(row => sameFolder(row.workspacePath, settings.workspacePath))
  const previousChat=projectChats.find(row=>row.id===messages[0]?.previousChat)
  const projects = Array.from(new Set([settings.workspacePath, ...(settings.projectFolders || []), ...conversations.map(row => row.workspacePath)].filter(Boolean)))
  const addProject = async () => {
    try { const folder = await window.hermes.chooseFolder(); if (folder && await persist({workspacePath:folder})) setPage('chat') }
    catch { setAppError('Folder proyek belum dapat dibuka.') }
  }
  const openBrowser = () => {setPage('chat');setProgressOpen(false);setPanelOpen(true);revealPanel({view:'web'})}

  return (
    <div className={'app-shell'+(ui.compact?' folded':'')}>
      {ui.tab&&!privateDraft&&!operation&&<Studio key={settings.workspacePath} ui={ui} folder={folderLabel(settings.workspacePath)} chats={projectChats} onSelect={id=>void openConversation(id)} actions={[()=>void newChat(),openTerminal,openBrowser,()=>{showTraining(true);setPage('settings')},()=>{if(!activeChat)void addProject()}]}/>} 
      {notice&&!ui.tab&&!privateDraft&&!operation&&<button type="button" className="queue-notice" onClick={()=>{notifyQueue('');ui.open('Antrean')}}><span role="status">{notice}</span> · Lihat antrean</button>}
      <aside className="sidebar">
        <div className="brand-row">
          <AppMark/>
          <div className="brand-name">CikHarmes</div>
          <IconButton label="Menu lainnya" onClick={() => setPage('settings')} className="brand-more"><MoreHorizontal size={18} /></IconButton>
        </div>

        <button className="new-chat" onClick={() => void newChat()}><Plus size={17} /> Chat baru</button>
        <button className="command-button" disabled={!!privateDraft||!!operation} onClick={()=>ui.open('Perintah')} title="Cari perintah dan chat (Ctrl+K)"><Search size={16}/><span>Cari</span><kbd>Ctrl K</kbd></button>
        <div className="project-block">
          <div className="project-caption">Proyek<button disabled={Boolean(activeChat || privateDraft)} onClick={() => void addProject()} title="Tambah folder proyek" aria-label="Tambah folder proyek"><Plus size={15}/></button></div>
          <AppSelect value={settings.workspacePath} options={projects.map(folder => ({value:folder,label:folderLabel(folder),description:folder}))} onChange={folder => void persist({workspacePath:folder})} ariaLabel="Pilih proyek" icon={FolderOpen} searchable/>
        </div>

        <div className="side-label">Ruang kerja</div>
        <nav className="side-nav">
          <button className={page === 'chat' ? 'active' : ''} onClick={() => setPage('chat')}><MessageSquare size={17} /><span>Chat</span></button>
          <button onClick={openBrowser}><Globe2 size={17}/><span>Browser kerja</span></button>
          <button onClick={openTerminal} disabled={!!privateDraft} title="Terminal (Ctrl+`)"><Terminal size={17}/><span>Terminal</span><kbd>Ctrl `</kbd></button>
          {ui.advanced&&<><button className={page === 'skills' ? 'active' : ''} onClick={() => setPage('skills')}><BookOpen size={17} /><span>Skills</span><span className="nav-count">{skills.length}</span></button>
          <button className={page === 'mcp' ? 'active' : ''} onClick={() => setPage('mcp')}><Network size={17} /><span>Server MCP</span><span className="nav-count">{enabledServers.length}</span></button></>}
          <button className={page === 'settings' ? 'active' : ''} onClick={() => setPage('settings')}><Settings2 size={17} /><span>Pengaturan</span></button>
        </nav>

        {projectChats.length > 0 && <>
          <div className="side-label recent-label">Chat proyek</div>
          <div className="conversation-history">{projectChats.map((conversation) => <div className={`conversation-row ${currentSessionId === conversation.id ? 'selected' : ''}`} key={conversation.id}>
            <button className="recent-chat" onClick={() => void openConversation(conversation.id)}><span className="recent-dot" /><span><b>{conversation.title}</b><small>{new Date(conversation.updatedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span></button>
            <IconButton label={`Hapus ${conversation.title}`} onClick={() => void removeConversation(conversation.id)} className="delete-conversation"><Trash2 size={13} /></IconButton>
          </div>)}</div>
        </>}

        <div className="sidebar-spacer" />
        <div className="sidebar-provider">
          <div className="provider-mini-icon"><Terminal size={15} /></div>
          <div className="provider-mini-copy"><b>{providerName}</b><span>{effectiveProviderStatus ? providerStatusText(effectiveProviderStatus) : 'Pasang CLI provider dulu'}</span></div>
          <span className={effectiveProviderStatus?.authenticated === true ? 'presence-dot online' : 'presence-dot'} />
        </div>
        <div className="sidebar-foot"><ShieldCheck size={13} /> Sesi privat di perangkat</div>
      </aside>

      <main className={`main-area ${page === 'chat' ? 'chat-main' : ''}`}>
        <header className="topbar">
          <div className="breadcrumbs"><IconButton label={ui.compact?'Tampilkan sidebar':'Sembunyikan sidebar'} onClick={ui.toggle}><PanelLeft size={17}/></IconButton><FolderOpen size={15}/><b>{folderLabel(settings.workspacePath)}</b><span className="crumb-sep">/</span><span>{page === 'chat' ? 'Chat' : title[0]}</span></div>
          <div className="topbar-actions">
            <IconButton label="Antrean" onClick={()=>ui.open('Antrean')}><ListChecks size={18}/></IconButton>
            {page === 'chat' && <button className="secondary-button" aria-expanded={progressOpen} onClick={()=>{setPanelOpen(false);setProgressOpen(!progressOpen)}}><Activity size={14}/> Progres</button>}
            <button className="secondary-button" disabled={Boolean(activeChat || privateDraft)} onClick={() => void beginPrivate()}><ShieldCheck size={14}/> Sesi privat</button>
            {page === 'chat' && <button className="dock-toggle" aria-label="Panel kerja" title="Panel kerja" aria-expanded={panelOpen} onClick={()=>panelOpen?setPanelOpen(false):openBrowser()}><PanelRight size={17}/></button>}
            <IconButton label="Buka pengaturan" onClick={() => setPage('settings')}><Settings2 size={17} /></IconButton>
          </div>
        </header>

        {page !== 'chat' && <div className="page-heading">
          <div><div className="eyebrow">KONFIGURASI RUANG KERJA</div><h1>{title[0]}</h1><p>{title[1]}</p></div>
        </div>}

        {page === 'chat' && <div className="task-stage"><ChatPage
          settings={settings}
          onPreviousChat={previousChat?()=>void openConversation(previousChat.id):undefined}
          skills={skills}
          providers={boot.providers}
          codexModels={boot.codexModels}
          modelCatalog={boot.modelCatalog}
          localModels={boot.localModels}
          selectedRuntime={effectiveProviderKey}
          messages={messages}
          hasWorkspaceMemory={Boolean(workspaceMemory.trim())}
          draft={draft}
          activeChat={activeChat}
          operation={operation}
          closeOperation={()=>setOperation(undefined)}
          onTraining={()=>{showTraining(true);setPage('settings')}}
          scrollRef={scrollRef}
          servers={settings.mcpServers}
          onDraft={setDraft}
          sessionId={currentSessionId}
          retryFileId={retryFile?.id}
          onSend={send}
          onCancel={cancel}
          onPage={setPage}
          onPersist={persist}
        />{panelOpen && !privateDraft && <WorkspacePanel covered={!!ui.tab&&!operation} reveal={revealPage} path={settings.workspacePath} key={settings.workspacePath} folder={folderLabel(settings.workspacePath)} onClose={()=>setPanelOpen(false)} onTraining={()=>{showTraining(true);setPage('settings')}}/>}{progressOpen && <ProgressPanel messages={messages} active={activeChat} onClose={()=>setProgressOpen(false)}/>}</div>}
        {page === 'skills' && <SkillsPage skills={skills} selected={settings.selectedSkill} onSelect={(selectedSkill) => persist({ selectedSkill })} onSettings={() => setPage('settings')} onRefresh={refreshProviders} />}
        {page === 'mcp' && <McpPage
          servers={settings.mcpServers}
          testing={testingServer}
          tools={serverTools}
          errors={serverErrors}
          onToggle={(server) => persist({ mcpServers: settings.mcpServers.map((entry) => entry.id === server.id ? { ...entry, enabled: !entry.enabled } : entry) })}
          onTest={testMcp}
          onImport={importMcp}
          importNotice={mcpImportNotice}
          onImportExisting={importExistingMcp}
          onAdd={() => setShowAddServer(true)}
          onRemove={(server) => persist({ mcpServers: settings.mcpServers.filter((entry) => entry.id !== server.id) })}
        />}
        {page === 'settings' && <SettingsPage advanced={ui.advanced} changeMode={ui.changeMode} initialTraining={trainingShortcut} settings={settings} providers={boot.providers} docker={boot.docker} usage={boot.usage} modelCatalog={boot.modelCatalog} localModels={boot.localModels} onPersist={persist} onChooseFolder={window.hermes.chooseFolder} onRefreshProviders={refreshProviders} refreshingProviders={refreshingProviders} providerRefreshError={providerRefreshError} onConnectCodex={window.hermes.connectCodex} onConnectHermes={window.hermes.connectHermes} onConnectHermesCodex={window.hermes.connectHermesCodex} onConnectPortal={window.hermes.connectPortal} onOpenDocker={window.hermes.openDockerDesktop} onInstallComputerUse={window.hermes.installComputerUse} onInstallBrowser={window.hermes.installBrowser} onOpenClaude={window.hermes.openClaudeWeb} onOpenGoogleInfo={window.hermes.openGoogleInfo} workspaceMemory={workspaceMemory} onMemoryChange={setWorkspaceMemory} onSaveMemory={saveWorkspaceMemory} memorySaving={memorySaving} memoryNotice={memoryNotice} />}
      </main>

      {privateDraft && <PrivateSession draft={privateDraft}
        onClose={async () => { await window.hermes.closePrivate(privateDraft.id); setPrivateDraft(null) }}
        onResult={result => {
          setPrivateDraft(null)
          setPage('chat')
          const status = result.signedIn ? 'sudah masuk' : 'sudah keluar'
          const text = `Sesi ${result.target} ${status}. ${result.verified ? 'Terverifikasi dari tampilan aplikasi.' : 'Dikonfirmasi oleh pengguna.'}`
          const resultMessage:Message={id:crypto.randomUUID(),role:'assistant',provider:'Sesi lokal',text}
          if(currentSessionId&&needsContinuation(messages)){
            setCurrentSessionId(crypto.randomUUID())
            setMessages([{...resultMessage,previousChat:currentSessionId}])
          }else setMessages(list=>[...list,resultMessage])
        }}/>}
      {appError && <div className="app-toast" role="alert"><CircleAlert size={15} /><span>{appError}</span><IconButton label="Tutup pesan" onClick={() => setAppError('')}><X size={14} /></IconButton></div>}
      {showAddServer && <AddMcpModal existingNames={settings.mcpServers.map((server) => server.name)} onClose={() => setShowAddServer(false)} onAdd={async (server) => { if (await persist({ mcpServers: [...settings.mcpServers, server] })) setShowAddServer(false); else throw new Error('Server tidak tersimpan. Periksa pesan di atas.') }} />}
    </div>
  )
}

function ChatPage(props: {
  onPreviousChat?:()=>void
  settings: HermesSettings
  skills: HermesSkill[]
  providers: HermesBootstrap['providers']
  codexModels: HermesBootstrap['codexModels']
  modelCatalog: HermesBootstrap['modelCatalog']
  localModels: HermesBootstrap['localModels']
  selectedRuntime: ProviderKey | undefined
  messages: Message[]
  hasWorkspaceMemory: boolean
  draft: string
  activeChat: string | null
  operation?:LocalOperation
  closeOperation:()=>void
  onTraining:()=>void
  scrollRef: React.RefObject<HTMLDivElement | null>
  servers: HermesMcpServer[]
  onDraft: (text: string) => void
  sessionId:string|null
  retryFileId?:string
  onSend: (retry?:boolean,attachment?:StudioAttachment) => Promise<boolean|undefined>
  onCancel: () => void
  onPage: (page: Page) => void
  onPersist: (patch: Partial<HermesSettings>) => Promise<boolean>
}) {
  const { settings, skills, providers, selectedRuntime, messages, draft, activeChat } = props
  const model = props.codexModels.find(row => row.slug === settings.codexModel) || props.codexModels[0]
  const efforts = selectedRuntime === 'hermes' ? ['none','minimal','low','medium','high','xhigh','max','ultra'] : model?.efforts || []
  const effortLabels:Record<string,string> = {none:'Nonaktif',minimal:'Minimal',low:'Ringan',medium:'Sedang',high:'Mendalam',xhigh:'Ekstra mendalam',max:'Maksimal',ultra:'Ultra'}
  const skillOptions: SelectOption[] = [
    { value: 'auto', label: 'Skill otomatis', description: 'Pilih skill yang cocok dengan tugas.' },
    { value: '', label: 'Tanpa skill', description: 'Jawab menggunakan kemampuan provider saja.' },
    ...skills.map((skill) => ({ value: skill.id, label: skill.name, description: skill.description })),
  ]
  const [listening, setListening] = useState(false)
  const [voiceNotice, setVoiceNotice] = useState('')
  const recognitionRef = useRef<SpeechRecognizer | null>(null)
  const draftRef = useRef(draft)
  useEffect(() => { draftRef.current = draft }, [draft])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  }, [])

  useEffect(()=>{
    const stop=(e:KeyboardEvent)=>{if(e.key==='Escape'){window.speechSynthesis?.cancel();recognitionRef.current?.stop()}}
    document.addEventListener('keydown',stop)
    return ()=>document.removeEventListener('keydown',stop)
  },[])
  const toggleDictation = () => {
    window.speechSynthesis?.cancel()
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }
    const voiceWindow = window as unknown as { SpeechRecognition?: new () => SpeechRecognizer; webkitSpeechRecognition?: new () => SpeechRecognizer }
    const SpeechRecognitionApi = voiceWindow.SpeechRecognition || voiceWindow.webkitSpeechRecognition
    if (!SpeechRecognitionApi) {
      setVoiceNotice('Dikte suara tidak tersedia di runtime ini. Coba Win + H untuk voice typing Windows.')
      return
    }
    const recognition = new SpeechRecognitionApi()
    recognition.lang = 'id-ID'
    recognition.continuous = true
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = Array.from({ length: event.results.length }, (_, index) => event.results[index])
        .slice(event.resultIndex)
        .filter((result) => result?.isFinal)
        .map((result) => result?.[0]?.transcript.trim())
        .filter(Boolean)
        .join(' ')
      if (!transcript) return
      if(/^(?:hentikan dikte|berhenti mendengarkan)[.!]?$/i.test(transcript)){recognition.stop();setVoiceNotice('Dikte dihentikan.');return}
      const base = draftRef.current.trimEnd()
      const next = `${base}${base ? ' ' : ''}${transcript}`
      draftRef.current = next
      props.onDraft(next)
      setVoiceNotice('')
    }
    recognition.onerror = (event) => setVoiceNotice(event.error === 'not-allowed' ? 'Izin mikrofon ditolak. Aktifkan mikrofon untuk CikHarmes di pengaturan Windows.' : `Dikte berhenti (${event.error}). Coba Win + H untuk menggunakan dikte Windows.`)
    recognition.onend = () => { recognitionRef.current = null; setListening(false) }
    recognitionRef.current = recognition
    setVoiceNotice('Dikte memakai layanan pengenalan suara browser dan memerlukan koneksi internet.')
    try { recognition.start(); setListening(true) } catch {
      recognitionRef.current = null
      setListening(false)
      setVoiceNotice('Mikrofon belum siap. Periksa izin mikrofon Windows lalu coba lagi.')
    }
  }

  const speakMessage = (text: string) => {
    if (!('speechSynthesis' in window)) { setVoiceNotice('Suara perangkat belum tersedia.'); return }
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(toSpeechText(text))
    utterance.lang = 'id-ID'
    window.speechSynthesis.speak(utterance)
  }

  const previousPrompt=messages.at(-2)?.role==='user'?messages.at(-2)?.text:''
  const remaining=recoveryDraft(messages.at(-1)?.plan)
  const inputRef=useRef<HTMLTextAreaElement>(null)
  const pendingPick=useRef('')
  useLayoutEffect(()=>{
    const el=inputRef.current
    if(!pendingPick.current||!el)return
    const command=pendingPick.current
    pendingPick.current=''
    if(el.value!==command)return
    el.focus()
    const pos=command.startsWith('Ketik ""')?7:command.length
    el.setSelectionRange(pos,pos)
  },[draft])
  const composerRef=useRef<HTMLDivElement>(null)
  const emptyChat=messages.length===0
  useLayoutEffect(()=>{
    const controls=composerRef.current?.querySelector<HTMLElement>('.composer-controls')
    const column=controls?.closest('.chat-column')
    if(!controls||!column)return
    const measure=()=>{
      const space=controls.getBoundingClientRect().top-column.getBoundingClientRect().top-12
      controls.style.setProperty('--space-above',Math.max(100,Math.floor(space))+'px')
    }
    const sizing=new ResizeObserver(measure)
    sizing.observe(column)
    sizing.observe(controls.closest('.composer-area')!)
    column.addEventListener('scroll',measure)
    measure()
    return ()=>{sizing.disconnect();column.removeEventListener('scroll',measure)}
  },[emptyChat])
  const fileInput=useRef<HTMLInputElement>(null)
  const loadId=useRef(0)
  const [reading,setReading]=useState(false)
  const [attachment,attach]=useState<StudioAttachment>()
  const contextKey=props.sessionId+':'+settings.workspacePath
  const [attachedAt,reset]=useState(contextKey)
  if(contextKey!==attachedAt){reset(contextKey);attach(undefined);setReading(false)}
  useEffect(()=>()=>{loadId.current++},[contextKey])
  const pick=async(file?:File)=>{
    if(!file||activeChat)return
    const key=++loadId.current
    setReading(true);attach(undefined);setVoiceNotice('')
    try{
      const {loadAttachment}=await import('./attachments')
      const data=await loadAttachment(file)
      if(key!==loadId.current)return
      attach(data)
      if(!draftRef.current.trim())props.onDraft(data.png?'Sorot ikon ini di layar':'Ringkas dokumen ini')
      inputRef.current?.focus()
    }catch(e){if(key===loadId.current)setVoiceNotice(e instanceof Error?e.message:'Lampiran tidak terbaca.')}
    finally{if(key===loadId.current)setReading(false)}
  }
  const sendFromComposer = () => {
    if(reading||!draft.trim()||activeChat)return
    recognitionRef.current?.stop()
    setListening(false)
    const key=loadId.current
    void props.onSend(false,attachment).then(sent=>{if(sent&&key===loadId.current)attach(undefined)})
  }
  return (
    <div className="chat-layout" onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}} onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();void pick(e.dataTransfer.files[0])}}}>
      <div className="chat-column">
        {messages.length > 0 && <ChatDigest messages={messages}/>}
        <div className="conversation-scroll" ref={props.scrollRef}>
          {props.onPreviousChat&&<button className="previous-chat" type="button" disabled={!!activeChat} onClick={props.onPreviousChat}><ArrowUp size={13}/>Buka bagian chat sebelumnya</button>}
          {messages.length === 0 ? <div className="welcome-content">
            <div className="welcome-heading">
              <svg className="course-mark" viewBox="0 0 64 60" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 41 25 12l17 29H8Zm12 0 11-19m-5 19 16-28 15 28H46" opacity=".42"/>
                <path d="M5 48h53M14 48l23-39 14 24M26 48l17-29m-5 29 11-19 10 19"/>
                <circle cx="11" cy="18" r="4" stroke="none" fill="currentColor"/>
              </svg>
              <h2>Apa yang ingin kamu kerjakan?</h2>
            </div>
          </div> : <div className="message-list">{messages.map((message) => <article key={message.id} className={`message ${message.role}`}>
            <div className="message-avatar">{message.role === 'assistant' ? <AppMark/> : <UserRound size={14}/>}</div>
            <div className="message-body"><div className="message-meta"><b>{message.role === 'assistant' ? 'CikHarmes Agent' : 'Anda'}</b>{message.role === 'assistant' && <span>{message.provider ?? 'Auto provider'}</span>}{message.role === 'assistant' && !message.error && message.text.trim() && <button className="speak-message-button" title="Bacakan jawaban" aria-label="Bacakan jawaban" onClick={() => speakMessage(message.text)}><Volume2 size={13} /></button>}{message.role==='assistant'&&message.text&&!message.error&&activeChat!==message.id&&<ExportAnswer text={message.text}/>}</div>
              {!!message.plan?.length&&<PlanView rows={message.plan} id={message.id} running={activeChat===message.id} paused={message.paused} hint={message.hint}/>}
              {!!message.plan?.length&&message.partial&&<details className="plan-results" open={activeChat!==message.id}>
                <summary>Hasil langkah yang selesai</summary>
                <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.partial}</ReactMarkdown></div>
              </details>}
              {message.status && !message.plan?.length && <div className={message.activityKind && ['browser','desktop','terminal'].includes(message.activityKind) ? 'live-remote-card' : ''}>
                <AgentActivity status={message.status} kind={message.activityKind} />
                {message.activityKind && ['browser','desktop','terminal'].includes(message.activityKind) && <button className="stop-live" onClick={props.onCancel}><Square size={10} fill="currentColor"/>Hentikan</button>}
              </div>}
              {message.trace?.length?<ActivityTrail rows={message.trace} latest={message===messages.at(-1)} onTraining={props.onTraining}/>:!message.status && !message.plan?.length && Boolean(message.steps?.length) && <details className="work-steps"><summary><Activity size={13}/>{message.steps?.length} langkah <ChevronDown size={12}/></summary><ol>{message.steps?.map((step,i) => <li key={i}>{step}</li>)}</ol></details>}
              {props.operation?.id===message.id&&<OperationView key={props.operation.token||message.id} task={props.operation} onClose={props.closeOperation}
                onPick={draft||activeChat?undefined:command=>{
                  pendingPick.current=command
                  props.onDraft(command)
                }}/>}
              {message.text && (message.error ? <div className="error-box"><CircleAlert size={16} /><span>{formatProviderError(message.text)}</span></div> : message.role === 'assistant' ? <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown></div> : <p className="user-text">{message.text}</p>)}
              {message.error&&message===messages.at(-1)&&previousPrompt&&previousPrompt!=='Kontrol Windows · isi disamarkan'&&!activeChat&&<div className="retry-row">
                {remaining&&<button type="button" aria-label="Siapkan sisa langkah" disabled={!!draft} title={draft?'Simpan draf Anda terlebih dahulu':remaining} onClick={()=>{props.onDraft(remaining);inputRef.current?.focus()}}><RotateCw size={13}/>Siapkan sisa langkah</button>}
                {messages.at(-2)?.hasAttachment&&props.retryFileId!==messages.at(-2)?.id?
                  <button type="button" disabled={!!draft} onClick={()=>{props.onDraft(previousPrompt);fileInput.current?.click()}}><Paperclip size={13}/>Lampirkan kembali</button>
                  :!message.plan?.length&&!message.outputs?.length&&(messages.at(-2)?.hasAttachment||!message.steps?.length)&&!/disamarkan|persetujuan|konfirmasi|dihentikan|terputus sebelum/i.test(message.text+' '+previousPrompt)&&<button type="button" onClick={()=>props.onSend(true)}><RotateCw size={13}/>{messages.at(-2)?.hasAttachment?'Coba lagi dengan lampiran':'Coba lagi'}</button>}
                <button type="button" disabled={!!draft} title={draft?'Simpan draf Anda terlebih dahulu':'Ubah permintaan sebelum mengirim'} onClick={()=>{props.onDraft(previousPrompt);inputRef.current?.focus()}}><Pencil size={13}/>{message.plan?.length?'Edit rencana awal':'Edit pesan'}</button>
                {/model|provider|kuota|API key|Codex|Hermes|autentikasi/i.test(message.text)&&<button type="button" onClick={()=>composerRef.current?.querySelector<HTMLButtonElement>('.options-trigger')?.click()}><Settings2 size={13}/>Ganti model</button>}
              </div>}
            </div>
          </article>)}</div>}
        </div>
        <div className="composer-area">
          <div className="composer-wrap" ref={composerRef} onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void pick(e.clipboardData.files[0])}}}>
            <input type="file" hidden ref={fileInput} accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.tsv,.json,.png" onChange={e=>{void pick(e.target.files?.[0]);e.target.value=''}}/>
            {(attachment||reading)&&<div className="attachment"><Paperclip size={14}/><span>{reading?'Membaca di perangkat…':attachment?.name}</span><small>{attachment?.png?'Ikon lokal':attachment?.text?attachment.text.length+' karakter':''}</small><button aria-label="Lepas lampiran" onClick={()=>{loadId.current++;attach(undefined);setReading(false)}}><X size={14}/></button></div>}
            <ToolPrompt inputRef={inputRef} draft={draft} onDraft={props.onDraft} onSend={sendFromComposer} folder={settings.workspacePath}/>
            {voiceNotice && <div className="voice-note" role="status">{voiceNotice}</div>}
            <div className="composer-controls">
              <button className="attach-file" aria-label="Lampirkan file" title="Lampirkan dokumen atau potongan ikon PNG" disabled={!!activeChat} onClick={()=>fileInput.current?.click()}><Paperclip size={15}/></button>
              <AppSelect className={"skill-quick"+(settings.selectedSkill && settings.selectedSkill!=="auto"?" picked":"")} value={settings.selectedSkill === null ? "" : settings.selectedSkill ?? "auto"} options={skillOptions} onChange={selectedSkill=>void props.onPersist({selectedSkill})} ariaLabel="Pilih skill" icon={Plus} searchable searchPlaceholder="Cari skill…" />
              <ModelMenu settings={settings} providers={providers} codexModels={props.codexModels} localModels={props.localModels} modelCatalog={props.modelCatalog} onPersist={props.onPersist} configure={()=>props.onPage("settings")}/>
              <AppSelect className="thinking-select" ariaLabel="Thinking" icon={BrainCircuit} value={efforts.includes(settings.thinking) ? settings.thinking : ""} options={[{value:"",label:"Bawaan"},...efforts.map(value=>({value,label:effortLabels[value] || value}))]} onChange={thinking=>void props.onPersist({thinking})}/>
              <button className={`voice-input-button ${listening ? 'is-listening' : ''}`} type="button" title="Dikte suara bahasa Indonesia · perlu izin mikrofon dan koneksi internet" aria-label={listening ? 'Hentikan dikte suara' : 'Mulai dikte suara'} onClick={toggleDictation} disabled={Boolean(activeChat)}><Mic size={15} /></button>
              <button className={`mode-pill ${settings.mode === 'agent' ? 'agent-mode' : ''}`} title={settings.mode === 'agent' ? 'Izinkan perubahan workspace sesuai tugas' : 'File workspace tetap hanya-baca; browser dan desktop tersedia untuk tugas yang diminta'} onClick={() => props.onPersist({ mode: settings.mode === 'plan' ? 'agent' : 'plan' })}><span className="mode-indicator" />{settings.mode === 'agent' ? 'Agent' : 'Rencana'}<ChevronDown size={12} /></button>
              {activeChat ? <button className="send-button stop-button" onClick={props.onCancel} aria-label="Hentikan agent"><Square size={15} fill="currentColor" /></button> : <button className="send-button" onClick={sendFromComposer} disabled={reading||!draft.trim()} aria-label="Kirim pesan"><ArrowUp size={19} /></button>}
            </div>
          </div>
        {!messages.length && <Launchpad disabled={!!draft} onPick={text=>{props.onDraft(text);inputRef.current?.focus()}}/>}
          {settings.mcpServers.some((server) => server.enabled) && <div className="mcp-scope-note"><CircleAlert size={12} /> MCP yang Anda aktifkan dapat melakukan perubahan pada layanan terhubung, termasuk saat mode Rencana.</div>}
        </div>
      </div>
    </div>
  )
}

function SkillsPage({ skills, selected, onSelect, onSettings, onRefresh }: { skills: HermesSkill[]; selected: string | null; onSelect: (id: string | null) => void; onSettings: () => void; onRefresh: () => Promise<void> }) {
  const [filter, setFilter] = useState('')
  const visibleSkills = skills.filter((skill) => `${skill.name} ${skill.description}`.toLowerCase().includes(filter.toLowerCase()))
  return <div className="secondary-page">
    <div className="page-toolbar"><div className="search-box"><Search size={15} /><input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Cari skill…" /></div><button className="secondary-button" onClick={() => void onRefresh()}><Activity size={14} /> Muat ulang</button><button className="secondary-button" onClick={onSettings}><FolderOpen size={15} /> Ubah folder skill</button></div>
    <section className="skill-catalog-panel">
      <div><b>Katalog skill resmi</b><p>Ambil skill yang dibutuhkan dari penerbitnya, lalu simpan di folder <code>.agents/skills</code> dan muat ulang.</p></div>
      <div className="skill-catalog-links">
        <button onClick={() => void window.hermes.openSkillCatalog('codex')}>Codex <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('claude')}>Claude <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('microsoft')}>Microsoft <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('apple')}>Apple Developer docs <ArrowRight size={13} /></button>
      </div>
      <small>Repo Apple resmi untuk Agent Skills belum tersedia di katalog ini; tautan Apple membuka dokumentasi developer.</small>
    </section>
    <div className="skill-grid">{visibleSkills.map((skill) => <button key={skill.id} className={`skill-card ${selected === skill.id ? 'selected' : ''}`} onClick={() => onSelect(selected === skill.id ? null : skill.id)}><div className="skill-card-top"><span className="skill-card-icon"><BookOpen size={17} /></span><span className={selected === skill.id ? 'selected-label' : 'inactive-label'}>{selected === skill.id ? <><Check size={12} /> Aktif</> : 'Pilih skill'}</span></div><b>{skill.name}</b><p>{skill.description || 'Skill tersedia dari paket plugin.'}</p><div className="skill-card-footer"><code>{skill.id}</code><ArrowRight size={15} /></div></button>)}</div>
    {!skills.length && <div className="empty-state-panel"><BookOpen size={25} /><h3>Folder skill belum terbaca</h3><p>Pilih folder plugin yang berisi <code>.agents/skills</code>.</p><button className="primary-button" onClick={onSettings}><FolderOpen size={15} /> Pilih folder</button></div>}
  </div>
}

function McpPage({ servers, testing, tools, errors, importNotice, onToggle, onTest, onImport, onImportExisting, onAdd, onRemove }: {
  servers: HermesMcpServer[]
  testing: string | null
  tools: Record<string, { name: string; description?: string }[]>
  errors: Record<string, string>
  importNotice: string
  onToggle: (server: HermesMcpServer) => void
  onTest: (server: HermesMcpServer) => void
  onImport: () => void
  onImportExisting: () => void
  onAdd: () => void
  onRemove: (server: HermesMcpServer) => void
}) {
  return <div className="secondary-page mcp-page">
    <div className="mcp-callout"><div className="callout-symbol"><Network size={17} /></div><div><b>MCP menghubungkan tools dan data</b><p>Provider model tetap masuk melalui sesi Codex, Claude, atau Gemini CLI di perangkat ini. MCP tidak membuka akses model dengan sendirinya.</p></div><span className="protocol-tag">MODEL CONTEXT PROTOCOL</span></div>
    <div className="page-toolbar"><div className="section-title"><span>SERVER ANDA</span><b>{servers.length} koneksi</b></div><div className="button-row"><button className="secondary-button" onClick={onImportExisting}><Search size={15} /> Temukan dari CLI</button><button className="secondary-button" onClick={onImport}><ArrowDown size={15} /> Impor JSON</button><button className="primary-button" onClick={onAdd}><Plus size={15} /> Tambah server</button></div></div>
    {importNotice && <div className="import-notice"><CircleCheck size={14} /> {importNotice}</div>}
    <div className="server-list">{servers.map((server) => <article className="server-card" key={server.id}>
      <div className="server-main"><div className="server-mark"><Terminal size={17} /></div><div className="server-info"><div className="server-name-row"><b>{server.name}</b><span className={`transport-badge ${server.transport}`}>{server.transport === 'stdio' ? 'Local stdio' : server.transport === 'sse' ? 'Remote SSE' : 'Remote HTTP'}</span></div><code>{server.transport === 'stdio' ? `${server.command} ${(server.args ?? []).join(' ')}` : server.url}</code><div className="server-runtime">{server.enabled ? <><span className="presence-dot online" /> Diaktifkan untuk agent</> : <><span className="presence-dot" /> Dinonaktifkan</>}</div></div><label className="toggle"><input type="checkbox" checked={server.enabled} onChange={() => onToggle(server)} /><span /></label></div>
      {tools[server.id] && <div className="tool-discovery"><div className="tool-discovery-head"><CircleCheck size={14} /> {tools[server.id].length} tools ditemukan</div><div className="tool-pills">{tools[server.id].map((tool) => <span key={tool.name} title={tool.description}>{tool.name}</span>)}</div></div>}
      {errors[server.id] && <div className="server-error"><CircleAlert size={14} /> {errors[server.id]}</div>}
      <div className="server-actions"><button className="text-button" onClick={() => onTest(server)} disabled={testing === server.id}>{testing === server.id ? <><span className="loading-ring small" /> Menguji…</> : <><Activity size={14} /> Uji koneksi</>}</button><button className="text-button danger-text" onClick={() => onRemove(server)}><X size={14} /> Hapus</button><span className="server-action-hint">Perintah lokal dijalankan hanya setelah Anda menambahkan dan menguji server.</span></div>
    </article>)}
      {!servers.length && <div className="empty-state-panel"><Network size={25} /><h3>Belum ada server MCP</h3><p>Temukan konfigurasi Codex, Claude, dan Gemini di perangkat, atau impor file JSON dari klien lain.</p><div className="button-row"><button className="secondary-button" onClick={onImportExisting}><Search size={15} /> Temukan dari CLI</button><button className="primary-button" onClick={onAdd}><Plus size={15} /> Tambah server</button></div></div>}
    </div>
    <div className="security-footnote"><ShieldCheck size={14} /> Konfigurasi disimpan lokal; nilai environment yang bersifat rahasia disamarkan di UI.</div>
  </div>
}

function CloudAccountCard() {
  const [email, setEmail] = useState('')
  const cloud = useCikHarmesCloud(email)
  const [authReady, setAuthReady] = useState(!supabaseConfigured)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeIsError, setNoticeIsError] = useState(false)

  useEffect(() => {
    const authClient = supabase
    if (!authClient) return
    let active = true
    const { data: listener } = authClient.auth.onAuthStateChange((_, session) => {
      if (active) setEmail(session?.user.email || '')
    })
    const stopListening = window.hermes.onAuthCallback((callback) => {
      void (async () => {
        try {
          const url = new URL(callback)
          if (url.protocol !== 'cikharmes:' || url.hostname !== 'auth' || url.pathname !== '/callback') throw new Error('Alamat callback Google tidak cocok dengan aplikasi.')
          const providerError = url.searchParams.get('error_description') || url.searchParams.get('error')
          if (providerError) throw new Error(providerError.replace(/[\r\n]+/g, ' ').slice(0, 240))
          const code = url.searchParams.get('code')
          if (!code) throw new Error('Kode login Google tidak ditemukan. Coba hubungkan lagi.')
          const { error } = await authClient.auth.exchangeCodeForSession(code)
          if (error) throw error
          setNotice('Login Google berhasil.')
          setNoticeIsError(false)
        } catch (error) {
          setNotice(error instanceof Error ? error.message : 'Login Google tidak berhasil. Coba lagi.')
          setNoticeIsError(true)
        }
      })()
    })
    void authClient.auth.getSession().then(({ data, error }) => {
      if (error) throw error
      if (active) setEmail(data.session?.user.email || '')
    }).catch((error: unknown) => {
      if (active) {
        setNotice(error instanceof Error ? error.message : 'Sesi akun CikHarmes tidak dapat dibaca.')
        setNoticeIsError(true)
      }
    }).finally(() => { if (active) setAuthReady(true) })
    return () => { active = false; stopListening(); listener.subscription.unsubscribe() }
  }, [])

  const signIn = async () => {
    const authClient = supabase
    if (!authClient) return
    setBusy(true)
    setNotice('')
    try {
      const { data, error } = await authClient.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: 'cikharmes://auth/callback', skipBrowserRedirect: true },
      })
      if (error) throw error
      if (!data.url) throw new Error('Google tidak mengembalikan alamat login. Coba lagi.')
      await window.hermes.authOpenOAuth(data.url)
      setNotice('Selesaikan login di browser. CikHarmes akan terbuka kembali otomatis.')
      setNoticeIsError(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Login Google tidak dapat dimulai.')
      setNoticeIsError(true)
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    const authClient = supabase
    if (!authClient) return
    setBusy(true)
    setNotice('')
    try {
      const { error } = await authClient.auth.signOut({ scope: 'local' })
      if (error) throw error
      setEmail('')
      setNotice('Akun CikHarmes sudah keluar dari perangkat ini.')
      setNoticeIsError(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Akun CikHarmes belum dapat dikeluarkan.')
      setNoticeIsError(true)
    } finally {
      setBusy(false)
    }
  }

  const access = cloud.profile?.accessStatus
  const state = !supabaseConfigured ? 'Login belum tersedia pada versi ini.'
    : !authReady ? 'Memeriksa sesi…'
    : !email ? 'Masuk agar data proyek tersimpan di akunmu.'
    : !cloud.configured ? 'Masuk dengan Google'
    : cloud.loading ? 'Memeriksa akses…'
    : access === 'active' ? 'Masuk dengan Google · Tersambung'
    : access === 'waitlist' ? 'Masuk dengan Google · Menunggu persetujuan akses'
    : access === 'suspended' ? 'Akses akun sedang ditangguhkan'
    : 'Masuk dengan Google · Status akses belum bisa dimuat'

  return <section className="settings-card cloud-account-card" aria-label="Akun CikHarmes">
    <div className="account-line">
      <div className="account-avatar" aria-hidden="true">{email ? email.slice(0, 1) : <UserRound size={19} />}</div>
      <div><b title={email || undefined}>{email || 'Akun CikHarmes'}</b><p role="status">{email && <span className={access === 'active' ? 'account-dot active' : 'account-dot'} />}{state}</p></div>
      {!supabaseConfigured
        ? <button className="secondary-button" disabled>Login belum disiapkan</button>
        : email
          ? <button className="secondary-button" disabled={busy} onClick={() => void signOut()}><LogOut size={14} /> Keluar</button>
          : <button className="primary-button" disabled={busy || !authReady} onClick={() => void signIn()}>{busy ? <><span className="loading-ring small" /> Membuka…</> : <><LogIn size={14} /> Masuk dengan Google</>}</button>}
    </div>
    {!supabaseConfigured && <div className="connection-message cloud-auth-error"><CircleAlert size={14} /> Koneksi CikHarmes belum disiapkan pada build aplikasi ini.</div>}
    {notice && <div className={noticeIsError ? 'connection-message cloud-auth-error' : 'connection-message'} role={noticeIsError ? 'alert' : 'status'}>{noticeIsError ? <CircleAlert size={14} /> : <CircleCheck size={14} />}{notice}</div>}
    <p className="account-note">Akun ini hanya untuk CikHarmes. ChatGPT, Claude, Gemini, dan model lain memakai akun dan paketnya sendiri.</p>
  </section>
}

function SettingsPage({ advanced, changeMode, initialTraining, settings, providers, docker, usage, modelCatalog, localModels, onPersist, onChooseFolder, onRefreshProviders, refreshingProviders, providerRefreshError, onConnectCodex, onConnectHermes, onConnectHermesCodex, onConnectPortal, onOpenDocker, onInstallComputerUse, onInstallBrowser, onOpenClaude, onOpenGoogleInfo, workspaceMemory, onMemoryChange, onSaveMemory, memorySaving, memoryNotice }: {
  advanced:boolean
  changeMode:(next:boolean)=>void
  initialTraining: boolean
  settings: HermesSettings
  providers: HermesBootstrap['providers']
  docker: HermesBootstrap['docker']
  usage: HermesBootstrap['usage']
  modelCatalog: HermesBootstrap['modelCatalog']
  localModels: HermesBootstrap['localModels']
  onPersist: (patch: Partial<HermesSettings>) => Promise<boolean>
  onChooseFolder: () => Promise<string | null>
  onRefreshProviders: () => Promise<void>
  refreshingProviders: boolean
  providerRefreshError: string
  onConnectCodex: () => Promise<{ message: string }>
  onConnectHermes: () => Promise<{ message: string }>
  onConnectHermesCodex: () => Promise<{ message: string }>
  onConnectPortal: () => Promise<{ started: boolean; message: string }>
  onOpenDocker: () => Promise<{ message: string }>
  onInstallComputerUse: () => Promise<{ message: string }>
  onInstallBrowser: () => Promise<{ message: string }>
  onOpenClaude: () => Promise<void>
  onOpenGoogleInfo: () => Promise<void>
  workspaceMemory: string
  onMemoryChange: (value: string) => void
  onSaveMemory: () => Promise<void>
  memorySaving: boolean
  memoryNotice: string
}) {
  const [connectionMessage, setConnectionMessage] = useState('')
  const [deviceSetupMessage, setDeviceSetupMessage] = useState('')
  const [browserSetupMessage, setBrowserSetupMessage] = useState('')
  const [apiKeyDraft, setApiKeyDraft] = useState<Record<string,string>>({})
  const [tursoUrlDraft, setTursoUrlDraft] = useState(settings.tursoUrl || '')
  const [tursoTokenDraft, setTursoTokenDraft] = useState('')
  const [toolActionMessage, setToolActionMessage] = useState('')
  const [toolStats, setToolStats] = useState({tools:0,lessons:0,cached:0})
  const [securitySnapshot, setSecuritySnapshot] = useState<{hwid:string;integrity:string;contextIsolation:boolean;nodeIntegration:boolean;sandbox:boolean}|null>(null)
  const [securityAudit, setSecurityAudit] = useState<{id:string;ts:number;category:string;action:string;outcome:string}[]>([])
  const [checkpoints, setCheckpoints] = useState<{id:string;ts:number;state:string;status:string}[]>([])
  useEffect(() => {
    void window.hermes.listAgentTools().then(registry => setToolStats({tools:registry.tools?.length||0,lessons:registry.lessons?.length||0,cached:Object.keys(registry.invocations||{}).length})).catch(()=>{})
    void window.hermes.getSecuritySnapshot().then(setSecuritySnapshot).catch(()=>{})
    void window.hermes.listSecurityAudit().then(setSecurityAudit).catch(()=>{})
    void window.hermes.listCheckpoints().then(rows => setCheckpoints(rows as {id:string;ts:number;state:string;status:string}[])).catch(()=>{})
  }, [])
  const [tab,setTab] = useState(initialTraining?'Training':'Akun & model')


  const changeFolder = async (field: 'workspacePath' | 'skillRoot') => {
    const folder = await onChooseFolder()
    if (folder) await onPersist({ [field]: folder })
  }
  return <div className="secondary-page settings-page">
    <nav className="settings-tabs" aria-label="Bagian pengaturan">{['Akun & model',...(advanced||tab==='Training'?['Training']:[]),'Proyek','Komputer'].map(name=><button aria-pressed={tab===name} key={name} onClick={e=>{setTab(name);e.currentTarget.closest('.settings-page')?.scrollTo(0,0)}}>{name}</button>)}<button className="mode-switch" aria-pressed={advanced} aria-label="Mode lanjutan" onClick={()=>{if(tab==='Training')setTab('Akun & model');changeMode(!advanced)}}><Settings2 size={14}/>{advanced?'Tampilan sederhana':'Mode lanjutan'}</button></nav>
    {tab==='Akun & model' && <>
      <CloudAccountCard />
      <ProjectSync key={settings.workspacePath}/>
      {advanced&&<>
      <section className="settings-card approval-card">
        <div className="settings-card-heading"><div className="settings-icon amber"><ShieldCheck size={17} /></div><div><b>Persetujuan aksi sensitif</b><p>Aksi pembayaran, hapus, upload, deploy, shell berisiko, dan remote tinggi membutuhkan konfirmasi eksplisit.</p></div></div>
        <div className="provider-settings-row background-setting-row"><div><b>Wajib approve</b><span>Tugas sensitif berhenti sampai Anda menulis persetujuan atau konfirmasi pada alur aman.</span></div><label className="toggle"><input type="checkbox" checked readOnly /><span /></label></div>
      </section>
      <section className="settings-card usage-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Penggunaan model</b><p>Estimasi lokal dan limit akun yang disediakan provider. Nilai provider resmi adalah sumber utama.</p></div></div>
        <div className="provider-refresh-row usage-reset-row"><button className="secondary-button" onClick={() => void window.hermes.resetUsage().then(() => window.location.reload())}>Reset statistik lokal</button><span>Estimasi dihitung dari panjang prompt dan jawaban, bukan angka tagihan provider resmi.</span></div>
        {usage.length ? <div className="usage-list">{usage.map(row => <div key={row.provider} className="usage-row"><div><b>{row.provider}</b><span>{row.requests} permintaan · ~{row.estimatedTokens.toLocaleString('id-ID')} token</span></div><div className="usage-meter"><span style={{width:`${row.limitTokens ? Math.min(100, row.estimatedTokens / row.limitTokens * 100) : 8}%`}} /></div><small>{row.limitTokens ? `${row.estimatedTokens.toLocaleString('id-ID')} / ${row.limitTokens.toLocaleString('id-ID')}` : 'Limit resmi belum tersedia'}</small></div>)}</div> : <div className="connection-message">Belum ada penggunaan tercatat.</div>}
      </section>

      </>}
      <section className="settings-card model-catalog-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><Sparkles size={17} /></div><div><b>Katalog model CikHarmes</b><p>{advanced?'Pilih model bawaan, akun, API key atau model lokal.':'Pilih akun yang ingin digunakan atau biarkan CikHarmes memilih otomatis.'}</p></div></div>
        <div className="model-default-row"><div><b>Otomatis</b><span>Pilih otomatis berdasarkan tugas dan koneksi yang tersedia.</span></div><button className={settings.provider === 'auto' ? 'primary-button' : 'secondary-button'} onClick={() => void onPersist({modelProvider:'default',modelId:''})}>{settings.provider === 'auto' ? 'Sedang dipakai' : 'Gunakan'}</button></div>
        <div className="model-catalog-group"><div className="model-group-title"><UserRound size={13}/> Login akun</div>
          {modelCatalog.filter(model => model.kind === 'account' && model.id !== 'copilot').map(model => <div className="model-provider-row" key={model.id}><div className="provider-logo hermes-logo">{model.name.slice(0,1)}</div><div><b>{model.name}</b><span>{model.authenticated === true ? 'Login aktif' : model.authenticated === false ? 'Perlu login' : 'Status login tersedia saat CLI terpasang'}</span></div><button className={settings.modelProvider === model.id ? 'primary-button' : 'secondary-button'} onClick={() => void onPersist({modelProvider:model.id as HermesSettings['modelProvider'],modelId:''})}>{settings.modelProvider === model.id ? 'Dipakai' : 'Pilih'}</button></div>)}
        </div>
        {advanced&&<><div className="model-catalog-group"><div className="model-group-title"><ShieldCheck size={13}/> API key</div>
          {(['groq','openai','openrouter'] as const).map(key => <div className="api-key-row" key={key}><div><b>{key === 'groq' ? 'Groq' : key === 'openai' ? 'OpenAI' : 'OpenRouter'}</b><span>{settings.apiKeys?.[key] ? 'API key tersimpan aman' : 'Belum ada API key'}</span></div><input type="password" value={apiKeyDraft[key] || ''} onChange={event => setApiKeyDraft(current => ({...current,[key]:event.target.value}))} placeholder="Masukkan API key" /><button className="secondary-button" disabled={!apiKeyDraft[key]?.trim()} onClick={() => void onPersist({apiKeys:{...settings.apiKeys,[key]:apiKeyDraft[key].trim()},modelProvider:key})}>Simpan</button></div>)}
        </div>
        <div className="model-catalog-group"><div className="model-group-title"><Terminal size={13}/> Model lokal</div>
          {localModels.map(model => <div className="model-provider-row" key={model.id}><div className="provider-logo hermes-logo">O</div><div><b>{model.name}</b><span>{model.available ? 'Tersedia melalui runtime Ollama' : 'Pasang Ollama untuk memakai model ringan secara lokal'}</span></div><button className="secondary-button" disabled={!model.available} onClick={() => void onPersist({modelProvider:'local',modelId:'',localModel:model.id==='local-auto'?'':model.id})}>{settings.modelProvider === 'local' ? 'Dipakai' : 'Pakai lokal'}</button></div>)}
        </div>
        </>}
      </section>
      {advanced&&<>{securitySnapshot && <section className="settings-card security-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><ShieldCheck size={17} /></div><div><b>Keamanan aplikasi</b><p>Status integritas runtime lokal dan binding perangkat.</p></div></div>
        <div className="security-grid"><div><b>HWID binding</b><span>{securitySnapshot.hwid.slice(0,12)}••••</span></div><div><b>Integritas</b><span>{securitySnapshot.integrity}</span></div><div><b>Context isolation</b><span>{securitySnapshot.contextIsolation ? 'Aktif' : 'Tidak aktif'}</span></div><div><b>Sandbox</b><span>{securitySnapshot.sandbox ? 'Aktif' : 'Tidak aktif'}</span></div></div>
        {checkpoints.length > 0 && <div className="checkpoint-list"><b>Checkpoint terbaru</b>{checkpoints.slice(0,5).map(row => <div key={row.id}><span>{new Date(row.ts).toLocaleString('id-ID')}</span><b>{row.state}</b><span>{row.status}</span></div>)}</div>}
        {securityAudit.length > 0 && <div className="audit-list"><b>Peristiwa terbaru</b>{securityAudit.slice(0,6).map(row => <div key={row.id}><span>{new Date(row.ts).toLocaleString('id-ID')}</span><b>{row.category}</b><span>{row.action} · {row.outcome}</span></div>)}</div>}
      </section>}
      <section className="settings-card budget-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Mode pintar & pembatasan</b><p>Gunakan cache dan lesson dulu; berhenti aman saat limit tercapai.</p></div></div>
        <div className="provider-settings-row background-setting-row"><div><b>Mode pintar</b><span>Routing otomatis ke tugas lokal, tool reusable, atau model.</span></div><label className="toggle"><input type="checkbox" checked={settings.smartMode} onChange={() => onPersist({smartMode:!settings.smartMode})}/><span /></label></div>
        <div className="budget-grid"><label>Turn maks.<input type="number" min="1" max="100" value={settings.maxTurns} onChange={event=>void onPersist({maxTurns:Number(event.target.value)||30})}/></label><label>Tool-call maks.<input type="number" min="1" max="200" value={settings.maxToolCalls} onChange={event=>void onPersist({maxToolCalls:Number(event.target.value)||40})}/></label><label>Estimasi token maks.<input type="number" min="1000" max="1000000" value={settings.budgetTokens} onChange={event=>void onPersist({budgetTokens:Number(event.target.value)||120000})}/></label><label>Durasi maks. menit<input type="number" min="1" max="1440" value={settings.budgetMinutes} onChange={event=>void onPersist({budgetMinutes:Number(event.target.value)||90})}/></label></div>
      </section>

      </>}
    </>}
    {tab==='Training' && <>
      <Training key={settings.workspacePath} folder={folderLabel(settings.workspacePath)}/>
      <details className="legacy-data"><summary>Arsip dan ekspor lanjutan</summary>
      <section className="settings-card self-improvement-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><BrainCircuit size={17} /></div><div><b>Arsip lokal</b><p>Statistik registri lama di perangkat ini. Ekspor hanya mencakup latihan lama.</p></div></div>
        <div className="training-metrics"><div><b>{toolStats.tools}</b><span>Tool reusable</span></div><div><b>{toolStats.lessons}</b><span>Lesson tersimpan</span></div><div><b>{toolStats.cached}</b><span>Hasil cache</span></div></div>
        <div className="training-actions">
          <button className="secondary-button" onClick={() => void window.hermes.exportTrainingData(settings.workspacePath).then(result => setToolActionMessage(result.canceled ? 'Ekspor dibatalkan' : `Dataset training disimpan · ${result.count} lesson`)).catch(error => setToolActionMessage(error instanceof Error ? error.message : 'Ekspor gagal'))}>Ekspor lesson</button>
          <button className="secondary-button" onClick={() => void window.hermes.clearAgentLessons(settings.workspacePath).then(() => { setToolStats(current => ({...current,lessons:0})); setToolActionMessage('Lesson proyek telah dibersihkan') }).catch(error => setToolActionMessage(error instanceof Error ? error.message : 'Lesson gagal dibersihkan'))}>Bersihkan lesson</button>
          <button className="secondary-button" onClick={() => void window.hermes.clearToolCache(settings.workspacePath).then(() => setToolActionMessage('Cache tool proyek telah dibersihkan'))}>Bersihkan cache</button>
          <button className="secondary-button" onClick={() => void window.hermes.syncTursoMemory().then(result => setToolActionMessage(result.synced ? `Turso sinkron · ${result.records || 0} catatan` : result.reason || 'Turso belum sinkron')).catch(error => setToolActionMessage(error instanceof Error ? error.message : 'Sinkronisasi gagal'))}>Sinkron Turso</button>
        </div>
        {toolActionMessage && <div className="connection-message">{toolActionMessage}</div>}
      </section>
      <section className="settings-card turso-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><Database size={17} /></div><div><b>Ekspor ke Turso pribadi</b><p>Hanya untuk arsip lama. Cadangan cloud CikHarmes sudah dikelola backend.</p></div></div>
        <div className="turso-fields"><input value={tursoUrlDraft} onChange={event => setTursoUrlDraft(event.target.value)} placeholder="libsql://database.turso.io" /><input type="password" value={tursoTokenDraft} onChange={event => setTursoTokenDraft(event.target.value)} placeholder={settings.tursoAuthToken ? 'Token tersimpan ••••••' : 'Turso auth token'} /><button className="primary-button" disabled={!tursoUrlDraft.trim()} onClick={() => void onPersist({tursoUrl:tursoUrlDraft.trim(),tursoAuthToken:tursoTokenDraft.trim() || settings.tursoAuthToken}).then(ok => { if (ok) setToolActionMessage('Konfigurasi Turso disimpan') })}>Simpan Turso</button></div>
      </section>
      </details>
    </>}
    {tab==='Proyek' && <>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon"><FolderOpen size={17} /></div><div><b>Workspace agent</b><p>Folder utama yang dapat dibaca agent pada sesi baru.</p></div></div>
      <div className="folder-control"><code title={settings.workspacePath}>{settings.workspacePath}</code><button className="secondary-button" onClick={() => changeFolder('workspacePath')}>Pilih folder</button></div>
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon violet"><BookOpen size={17} /></div><div><b>Folder paket skill</b><p>Skill dibaca dari subfolder <code>.agents/skills</code> di folder ini.</p></div></div>
      <div className="folder-control"><code title={settings.skillRoot}>{settings.skillRoot}</code><button className="secondary-button" onClick={() => changeFolder('skillRoot')}>Pilih folder</button></div>
    </section>
    <section className="settings-card memory-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><BookOpen size={17} /></div><div><b>Memori workspace</b><p>Catatan singkat tentang struktur codebase, keputusan, dan preferensi. Disimpan terenkripsi di perangkat ini dan hanya dipakai pada workspace ini.</p></div></div>
      <textarea className="memory-editor" value={workspaceMemory} onChange={(event) => onMemoryChange(event.target.value.slice(0, 12_000))} maxLength={12_000} rows={6} placeholder="Contoh: aplikasi memakai Electron + React; source utama di src/App.tsx; perintah build npm run build…" />
      <div className="memory-footer"><span>{workspaceMemory.length.toLocaleString('id-ID')} / 12.000 karakter · catatan tidak diubah otomatis oleh agent</span><button className="secondary-button" onClick={() => void onSaveMemory()} disabled={memorySaving}>{memorySaving ? 'Menyimpan…' : 'Simpan memori'}</button></div>
      {memoryNotice && <div className="connection-message">{memoryNotice}</div>}
    </section></>}
    {tab==='Akun & model' && <>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Terminal size={17} /></div><div><b>Hubungkan akun</b><p>Codex memakai login resmi ChatGPT. API key tidak diperlukan.</p></div></div>
      <div className="provider-settings-row codex-connection">
        <div className="provider-logo codex-logo">C</div>
        <div><b>Codex · akun ChatGPT</b><span>{providers.codex.available ? providerStatusText(providers.codex) : 'CLI akan dipasang saat Anda memilih hubungkan.'}</span></div>
        <button className="primary-button" disabled={providers.codex.authenticated === true} onClick={() => void onConnectCodex().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Terminal login tidak dapat dibuka.'))}>{providers.codex.authenticated === true ? 'Login aktif' : providers.codex.available ? 'Hubungkan' : 'Pasang & hubungkan'}</button>
      </div>
      <div className="provider-refresh-row"><button className="secondary-button" onClick={() => void onRefreshProviders()} disabled={refreshingProviders}>{refreshingProviders ? <><span className="loading-ring small" /> Memeriksa…</> : <><Activity size={14} /> Periksa status login</>}</button><span>Codex dipilih otomatis saat login aktif.</span></div>
      {providerRefreshError && <div className="modal-error"><CircleAlert size={14} /> {providerRefreshError}</div>}
      {connectionMessage && <div className="connection-message"><CircleCheck size={14} /> {connectionMessage}</div>}
      <div className="settings-callout"><ShieldCheck size={15} /><span>Jendela terminal akan terbuka untuk login ChatGPT resmi melalui browser. Jika akun ChatGPT Anda memakai Google, pilih Google pada halaman login tersebut.</span></div>
      <div className="provider-settings-row hermes-connection">
        <div className="provider-logo hermes-logo">H</div>
        <div><b>Login Codex untuk Hermes</b><span>{providers.hermes.available ? 'Sesi OAuth terpisah dari Codex CLI. Login ulang di sini jika browser lokal berhenti dengan HTTP 401.' : 'Runtime Hermes belum ditemukan di perangkat.'}</span></div>
        <button className="secondary-button" disabled={!providers.hermes.available} onClick={() => void onConnectHermesCodex().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Login Hermes tidak dapat dibuka.'))}>Hubungkan ulang</button>
      </div>
      <div className="provider-settings-row hermes-connection">
        <div className="provider-logo hermes-logo">H</div>
        <div><b>Provider dan model lainnya</b><span>Atur daftar model langsung di pemilih resmi Hermes, termasuk model per akun yang sudah Anda hubungkan.</span></div>
        <button className="secondary-button" onClick={() => void onConnectHermes().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Pemilih model Hermes tidak dapat dibuka.'))}>{providers.hermes.available ? 'Atur provider' : 'Panduan Hermes'}</button>
      </div>
      <div className="provider-note"><strong>Cara paling ringkas:</strong> hubungkan Nous Portal sekali untuk memakai satu katalog multi-model. Portal adalah layanan berlangganan tersendiri, bukan pembuatan API key vendor.</div>
      <div className="provider-settings-row portal-connection">
        <div className="provider-logo portal-logo">N</div>
        <div><b>Satu akun · Nous Portal</b><span>{providers.hermes.available ? 'Satu OAuth untuk katalog model dan tools Portal. Perlu langganan Nous.' : 'Pasang runtime Hermes satu kali untuk menghubungkan akun Portal.'}</span></div>
        <button className="primary-button" onClick={() => void onConnectPortal().then(async (result) => { setConnectionMessage(result.message); if (result.started) await onPersist({ modelProvider:'nous' }) }).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Login Nous Portal tidak dapat dibuka.'))}>{providers.hermes.available ? 'Hubungkan akun' : 'Pasang runtime'}</button>
      </div>
      <div className="provider-settings-row provider-external-row">
        <div className="provider-logo claude-logo">✳</div>
        <div><b>Claude</b><span>Hermes mendukung Claude Pro/Max lewat sesi Claude Code atau API Anthropic. Claude Free tidak memberi akses API melalui jalur ini; Claude web tetap bisa dibuka.</span></div>
        <button className="secondary-button" onClick={() => void onOpenClaude()}>Buka Claude</button>
      </div>
      <div className="google-availability"><div><b>Gemini</b><span>Akses langsung melalui Google API key atau Vertex AI; model Gemini juga tersedia lewat Nous Portal bila ada di katalognya. Login Google saja tidak memberi akses API.</span></div><button className="text-button" onClick={() => void onOpenGoogleInfo()}>Pelajari</button></div>
    </section>
    </>}
    {tab==='Komputer' && <><section className="settings-card capability-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Ringkasan akses agent</b><p>Semua alat memakai izin lokal yang sama, tetapi tetap dipisah agar mudah diaudit.</p></div></div>
      <div className="capability-grid"><div><Globe2 size={15}/><span><b>Browser kerja</b><small>Profil login tersimpan per proyek</small></span></div><div><Monitor size={15}/><span><b>Remote desktop</b><small>CUA Driver + indikator kontrol</small></span></div><div><Network size={15}/><span><b>MCP tools</b><small>Aktif sesuai server yang dipilih</small></span></div><div><Terminal size={15}/><span><b>CLI</b><small>Codex/Hermes menjalankan tugas lokal</small></span></div></div>
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Terminal size={17} /></div><div><b>Sandbox tools Hermes</b><p>Docker mengisolasi terminal dan file tools. Browser serta kontrol desktop tetap berjalan pada perangkat.</p></div></div>
      <div className="mode-choice-row sandbox-choice-row">
        <button className={settings.sandbox === 'docker' ? 'mode-choice active' : 'mode-choice'} onClick={() => onPersist({ sandbox: 'docker' })}><ShieldCheck size={16} /><span><b>Docker</b><small>{docker.running ? `Aktif · ${docker.version}` : docker.available ? 'Terpasang · belum berjalan' : 'Belum terpasang'}</small></span>{settings.sandbox === 'docker' && <Check size={15} />}</button>
        <button className={settings.sandbox === 'local' ? 'mode-choice active' : 'mode-choice'} onClick={() => onPersist({ sandbox: 'local' })}><Terminal size={16} /><span><b>Perangkat</b><small>Gunakan konfigurasi Hermes lokal</small></span>{settings.sandbox === 'local' && <Check size={15} />}</button>
      </div>
      <div className="provider-refresh-row"><button className="secondary-button" onClick={() => void onOpenDocker().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Docker Desktop tidak dapat dibuka.'))}>{docker.running ? 'Docker aktif' : docker.available ? 'Jalankan Docker' : 'Unduh Docker'}</button><span>Mode Agent Hermes memerlukan Docker yang aktif saat opsi Docker dipilih.</span></div>
      {connectionMessage && <div className="connection-message">{connectionMessage}</div>}
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Monitor size={17} /></div><div><b>Browser dan kontrol desktop</b><p>Di mode Agent, Hermes dapat memakai browser dan membaca layar/menekan tombol melalui driver resmi. Kontrol desktop membutuhkan CUA Driver.</p></div></div>
      <div className="provider-settings-row"><div className="provider-logo hermes-logo"><Globe2 size={16} /></div><div><b>Browser lokal · Chromium</b><span>Profil terpisah dari Chrome pribadi. Pasang ulang jika browser lokal gagal dimulai.</span></div><button className="secondary-button" onClick={() => void onInstallBrowser().then((result) => setBrowserSetupMessage(result.message)).catch((error) => setBrowserSetupMessage(error instanceof Error ? error.message : 'Chromium lokal tidak dapat disiapkan.'))}>Siapkan browser</button></div>
      {browserSetupMessage && <div className="connection-message">{browserSetupMessage}</div>}
      <div className="provider-settings-row"><div className="provider-logo hermes-logo"><Monitor size={16} /></div><div><b>CUA Driver</b><span>Pasang sekali agar Hermes dapat melihat dan mengoperasikan aplikasi desktop saat sesi Agent aktif.</span></div><button className="secondary-button" onClick={() => void onInstallComputerUse().then((result) => setDeviceSetupMessage(result.message)).catch((error) => setDeviceSetupMessage(error instanceof Error ? error.message : 'Driver tidak dapat disiapkan.'))}>Siapkan kontrol desktop</button></div>
      {deviceSetupMessage && <div className="connection-message">{deviceSetupMessage}</div>}
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Power size={17} /></div><div><b>Berjalan di latar belakang</b><p>Jika jendela masuk tray, tugas yang sedang berjalan tetap aktif selama Windows dan laptop menyala.</p></div></div>
      <div className="provider-settings-row background-setting-row"><div><b>Mulai saat Windows masuk</b><span>Buka CikHarmes otomatis setelah Anda login ke Windows.</span></div><label className="toggle"><input type="checkbox" checked={settings.startAtLogin} onChange={() => onPersist({ startAtLogin: !settings.startAtLogin })} /><span /></label></div>
      <div className="provider-settings-row background-setting-row"><div><b>Tutup ke system tray</b><span>Tombol X menyembunyikan jendela; pilih Keluar di menu tray untuk benar-benar menghentikan agent.</span></div><label className="toggle"><input type="checkbox" checked={settings.closeToTray} onChange={() => onPersist({ closeToTray: !settings.closeToTray })} /><span /></label></div>
    </section>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon amber"><ShieldCheck size={17} /></div><div><b>Mode agent</b><p>Rencana menjaga file workspace tetap hanya-baca. Browser dan desktop tetap tersedia untuk tugas yang Anda minta.</p></div></div>
      <div className="mode-choice-row">
        <button className={settings.mode === 'plan' ? 'mode-choice active' : 'mode-choice'} onClick={() => onPersist({ mode: 'plan' })}><Search size={16} /><span><b>Rencana</b><small>Baca workspace; browser untuk tugas yang diminta</small></span>{settings.mode === 'plan' && <Check size={15} />}</button>
        <button className={settings.mode === 'agent' ? 'mode-choice active' : 'mode-choice'} onClick={() => onPersist({ mode: 'agent' })}><Bot size={16} /><span><b>Agent</b><small>Tools lokal dan browser</small></span>{settings.mode === 'agent' && <Check size={15} />}</button>
      </div>
    </section>
    </>}
    <div className="settings-version">CikHarmes Agent <span>v{__APP_VERSION__}</span></div>
  </div>
}

function AddMcpModal({ existingNames, onClose, onAdd }: { existingNames: string[]; onClose: () => void; onAdd: (server: HermesMcpServer) => Promise<void> }) {
  const [name, setName] = useState('')
  const [transport, setTransport] = useState<'stdio' | 'http'>('stdio')
  const [command, setCommand] = useState('npx')
  const [argsText, setArgsText] = useState('-y\n@modelcontextprotocol/server-filesystem\nC:\\Project-App')
  const [url, setUrl] = useState('')
  const [envText, setEnvText] = useState('{}')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async () => {
    setError('')
    if (saving) return
    if (!name.trim()) return setError('Nama server perlu diisi.')
    if (existingNames.some((existing) => existing.toLowerCase() === name.trim().toLowerCase())) return setError('Nama server sudah digunakan.')
    let env: Record<string,string> = {}
    try {
      const parsed = JSON.parse(envText || '{}')
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('object')
      if (Object.values(parsed).some((value) => typeof value !== 'string')) throw new Error('string')
      env = parsed
    } catch { return setError('Environment dan header harus berupa JSON object dengan nilai teks.') }
    if (transport === 'stdio' && !command.trim()) return setError('Perintah stdio perlu diisi.')
    let endpoint: URL | null = null
    if (transport === 'http') {
      try { endpoint = new URL(url.trim()) } catch { return setError('Masukkan URL MCP yang valid.') }
      const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])
      if (endpoint.protocol !== 'https:' && !(endpoint.protocol === 'http:' && localHosts.has(endpoint.hostname))) return setError('Gunakan HTTPS, atau endpoint HTTP lokal.')
    }
    const server: HermesMcpServer = {
      id: crypto.randomUUID(), name: name.trim(), enabled: false, transport,
      ...(transport === 'stdio' ? { command: command.trim(), args: argsText.split(/\r?\n/).map((argument) => argument.trim()).filter(Boolean), env } : { url: endpoint?.toString(), headers: env }),
    }
    setSaving(true)
    try { await onAdd(server) } catch (error) {
      setError(error instanceof Error ? error.message : 'Server MCP tidak dapat disimpan.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="mcp-modal">
    <div className="modal-header"><div><div className="modal-icon"><Network size={17} /></div><div><h2>Tambah server MCP</h2><p>Hubungkan tools ke ruang kerja lokal Anda.</p></div></div><button className="close-modal" onClick={onClose}><X size={17} /></button></div>
    <div className="modal-body"><label>Nama koneksi<input value={name} onChange={(event) => setName(event.target.value)} placeholder="contoh: filesystem" autoFocus /></label><div className="transport-tabs"><button className={transport === 'stdio' ? 'active' : ''} onClick={() => setTransport('stdio')}><Terminal size={14} /> Local stdio</button><button className={transport === 'http' ? 'active' : ''} onClick={() => setTransport('http')}><Globe2 size={14} /> Remote HTTP</button></div>
      {transport === 'stdio' ? <><label>Perintah<input value={command} onChange={(event) => setCommand(event.target.value)} placeholder="npx, uvx, atau executable" /></label><label>Argumen <small>satu baris per argumen</small><textarea value={argsText} onChange={(event) => setArgsText(event.target.value)} rows={4} /></label><label>Environment <small>JSON object; rahasia disimpan terenkripsi</small><textarea value={envText} onChange={(event) => setEnvText(event.target.value)} rows={3} spellCheck={false} /></label></> : <><label>URL MCP<input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://server.example/mcp" /></label><label>Header HTTP <small>JSON object; rahasia disimpan terenkripsi</small><textarea value={envText} onChange={(event) => setEnvText(event.target.value)} rows={3} spellCheck={false} /></label></>}
      <div className="modal-security"><ShieldCheck size={14} /><span>Perintah stdio menjalankan program lokal. Tambahkan hanya server yang Anda percayai.</span></div>{error && <div className="modal-error"><CircleAlert size={14} /> {error}</div>}
    </div><div className="modal-footer"><button className="secondary-button" onClick={onClose}>Batal</button><button className="primary-button" onClick={submit} disabled={saving}>{saving ? 'Menyimpan…' : <><Plus size={15} /> Tambahkan server</>}</button></div>
  </section></div>
}

export default App
