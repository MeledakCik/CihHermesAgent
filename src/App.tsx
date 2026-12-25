import { AccountSessions } from './AccountSessions'
import {RemotePreview} from './RemotePreview'
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, BookOpen, Bot, Check, ChevronDown,
  CircleAlert, CircleCheck, FolderOpen, Globe2, LogIn, LogOut, Mic, Monitor,
  MousePointer2, Network, Plus, Search, Settings2, ShieldCheck, UserRound,
  Volume2, X, BrainCircuit, Clock3, Terminal, Sparkles, Square, Power,
} from 'lucide-react'
import { supabase, supabaseConfigured } from './supabase'
import { useCikHarmesCloud } from './hooks/useCikHarmesCloud'
import './App.css'
import { Training } from './Training'
import { ProjectSync } from './ProjectSync'
import { DeleteCloud } from './DeleteCloud'
import { AppHealth, UpdateNotice } from './AppHealth'
import { MemorySettings } from './MemorySettings'
import { ScheduledJobs } from './ScheduledJobs'
import { Connections } from './Connections'
import { AppSelect, type SelectOption } from './AppSelect'
import { TokenUsage } from './TokenUsage'
import { UsagePage } from './UsagePage'
import { ModelSettings } from './ModelSettings'
import { PhoneSettings } from './PhoneSettings'
import { TerminalSettings } from './TerminalSettings'
import { GoogleAccount } from './GoogleAccount'
import { DepupAccount } from './DepupAccount'
import { TrainingInvite } from './Privacy'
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
import {Sidebar} from './Sidebar'
import {ChatLibrary} from './ChatLibrary'
import {BrainGraphPage} from './BrainGraph'
import {ConfirmHost,askConfirm} from './ConfirmDialog'
import {PlanView,Launchpad} from './PlanView'
import {recoveryDraft} from './recovery'
import {flushSync} from 'react-dom'
import {listen,setVoiceModel} from './voice'
import { PrivateSession, type SessionDraft } from './PrivateSession'

// The editor is loaded only when it is opened, so everyone else starts as fast as before.
const CodeEditor = lazy(() => import('./editor/CodeEditor'))

type Page = 'chat' | 'editor' | 'library' | 'usage' | 'brain' | 'skills' | 'mcp' | 'settings'
type ProviderKey = 'codex' | 'hermes' | 'copilot'
type ActivityKind = 'browser' | 'desktop' | 'terminal' | 'file' | 'agent'
type Message = HermesStoredMessage & { status?: string; activityKind?: ActivityKind;paused?:boolean;hint?:string;draft?:string }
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

// Text that was already on screen stays there when a run ends early.
function stopped(message:Message,reason:string):Message{
  const kept=(message.draft||'').trim()
  const base=interrupted({...message,draft:undefined,text:''},reason)
  return kept?{...base,error:false,text:kept+'\n\n---\n_Jawaban berhenti di sini. '+reason+' Ketik **lanjutkan** untuk meneruskan._'}:base
}

// The part of a run event that only changes the chat's messages, so a run in the background keeps its own copy up to date.
function applyRunEvent(list:Message[],event:HermesChatEvent):Message[]{
  const edit=(fn:(m:Message)=>Message)=>list.map(m=>m.id===event.id?fn(m):m)
  switch(event.type){
    case 'trace':return edit(m=>{const rows=m.trace||[];return {...m,trace:rows.some(r=>r.id===event.data.id)?rows.map(r=>r.id===event.data.id?event.data:r):[...rows,event.data].slice(-40)}})
    case 'phone-frame':return list
    case 'image':return edit(m=>({...m,images:[...(m.images||[]).filter(i=>i.file!==event.data.file),event.data].slice(-6)}))
    case 'plan':return edit(m=>({...m,plan:event.data.rows,paused:event.data.paused,hint:event.data.hint,partial:event.data.partial}))
    case 'provider':return edit(m=>({...m,provider:event.text}))
    case 'output':return edit(m=>({...m,outputs:[...new Set([...(m.outputs||[]),event.text])].slice(0,24)}))
    case 'status':return edit(m=>({...m,status:event.text,activityKind:undefined}))
    case 'activity':return edit(m=>{const steps=m.steps||[];return {...m,status:event.text,activityKind:event.activityKind,steps:steps.at(-1)===event.text?steps:[...steps,event.text].slice(-10)}})
    case 'draft':return edit(m=>({...m,draft:event.text}))
    case 'chunk':return edit(m=>({...m,status:'',activityKind:undefined,partial:undefined,draft:undefined,text:m.text+event.text}))
    case 'done':return edit(m=>({...m,trace:settleTrace(m.trace),status:'',activityKind:undefined,draft:undefined}))
    case 'error':return edit(m=>stopped(m,formatProviderError(event.text)))
    default:return list
  }
}
type BackgroundRun={session:string;workspacePath:string;messages:Message[];operation?:LocalOperation;timer?:number}

const providerOrder: ProviderKey[] = ['codex', 'copilot', 'hermes']
const providerLabels: Record<ProviderKey, string> = { codex: 'Codex CLI', copilot: 'GitHub Copilot', hermes: 'Hermes Agent' }
const accessModes = [
  { value:'plan', label:'Rencana', description:'Baca proyek dan susun langkah.' },
  { value:'agent', label:'Agent', description:'Tinjau izin sebelum tindakan di perangkat.' },
  { value:'full', label:'Akses penuh', description:'Otomatis untuk tugas lokal rutin di proyek ini. Aksi sensitif tetap ditanyakan.' },
] as const
const accessIcons = {plan:Search,agent:Bot,full:ShieldCheck}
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

function WorkStatus({message,waiting,onStop}:{message:Message;waiting:boolean;onStop:()=>void}) {
  const {status,activityKind:kind,steps=[]}=message
  const remote=!!kind&&['browser','desktop','terminal'].includes(kind)
  const active=message.plan?.find(row=>row.state==='active')
  const current=waiting?'Menunggu izinmu di Cik Hermes':active?.label||status
  if(!current||message.paused)return null
  // The plan already shows individual actions. Keep the last measured observation
  // next to the current step, even when a permission card or the plan is folded.
  const observed=steps.slice().reverse().find(s=>/ (?:terbaca|terdeteksi di HP|terdeteksi di menu Mulai)$/.test(s))
  return <div className="work-now">
    <div className={remote?'live-remote-card':''}>
      <AgentActivity status={current} kind={kind}/>
      {remote&&<button type="button" className="stop-live" onClick={onStop}><Square size={10} fill="currentColor"/>Hentikan</button>}
    </div>
    {observed&&observed!==current&&<small className="work-observation">{observed}</small>}
  </div>
}

function redactCredentialText(text: string) {
  return text
    .replace(/(\b(?:password|passwd|pwd|pw|sandi|kata\s+sandi)\b\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[disamarkan]')
    .replace(/(\b(?:username|user\s*name|nim|akun|login)\s+)[^\s,;]+(?=\s*[,;]|\s+(?:password|passwd|pwd|pw|sandi)\b)/gi, '$1[disamarkan]')
}

const sameFolder = (a: string, b: string) => a?.replace(/[\\/]+$/, '').toLowerCase() === b?.replace(/[\\/]+$/, '').toLowerCase()
// Runs report files as full paths or as paths inside the project. The editor only opens what lies in the project.
function projectFile(folder: string, file: string) {
  const root = folder.replace(/\\/g, '/').replace(/\/+$/, '') + '/', name = file.replace(/\\/g, '/')
  if (name.toLowerCase().startsWith(root.toLowerCase())) return name.slice(root.length)
  return /^(?:[a-z]:|\/|\.\.)/i.test(name) ? '' : name.replace(/^\.\//, '')
}
const folderLabel = (folder: string) => folder.split(/[\\/]/).filter(Boolean).at(-1) || folder

function IconButton({ label, onClick, children, className = '' }: { label: string; onClick: () => void; children: React.ReactNode; className?: string }) {
  return <button className={`icon-button ${className}`} aria-label={label} title={label} onClick={onClick}>{children}</button>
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
  // The error box shows plain text, so bold marks become quotes instead of showing as **.
  if (!match) return message.replace(/\*\*([^*\n]+)\*\*/g, '“$1”')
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

function ProgressPanel({messages,active,onClose,onStop,onFile}:{messages:Message[];active:string|null;onClose:()=>void;onStop:()=>void;onFile:(file:string)=>void}) {
  const taskIndex = messages.findLastIndex(message=>message.role==='user')
  const last = messages.slice(taskIndex<0 ? 0 : taskIndex+1).findLast(message=>message.role==='assistant')
  const task = messages[taskIndex]
  const steps = last?.steps || []
  const completedSteps = last?.plan?.filter(s=>s.state==='done').length??steps.length
  const stateLabel = active ? last?.paused?'Jeda diminta':'Sedang berjalan' : last?.error ? 'Perlu ditinjau' : last?.plan?.some(s=>s.state==='stopped')?'Dihentikan':last?.plan?.every(s=>s.state==='pending')?'Rencana siap':last?.text ? 'Selesai' : 'Menunggu jawaban'
  return <aside className="progress-panel" aria-label="Progres tugas">
    <header><div className="progress-heading-icon"><Activity size={15}/></div><div><strong>Progres</strong><small>Ringkasan tugas</small></div><IconButton label="Tutup progres" onClick={onClose}><X size={15}/></IconButton></header>
    {task ? <>
      {active&&<RemotePreview key={active} id={active} onStop={onStop} panel/>}
      <section className="progress-summary-card"><div className={`progress-orb ${active ? 'running' : last?.error ? 'review' : last?.text ? 'done' : ''}`}><span>{active ? '...' : last?.error ? '!' : last?.text ? '✓' : '—'}</span></div><div><p className="progress-state">{stateLabel}</p><h3>{task.text.slice(0,140)}</h3></div></section>
      <section className="progress-metrics"><div><b>{completedSteps}</b><span>Langkah tercatat</span></div><div><b>{last?.outputs?.length || 0}</b><span>File terubah</span></div></section>
      {last?.plan?.length?<PlanView rows={last.plan} running={!!active} paused={last.paused}/>:steps.length > 0 && <section className="progress-timeline"><b>Aktivitas terakhir</b><ol>{steps.slice(-6).map((step,i)=><li key={i}><span>{i+1}</span><p>{step}</p></li>)}</ol></section>}
      {last?.status && <section className="progress-current"><b>Sedang dikerjakan</b><p role="status">{last.status}</p></section>}
      {(last?.error||last?.plan?.some(step=>step.state==='stopped'))&&<section className="progress-checkpoint"><b>Checkpoint aman</b><p>Periksa hasil di aplikasi tujuan sebelum mengulang. Langkah yang terputus tidak dijalankan ulang saat chat dibuka.</p></section>}
      {last?.text && <section className="progress-result"><b>Hasil terakhir</b><p>{toSpeechText(last.text).slice(0,380)}</p></section>}
      {Boolean(last?.outputs?.length) && <section className="progress-files"><b>File yang diubah</b>{last?.outputs?.map(file=><p key={file}><button type="button" className="file-link" title="Buka di editor" onClick={()=>onFile(file)}><code>{file}</code></button></p>)}</section>}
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
  const [scheduleShortcut,showSchedule] = useState(0)
  useEffect(()=>{if(page!=='settings')showTraining(false)},[page])
  const [revealPage,revealPanel]=useState<PanelRequest>({view:'web'})
  const [panelOpen,setPanelOpen] = useState(false)
  const [progressOpen, setProgressOpen] = useState(false)
  const [editorChat, setEditorChat] = useState(true)
  // Next to the file list and the chat, the sidebar only fits on a wide window. Its button still brings it back.
  const [editorSidebar, setEditorSidebar] = useState(() => window.innerWidth >= 1400)
  const [editorFile, setEditorFile] = useState<{path:string;line?:number;at:number}>()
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
  // Runs keep going when you open another chat or page. Each one is kept here, keyed by its answer's id, until it ends.
  const background = useRef(new Map<string,BackgroundRun>())
  const [,setBackgroundTick] = useState(0)
  const saveBackground = (id:string,run:BackgroundRun,final=false) => {
    window.clearTimeout(run.timer)
    const write = () => void window.hermes.saveConversation({id:run.session,workspacePath:run.workspacePath,messages:run.messages})
      .then(summary => setConversations(current => [summary, ...current.filter(item => item.id !== summary.id)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 1000)))
      .catch(() => {})
    if (final) { background.current.delete(id); setBackgroundTick(t => t + 1); write() }
    else run.timer = window.setTimeout(write, 1200)
  }

  const settings = boot?.settings as HermesSettings
  const skills = boot?.skills ?? []
  const enabledServers = settings?.mcpServers.filter((server) => server.enabled) ?? []
  const autoProviderKey = boot
    ? providerOrder.find((key) => boot.providers[key].available && boot.providers[key].authenticated === true)
      || providerOrder.find((key) => boot.providers[key].available && boot.providers[key].authenticated === null)
    : undefined
  const effectiveProviderKey: ProviderKey | undefined = settings?.provider === 'auto' ? autoProviderKey : settings?.provider
  const effectiveProviderStatus = effectiveProviderKey && boot ? boot.providers[effectiveProviderKey] : undefined
  const providerName = settings?.provider === 'auto' ? 'cik-' + (settings.cikMode || 'flash') + '-v1' : effectiveProviderKey ? providerLabels[effectiveProviderKey] : 'Belum terhubung'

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
      await window.flushEditor?.()
      for (const run of background.current.values()) {
        await window.hermes.saveConversation({id:run.session,workspacePath:run.workspacePath,messages:run.messages.map((message,index,all)=>message.role==='assistant'&&index===all.length-1?interrupted(message,'Tugas terputus sebelum jawaban selesai karena aplikasi ditutup. Periksa hasil sebelum melanjutkan.'):message)}).catch(()=>{})
      }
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
        .then((summary) => setConversations((current) => [summary, ...current.filter((item) => item.id !== summary.id)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 1000)))
        .catch((error) => setAppError(error instanceof Error ? error.message : 'Percakapan belum tersimpan.'))
    }
    if (!activeChatRef.current) { save(); return }
    const timer = window.setTimeout(save, 350)
    return () => window.clearTimeout(timer)
  }, [conversationWorkspace, currentSessionId, messages])

  // A question from the mini bar runs as a normal chat here. Its answer goes back to the mini bar too.
  const quickRef = useRef<{ask:string;chat:string;text:string}|null>(null)
  const quickFresh = useRef('')
  const [quickPrompt,setQuickPrompt]=useState<{id:string;text:string}|null>(null)
  useEffect(() => window.hermes.onQuickAsk(request => setQuickPrompt(request)), [])
  // A scheduled task's answer is saved as a chat. Its notification opens that chat, or the list when it failed.
  const openScheduled = useRef<(value:{conversation:string;job:string})=>void>(()=>{})
  openScheduled.current = value => {
    if (value.conversation) void window.hermes.listConversations().then(list => { setConversations(list); void openConversation(value.conversation) })
    else { showSchedule(Date.now()); setPage('settings') }
  }
  useEffect(() => window.hermes.onScheduleOpen(value => openScheduled.current(value)), [])
  useEffect(() => window.hermes.onScheduleChanged(() => void window.hermes.listConversations().then(setConversations).catch(() => {})), [])
  // The mini bar and the wake word ask this window to listen, because the microphone permission lives here.
  // The more accurate speech model is used as soon as it is on this PC.
  useEffect(() => {
    void window.hermes.voiceState().then(state => setVoiceModel(state.recognizer)).catch(() => {})
    return window.hermes.onVoice(event => { if (event.type === 'state') setVoiceModel(event.state.recognizer) })
  }, [])
  useEffect(() => window.hermes.onVoice(event => {
    if (event.type !== 'listen') return
    const session = listen(undefined, stage => { if (stage === 'thinking') void window.hermes.voiceResult(event.id, 'thinking', '') })
    session.result.then(text => window.hermes.voiceResult(event.id, 'heard', text), error => window.hermes.voiceResult(event.id, 'error', error instanceof Error ? error.message : ''))
  }), [])
  useEffect(() => {
    if (!quickPrompt || !boot) return
    const {id,text}=quickPrompt
    const handOff=(message:string)=>{setQuickPrompt(null);void window.hermes.quickReply(id,'open',message)}
    if (activeChat || privateDraft || dispatching.current) return handOff('Cik Hermes masih mengerjakan tugas lain. Lihat di jendela utama.')
    if (messages.length) {
      if (quickFresh.current === id) return
      quickFresh.current = id
      void newChat().then(ok => { if (!ok) handOff('Chat yang terbuka belum bisa ditutup. Lanjutkan di jendela Cik Hermes.') })
      return
    }
    setQuickPrompt(null)
    void window.hermes.quickReply(id,'working','Sedang berpikir…')
    void send(false,undefined,text,chat=>{quickRef.current={ask:id,chat,text:''}}).then(sent=>{
      if(!sent&&quickRef.current?.ask!==id)void window.hermes.quickReply(id,'open','Lanjutkan di jendela Cik Hermes.')
    })
  // send and newChat change every render. The effect reruns on the state they read, so it always gets the current ones.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickPrompt,boot,messages,activeChat,privateDraft])

  useEffect(() => window.hermes.onChatEvent((event: HermesChatEvent) => {
    const quick=quickRef.current
    if(quick&&event.id===quick.chat){
      if(event.type==='chunk')quick.text+=event.text
      else if((event.type==='activity'||event.type==='status')&&event.text)void window.hermes.quickReply(quick.ask,'working',event.text)
      else if(event.type==='operation'&&event.data.token)void window.hermes.quickReply(quick.ask,'attention','Cik Hermes butuh persetujuanmu di jendela utama.')
      else if(event.type==='done'){quickRef.current=null;void window.hermes.quickReply(quick.ask,'answer',quick.text.trim()||'Selesai.')}
      else if(event.type==='error'){quickRef.current=null;void window.hermes.quickReply(quick.ask,'error',formatProviderError(event.text))}
    }
    if(event.type==='briefs'){
      // Briefs the agent never got to read come back as follow-ups sent after the run.
      const session=event.id===activeChatRef.current?chatToSave.current?.id:background.current.get(event.id)?.session
      if(session)setQueued(q=>[...q,...event.data.map(text=>({id:crypto.randomUUID(),session,text}))])
      return
    }
    if(event.type==='phone-frame')return
    const run = event.id !== activeChatRef.current ? background.current.get(event.id) : undefined
    if (run) {
      if (event.type === 'operation') {
        const {clear,append,...data} = event.data
        const previous = run.operation
        run.operation = clear ? undefined : data.kind && data.title ? {id:event.id,kind:data.kind,title:data.title,info:data.info||'',...data} : previous ? {...previous,...data,...(append?{log:((previous.log||'')+append).slice(-24000)}:{})} : undefined
        setBackgroundTick(t => t + 1)
        return
      }
      run.messages = applyRunEvent(run.messages, event)
      saveBackground(event.id, run, event.type === 'done' || event.type === 'error')
      return
    }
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
    if(event.type==='image'){const picture=event.data;setMessages(current=>current.map(message=>message.id===event.id?{...message,images:[...(message.images||[]).filter(i=>i.file!==picture.file),picture].slice(-6)}:message));return}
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
    } else if (event.type === 'draft') {
      setMessages(current => current.map(message => message.id === event.id ? {...message, draft:event.text} : message))
    } else if (event.type === 'chunk') {
      if(event.text)keepFile(undefined)
      setMessages((current) => current.map((message) => message.id === event.id ? { ...message, status: '', activityKind: undefined, partial:undefined, draft:undefined, text: message.text + event.text } : message))
    } else if (event.type === 'done') {
      activeChatRef.current = null
      setActiveChat(null)
      setMessages((current) => current.map((message) => message.id === event.id ? { ...message, trace:settleTrace(message.trace),status: '', activityKind: undefined, draft:undefined } : message))
    } else if (event.type === 'error') {
      setOperation(old=>old?.token?undefined:old?.kind==='terminal'&&old.info.startsWith('Menjalankan')?{...old,info:'Terputus'}:old)
      activeChatRef.current = null
      setActiveChat(null)
      setMessages((current) => current.map((message) => message.id === event.id ? stopped(message,formatProviderError(event.text)) : message))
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
        patch={provider:id==="default"?"auto":id==="codex"?"codex":id==="copilot"?"copilot":"hermes",codexModel:"",hermesProvider:"default",modelId:"",localModel:"",hermesModel:"",thinking:"",...patch}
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

  const send = async (retry=false,attachment?:StudioAttachment,text?:string,onStart?:(id:string)=>void) => {
    const previous=messages.at(-2)
    if(retry&&(!messages.at(-1)?.error||previous?.role!=='user'||messages.at(-1)?.outputs?.length||(!previous.hasAttachment&&messages.at(-1)?.steps?.length)||messages.at(-1)?.plan?.length))return
    if(retry&&previous?.hasAttachment){
      attachment=retryFile?.id===previous.id?retryFile.file:undefined
      if(!attachment){setAppError('Lampirkan kembali file untuk mencoba ulang.');return}
    }
    const prompt = retry?previous?.text.trim():(text??draft).trim()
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
        if (await beginPrivate(intent.action, intent.site || '', kind) && !retry && text===undefined) setDraft('')
        return
      }
    } catch { setAppError('Pemeriksaan sesi privat gagal. Coba kirim kembali.'); return }
    finally { dispatching.current = false }
    // The agent reads files from disk, so what is typed in the editor is saved first.
    if (page === 'editor') await window.saveEditor?.(boot.settings.workspacePath).catch(() => 0)
    const id = crypto.randomUUID()
    const providerAtSend = boot.settings.provider === 'auto'
      ? 'cik-' + (boot.settings.cikMode || 'flash') + '-v1'
      : effectiveProviderKey === 'hermes'
        ? hermesModelLabels[boot.settings.hermesProvider]
        : effectiveProviderKey ? providerLabels[effectiveProviderKey] : 'Auto provider'
    // Notes, calendar and mail answers stay on this laptop: they never become context for a model.
    const onlyHere = new Set(['Catatan lokal', 'Google', 'Rutinitas', 'Aplikasi perangkat'])
    const conversationHistory = context
      .filter((message,index) => !message.error && message.text.trim()&&!onlyHere.has(message.provider||'')&&!(message.role==='user'&&onlyHere.has(context[index+1]?.provider||''))&&!message.hasAttachment&&!(message.role==='assistant'&&context[index-1]?.hasAttachment))
      .slice(-96)
      .map(({ role, text, provider },i,turns) => role==='assistant' && /^(Web lokal|Tool proyek|Evaluasi lokal|Antrean|Catatan lokal)$/.test(provider||'')
        ? {role,provider,text:provider==='Web lokal'?'Halaman diperiksa secara lokal.':'Pemeriksaan lokal selesai.'}
        : { role, text: role==='assistant' && i<turns.length-2 && /^(?:Tool lokal|Tool tersimpan|Kontrol lokal)$/.test(provider||'') ? text.split('\n').filter(line=>line.startsWith('**')).join(' ').slice(0,240)||'Tugas lokal selesai.' : text })
    if(!retry&&text===undefined)setDraft('')
    const reply:Message={id,role:'assistant',text:'',status:'Menyiapkan agent…',provider:providerAtSend}
    const question:Message={id:crypto.randomUUID(),role:'user',text:displayPrompt,...(attachment?{hasAttachment:true}:{}),...(splitChat?{previousChat:currentSessionId}:{})}
    if(!retry)keepFile(attachment?{id:question.id,file:attachment}:undefined)
    const chatId=splitChat?crypto.randomUUID():currentSessionId
    if(splitChat)setCurrentSessionId(chatId)
    setMessages(current=>retry?[...current.slice(0,-1),reply]:splitChat?[question,reply]:[...current,question,reply])
    activeChatRef.current = id
    onStart?.(id)
    setOperation(undefined)
    setActiveChat(id)
    try {
      await window.hermes.startChat({
        id,
        chatId,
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

  // Follow-up briefs typed while a task runs wait here and go out, in order, as soon as that chat is free again.
  const [queued,setQueued]=useState<{id:string;session:string;text:string}[]>([])
  useEffect(()=>{
    if(activeChat||privateDraft||dispatching.current||!currentSessionId)return
    const next=queued.find(q=>q.session===currentSessionId)
    if(!next)return
    setQueued(q=>q.filter(x=>x.id!==next.id))
    void send(false,undefined,next.text)
  // send changes every render; this runs on the state it reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[activeChat,queued,currentSessionId,privateDraft])
  const cancel = async () => {
    setOperation(undefined)
    // Stop means stop: waiting briefs return to the composer instead of starting a new task.
    const waiting=queued.filter(q=>q.session===currentSessionId)
    if(waiting.length){
      setQueued(q=>q.filter(x=>x.session!==currentSessionId))
      setDraft([...waiting.map(q=>q.text),draft].filter(t=>t.trim()).join('\n\n'))
    }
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
      const id = activeChatRef.current
      if (id && chatToSave.current) {
        background.current.set(id, {session:chatToSave.current.id, workspacePath:chatToSave.current.workspacePath, messages:chatToSave.current.messages, operation:operation?.id===id?operation:undefined})
        activeChatRef.current = null
        setActiveChat(null)
        setOperation(undefined)
        setBackgroundTick(t => t + 1)
      }
      if(activeChatRef.current)return false
      if(chatToSave.current){
        const summary = await window.hermes.saveConversation(chatToSave.current)
        setConversations((current) => [summary, ...current.filter((item) => item.id !== summary.id)].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 1000))
      }
      return !activeChatRef.current
    } catch (error) {
      setAppError(error instanceof Error ? error.message : 'Percakapan belum tersimpan.')
      return false
    }
  }

  const newChat = async () => {
    if(!await leaveChat())return false
    setPage('chat')
    swapDraft()
    setCurrentSessionId(crypto.randomUUID())
    setMessages([])
    return true
  }

  const openConversation = async (id: string) => {
    if(id===currentSessionId){setPage('chat');return}
    if(!await leaveChat())return
    try {
      // A chat still running in the background comes back with its live progress and any question it is waiting on.
      const live = [...background.current.entries()].find(([,run]) => run.session === id)
      if (live) {
        const [runId, run] = live
        window.clearTimeout(run.timer)
        background.current.delete(runId)
        swapDraft(id)
        setCurrentSessionId(id)
        setMessages(run.messages)
        activeChatRef.current = runId
        setActiveChat(runId)
        setOperation(run.operation)
        setBackgroundTick(t => t + 1)
        setPage('chat')
        return
      }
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
    const chat = conversations.find(item => item.id === id)
    if (!await askConfirm({title:'Hapus chat ini?',text:(chat?.title?'“'+chat.title.slice(0,80)+'” ':'')+'akan dihapus dari perangkat ini dan tidak bisa dikembalikan.',confirm:'Hapus',danger:true})) return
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
    editor: ['Editor kode', 'Ubah file proyek bersama Cik Hermes'],
    chat: ['Ruang kerja', 'Percakapan dengan konteks skill dan MCP pilihan Anda'],
    library: ['Semua chat', 'Setiap chat yang tersimpan di perangkat ini'],
    usage: ['Pemakaian token', 'Token yang terpakai minggu ini'],
    brain: ['Otak Cik Hermes', 'Semua bagian Cik Hermes dan hubungannya'],
    skills: ['Pustaka skill', `${skills.length} skill terdeteksi dari folder plugin`],
    mcp: ['Koneksi MCP', 'Kelola tools dan sumber data yang boleh dipakai agent'],
    settings: ['Pengaturan', 'Akun, model, folder proyek, dan izin komputer'],
  } satisfies Record<Page, [string, string]>)[page], [page, skills.length])

  const openTerminal=()=>{setPage(current=>current==='editor'?current:'chat');setProgressOpen(false);setPanelOpen(true);revealPanel({view:'terminal'})}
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
  const openAnywhere = async (chat: HermesConversation) => {
    if (!sameFolder(chat.workspacePath, settings.workspacePath) && !(await leaveChat() && await persist({ workspacePath: chat.workspacePath }))) return
    await openConversation(chat.id)
  }
  const projectChats = conversations.filter(row => sameFolder(row.workspacePath, settings.workspacePath))
  const previousChat=projectChats.find(row=>row.id===messages[0]?.previousChat)
  const projects = Array.from(new Set([settings.workspacePath, ...(settings.projectFolders || []), ...conversations.map(row => row.workspacePath)].filter(Boolean)))
  const addProject = async () => {
    try { const folder = await window.hermes.chooseFolder(); if (folder && await persist({workspacePath:folder})) setPage('chat') }
    catch { setAppError('Folder proyek belum dapat dibuka.') }
  }
  const openEditor = (file?: string) => {
    const path = file && projectFile(settings.workspacePath, file)
    if (file && !path) { setAppError('File ini ada di luar folder proyek, jadi tidak dibuka di editor.'); return }
    setProgressOpen(false);setPanelOpen(false);setPage('editor')
    setEditorFile(path ? {path,at:Date.now()} : undefined)
  }
  const folded = page === 'editor' ? !editorSidebar : ui.compact
  // The simple view has no way back from these pages in its sidebar, so leaving the full view returns to the chat.
  const switchMode = (next: boolean) => {
    if (!next) { setProgressOpen(false); if (page === 'skills' || page === 'mcp' || page === 'editor') setPage('chat') }
    ui.changeMode(next)
  }
  const openBrowser = () => {setPage('chat');setProgressOpen(false);setPanelOpen(true);revealPanel({view:'web'})}

  return (
    <div className={'app-shell'+(folded?' folded':'')}>
      <ConfirmHost/>
      {ui.tab&&!privateDraft&&!operation&&<Studio key={settings.workspacePath} ui={ui} folder={folderLabel(settings.workspacePath)} chats={projectChats} onSelect={id=>void openConversation(id)} actions={[()=>void newChat(),openTerminal,openBrowser,()=>{showTraining(true);setPage('settings')},()=>{if(!activeChat)void addProject()},()=>setPage('brain')]}/>} 
      {notice&&!ui.tab&&!privateDraft&&!operation&&<button type="button" className="queue-notice" onClick={()=>{notifyQueue('');ui.open('Antrean')}}><span role="status">{notice}</span> · Lihat antrean</button>}
      <Sidebar mark={<AppMark/>} page={page} onPage={setPage} onNewChat={newChat} onSearch={()=>ui.open('Perintah')} onBrowser={openBrowser} onTerminal={openTerminal} onEditor={()=>openEditor()}
        onPrivate={()=>void beginPrivate()} onAddProject={()=>void addProject()} onSwitchProject={async folder=>await leaveChat()&&persist({workspacePath:folder})}
        onOpenChat={openConversation} onDeleteChat={id=>void removeConversation(id)} projects={projects} folder={settings.workspacePath} conversations={conversations}
        currentChat={currentSessionId||""} busy={!!activeChat} running={[...(activeChat&&currentSessionId?[currentSessionId]:[]),...[...background.current.values()].map(run=>run.session)]} waiting={[...background.current.values()].filter(run=>run.operation?.token).map(run=>run.session)} locked={!!privateDraft||!!operation} advanced={ui.advanced} onAdvanced={switchMode} skills={skills.length} servers={enabledServers.length}
        model={{name:providerName,online:effectiveProviderStatus?.authenticated===true,line:settings?.provider === 'auto' ? (autoProviderKey || Object.values(settings.apiKeys || {}).some(Boolean) ? 'Model bawaan · memilih model tersambung' : 'Hubungkan satu model dulu') : effectiveProviderStatus ? providerStatusText(effectiveProviderStatus) : 'Pasang CLI provider dulu'}}>
        <UpdateNotice/>
      </Sidebar>

      <main className={`main-area ${page === 'chat' || page === 'editor' ? 'chat-main' : page === 'library' || page === 'usage' ? 'library-main' : page === 'brain' ? 'brain-main' : ''}`}>
        <header className="topbar">
          <div className="breadcrumbs"><IconButton label={folded?'Tampilkan sidebar':'Sembunyikan sidebar'} onClick={()=>page==='editor'?setEditorSidebar(folded):ui.toggle()}><PanelLeft size={17}/></IconButton><FolderOpen size={15}/><b>{folderLabel(settings.workspacePath)}</b><span className="crumb-sep">/</span><span>{page === 'chat' ? 'Chat' : title[0]}</span></div>
          <div className="topbar-actions">
            {ui.advanced && <IconButton label="Antrean" onClick={()=>ui.open('Antrean')}><ListChecks size={18}/></IconButton>}
            {page === 'chat' && (ui.advanced || progressOpen) && <button className="secondary-button" aria-expanded={progressOpen} onClick={()=>{setPanelOpen(false);setProgressOpen(!progressOpen)}}><Activity size={14}/> Progres</button>}
            <button className="secondary-button" disabled={Boolean(activeChat || privateDraft)} onClick={() => void beginPrivate()}><ShieldCheck size={14}/> Sesi privat</button>
            {page === 'chat' && <button className="dock-toggle" aria-label="Panel kerja" title="Panel kerja" aria-expanded={panelOpen} onClick={()=>panelOpen?setPanelOpen(false):openBrowser()}><PanelRight size={17}/></button>}
            <IconButton label="Buka pengaturan" onClick={() => setPage('settings')}><Settings2 size={17} /></IconButton>
          </div>
        </header>

        {page === 'library' && <ChatLibrary conversations={conversations} folder={settings.workspacePath} currentChat={currentSessionId||''}
          running={[...(activeChat&&currentSessionId?[currentSessionId]:[]),...[...background.current.values()].map(run=>run.session)]}
          onOpen={chat=>void openAnywhere(chat)}
          onDelete={id=>void removeConversation(id)} onNewChat={()=>void newChat()}/>}
        {page === 'usage' && <UsagePage conversations={conversations} weeklyTokens={settings.weeklyTokens} onWeekly={weeklyTokens=>persist({weeklyTokens})} onOpen={chat=>void openAnywhere(chat)}/>}
        {page === 'brain' && <BrainGraphPage folder={settings.workspacePath}/>}
        {page !== 'chat' && page !== 'editor' && page !== 'library' && page !== 'usage' && page !== 'brain' && <div className="page-heading">
          <div><div className="eyebrow">KONFIGURASI RUANG KERJA</div><h1>{title[0]}</h1><p>{title[1]}</p></div>
        </div>}

        {(page === 'chat' || page === 'editor') && <div className={'task-stage'+(page==='editor'?' editing'+(editorChat?'':' no-chat'):'')}>{page === 'editor' && <Suspense fallback={<p className="editor-loading" role="status">Membuka editor…</p>}><CodeEditor key={settings.workspacePath} folder={settings.workspacePath} name={folderLabel(settings.workspacePath)} request={editorFile} busy={Boolean(activeChat)} chat={editorChat&&!panelOpen} onChat={()=>{if(panelOpen){setPanelOpen(false);setEditorChat(true)}else setEditorChat(!editorChat)}} onTerminal={openTerminal} onDraft={text=>{setPanelOpen(false);setEditorChat(true);setDraft(text);window.setTimeout(()=>{const el=document.querySelector<HTMLTextAreaElement>('.composer-wrap textarea');el?.focus();el?.setSelectionRange(text.length,text.length)},60)}}/></Suspense>}<ChatPage
          advanced={ui.advanced}
          onFile={openEditor}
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
          queued={queued.filter(q=>q.session===currentSessionId)}
          onQueue={text=>{if(!currentSessionId)return;const session=currentSessionId,run=activeChatRef.current;setDraft('')
            // A brief typed while an agent works goes to it between steps; if it cannot take it, it waits for the end.
            void (run?window.hermes.steerChat(run,text):Promise.resolve(false)).catch(()=>false).then(taken=>{
              if(taken)setMessages(current=>[...current,{id:crypto.randomUUID(),role:'user',text}])
              else setQueued(q=>[...q,{id:crypto.randomUUID(),session,text}])})}}
          onUnqueue={id=>setQueued(q=>q.filter(x=>x.id!==id))}
          progressOpen={progressOpen}
          onCancel={cancel}
          onPage={setPage}
          onPersist={persist}
        />{panelOpen && !privateDraft && <WorkspacePanel advanced={ui.advanced} covered={!!ui.tab&&!operation} reveal={revealPage} path={settings.workspacePath} key={settings.workspacePath} folder={folderLabel(settings.workspacePath)} onClose={()=>setPanelOpen(false)} onTraining={()=>{showTraining(true);setPage('settings')}}/>}{progressOpen && <ProgressPanel onFile={openEditor} messages={messages} active={activeChat} onStop={cancel} onClose={()=>setProgressOpen(false)}/>}</div>}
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
        {page === 'settings' && <SettingsPage advanced={ui.advanced} changeMode={switchMode} initialTraining={trainingShortcut} initialSchedule={scheduleShortcut} settings={settings} providers={boot.providers} docker={boot.docker} usage={boot.usage} codexModels={boot.codexModels} modelCatalog={boot.modelCatalog} localModels={boot.localModels} onPersist={persist} onChooseFolder={window.hermes.chooseFolder} onRefreshProviders={refreshProviders} refreshingProviders={refreshingProviders} providerRefreshError={providerRefreshError} onConnectCodex={window.hermes.connectCodex} onConnectHermes={window.hermes.connectHermes} onConnectHermesCodex={window.hermes.connectHermesCodex} onConnectPortal={window.hermes.connectPortal} onOpenDocker={window.hermes.openDockerDesktop} onInstallComputerUse={window.hermes.installComputerUse} onInstallBrowser={window.hermes.installBrowser} onOpenClaude={window.hermes.openClaudeWeb} onOpenGoogleInfo={window.hermes.openGoogleInfo} workspaceMemory={workspaceMemory} onMemoryChange={setWorkspaceMemory} onSaveMemory={saveWorkspaceMemory} memorySaving={memorySaving} memoryNotice={memoryNotice} />}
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
  advanced: boolean
  progressOpen: boolean
  onFile:(file:string)=>void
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
  queued:{id:string;text:string}[]
  onQueue:(text:string)=>void
  onUnqueue:(id:string)=>void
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
  const [voiceMissing, setVoiceMissing] = useState(false)
  const recognitionRef = useRef<{ stop: () => void } | null>(null)
  const draftRef = useRef(draft)
  useEffect(() => { draftRef.current = draft }, [draft])

  useEffect(() => () => {
    recognitionRef.current?.stop()
    void window.hermes.voiceStop()
  }, [])

  useEffect(()=>{
    const stop=(e:KeyboardEvent)=>{if(e.key==='Escape'){void window.hermes.voiceStop();recognitionRef.current?.stop()}}
    document.addEventListener('keydown',stop)
    return ()=>document.removeEventListener('keydown',stop)
  },[])
  // The microphone offers the model itself, so nobody has to look for it in settings.
  const downloadVoice = async () => {
    setVoiceMissing(false)
    setVoiceNotice('Mengunduh model pengenal ucapan…')
    const off = window.hermes.onVoice(event => { if (event.type === 'state' && event.state.model === 'downloading') setVoiceNotice('Mengunduh model pengenal ucapan… ' + Math.round((event.state.progress || 0) * 100) + '%') })
    const state = await window.hermes.voiceDownload().catch(() => null)
    off()
    if (state?.model === 'ready') setVoiceNotice('Suara siap. Klik mikrofon lalu bicara.')
    else { setVoiceMissing(true); setVoiceNotice(state?.error || 'Unduhan gagal. Coba lagi.') }
  }
  // Dictation uses the same Whisper model as the mini bar. Audio never leaves this PC.
  const toggleDictation = async () => {
    void window.hermes.voiceStop()
    if (listening) { recognitionRef.current?.stop(); return }
    const state = await window.hermes.voiceState().catch(() => null)
    if (state?.model !== 'ready') {
      if (state?.model === 'downloading') { setVoiceNotice('Model pengenal ucapan sedang diunduh, ' + Math.round((state.progress || 0) * 100) + '%. Coba mikrofon lagi sebentar lagi.'); return }
      setVoiceMissing(true)
      setVoiceNotice('Model pengenal ucapan belum ada di PC ini. Ini berbeda dari suara Windows yang membacakan jawaban. Unduh sekali, lalu jalan tanpa internet.')
      return
    }
    setVoiceMissing(false)
    const session = listen(undefined, stage => setVoiceNotice(stage === 'listening' ? 'Mendengarkan… berhenti sendiri setelah jeda.' : 'Mengenali suara…'))
    recognitionRef.current = session
    setListening(true)
    try {
      const heard = await session.result
      const base = draftRef.current.trimEnd()
      const next = base + (base ? ' ' : '') + heard
      draftRef.current = next
      props.onDraft(next)
      setVoiceNotice('')
      inputRef.current?.focus()
    } catch (error) {
      setVoiceNotice(error instanceof Error ? error.message : 'Suara tidak dikenali.')
    } finally {
      recognitionRef.current = null
      setListening(false)
    }
  }

  const speakMessage = (text: string) => {
    void window.hermes.voiceSpeak(toSpeechText(text)).catch(() => setVoiceNotice('Suara Windows belum tersedia.'))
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
    if(activeChat&&draft.trim()&&!attachment&&!reading){props.onQueue(draft.trim());return}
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
            <p className="starter-hint">Ketik saja seperti ngobrol biasa. Cik Hermes yang memilih caranya.</p>
          </div> : <div className="message-list">{messages.map((message) => <article key={message.id} className={`message ${message.role}`}>
            <div className="message-avatar">{message.role === 'assistant' ? <AppMark/> : <UserRound size={14}/>}</div>
            <div className="message-body"><div className="message-meta"><b>{message.role === 'assistant' ? 'Cik Hermes' : 'Anda'}</b>{message.role === 'assistant' && <span>{message.provider ?? 'Auto provider'}</span>}{message.role === 'assistant' && !message.error && message.text.trim() && <button className="speak-message-button" title="Bacakan jawaban" aria-label="Bacakan jawaban" onClick={() => speakMessage(message.text)}><Volume2 size={13} /></button>}{message.role==='assistant'&&message.text&&!message.error&&activeChat!==message.id&&<ExportAnswer text={message.text}/>}</div>
              {Boolean(message.images?.length)&&<div className="chat-images">{message.images!.map(picture=><figure key={picture.file}>
                <button type="button" className="chat-image" title="Buka gambar" onClick={()=>void window.hermes.openImage(picture.file)}><img src={picture.src} alt="Gambar buatan Cik Hermes"/></button>
                <figcaption><span title={picture.file}>{picture.file.split(/[\\/]/).pop()}</span><button type="button" onClick={()=>void window.hermes.openImage(picture.file,true)}>Lihat di folder</button></figcaption>
              </figure>)}</div>}
              {activeChat===message.id&&!props.progressOpen&&<RemotePreview key={message.id} id={message.id} onStop={props.onCancel}/>}
              {!!message.plan?.length&&<PlanView rows={message.plan} id={message.id} running={activeChat===message.id} paused={message.paused} hint={message.hint}/>}
              {!!message.plan?.length&&message.partial&&<details className="plan-results" open={activeChat!==message.id}>
                <summary>Hasil langkah yang selesai</summary>
                <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.partial}</ReactMarkdown></div>
              </details>}
              {activeChat===message.id&&<WorkStatus message={message} waiting={!!props.operation?.token&&props.operation.id===message.id} onStop={props.onCancel}/>}
              {message.trace?.length&&!message.plan?.some(row=>/^(komputer|hp)/.test(row.key))?<ActivityTrail rows={message.trace} advanced={props.advanced} latest={message===messages.at(-1)} onTraining={props.onTraining}/>:!message.status && !message.plan?.length && Boolean(message.steps?.length) && <details className="work-steps"><summary><Activity size={13}/>{message.steps?.length} langkah <ChevronDown size={12}/></summary><ol>{message.steps?.map((step,i) => <li key={i}>{step}</li>)}</ol></details>}
              {props.operation?.id===message.id&&<OperationView key={props.operation.token||message.id} task={props.operation} onClose={props.closeOperation}
                onPick={draft||activeChat?undefined:command=>{
                  pendingPick.current=command
                  props.onDraft(command)
                }}/>}
              {!message.text && message.draft && <div className="markdown-body draft"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.draft}</ReactMarkdown></div>}
              {message.text && (message.error ? <div className="error-box"><CircleAlert size={16} /><span>{formatProviderError(message.text)}</span></div> : message.role === 'assistant' ? <div className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown></div> : <p className="user-text">{message.text}</p>)}
              {activeChat!==message.id&&Boolean(message.outputs?.length)&&<div className="file-links" aria-label="File yang diubah">{message.outputs!.slice(0,5).map(file=><button type="button" key={file} title={'Buka '+file+' di editor'} onClick={()=>props.onFile(file)}><Pencil size={12}/>{folderLabel(file)}</button>)}{message.outputs!.length>5&&<small>dan {message.outputs!.length-5} file lain</small>}</div>}
              {message.error&&message===messages.at(-1)&&previousPrompt&&previousPrompt!=='Kontrol Windows · isi disamarkan'&&!activeChat&&<div className="retry-row">
                {remaining&&<button type="button" aria-label="Siapkan sisa langkah" disabled={!!draft} title={draft?'Simpan draf Anda terlebih dahulu':remaining} onClick={()=>{props.onDraft(remaining);inputRef.current?.focus()}}><RotateCw size={13}/>Siapkan sisa langkah</button>}
                {messages.at(-2)?.hasAttachment&&props.retryFileId!==messages.at(-2)?.id?
                  <button type="button" disabled={!!draft} onClick={()=>{props.onDraft(previousPrompt);fileInput.current?.click()}}><Paperclip size={13}/>Lampirkan kembali</button>
                  :!message.plan?.length&&!message.outputs?.length&&(messages.at(-2)?.hasAttachment||!message.steps?.length)&&!/disamarkan|persetujuan|konfirmasi|dihentikan|terputus sebelum/i.test(message.text+' '+previousPrompt)&&<button type="button" onClick={()=>props.onSend(true)}><RotateCw size={13}/>{messages.at(-2)?.hasAttachment?'Coba lagi dengan lampiran':'Coba lagi'}</button>}
                <button type="button" disabled={!!draft} title={draft?'Simpan draf Anda terlebih dahulu':'Ubah permintaan sebelum mengirim'} onClick={()=>{props.onDraft(previousPrompt);inputRef.current?.focus()}}><Pencil size={13}/>{message.plan?.length?'Edit rencana awal':'Edit pesan'}</button>
                {/model|provider|kuota|API key|Codex|Hermes|autentikasi/i.test(message.text)&&<button type="button" onClick={()=>composerRef.current?.querySelector<HTMLButtonElement>('.options-trigger')?.click()}><Settings2 size={13}/>Ganti model</button>}
              </div>}
            </div>
          </article>)}
          {props.queued.map(q=><article key={q.id} className="message user queued">
            <div className="message-body"><p className="user-text">{q.text}</p>
              <div className="queued-note"><Clock3 size={12}/>Brief lanjutan · dikirim setelah tugas ini selesai<button type="button" onClick={()=>props.onUnqueue(q.id)}>Batalkan</button></div></div>
          </article>)}</div>}
        </div>
        <div className="composer-area">
          <div className="composer-wrap" ref={composerRef} onPaste={e=>{if(e.clipboardData.files.length){e.preventDefault();void pick(e.clipboardData.files[0])}}}>
            <input type="file" hidden ref={fileInput} accept=".pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.tsv,.json,.png" onChange={e=>{void pick(e.target.files?.[0]);e.target.value=''}}/>
            {(attachment||reading)&&<div className="attachment"><Paperclip size={14}/><span>{reading?'Membaca di perangkat…':attachment?.name}</span><small>{attachment?.png?'Ikon lokal':attachment?.text?attachment.text.length+' karakter':''}</small><button aria-label="Lepas lampiran" onClick={()=>{loadId.current++;attach(undefined);setReading(false)}}><X size={14}/></button></div>}
            <ToolPrompt advanced={props.advanced} placeholder={activeChat?'Tambah brief lanjutan… dikirim setelah langkah ini selesai':undefined} inputRef={inputRef} draft={draft} onDraft={props.onDraft} onSend={sendFromComposer} folder={settings.workspacePath}/>
            {voiceNotice && <div className="voice-note" role="status">{voiceNotice}{voiceMissing && <button type="button" className="secondary-button" onClick={() => void downloadVoice()}>Unduh sekarang · 137 MB</button>}</div>}
            <div className="composer-controls">
              <button className="attach-file" aria-label="Lampirkan file" title="Lampirkan dokumen atau potongan ikon PNG" disabled={!!activeChat} onClick={()=>fileInput.current?.click()}><Paperclip size={15}/></button>
              {/* The simple view leaves skill and thinking to Cik Hermes, but a choice made earlier always stays visible. */}
              {(props.advanced || (settings.selectedSkill ?? "auto") !== "auto") && <AppSelect className={"skill-quick"+(settings.selectedSkill && settings.selectedSkill!=="auto"?" picked":"")} value={settings.selectedSkill === null ? "" : settings.selectedSkill ?? "auto"} options={skillOptions} onChange={selectedSkill=>void props.onPersist({selectedSkill})} ariaLabel="Pilih skill" icon={Plus} searchable searchPlaceholder="Cari skill…" />}
              <ModelMenu settings={settings} providers={providers} codexModels={props.codexModels} localModels={props.localModels} modelCatalog={props.modelCatalog} onPersist={props.onPersist} configure={()=>props.onPage("settings")}/>
              {(props.advanced || Boolean(settings.thinking)) && <AppSelect className="thinking-select" ariaLabel="Thinking" icon={BrainCircuit} value={efforts.includes(settings.thinking) ? settings.thinking : ""} options={[{value:"",label:"Bawaan"},...efforts.map(value=>({value,label:effortLabels[value] || value}))]} onChange={thinking=>void props.onPersist({thinking})}/>}
              <button className={`voice-input-button ${listening ? 'is-listening' : ''}`} type="button" title="Bicara · dikenali di PC ini dengan Whisper" aria-label={listening ? 'Hentikan dikte suara' : 'Mulai dikte suara'} onClick={()=>void toggleDictation()} disabled={Boolean(activeChat)}><Mic size={15} /></button>
              <AppSelect className={"access-select "+settings.mode} value={settings.mode} ariaLabel="Mode kerja" icon={accessIcons[settings.mode]} options={[...accessModes]} onChange={value=>void props.onPersist({mode:value as HermesSettings["mode"]})}/>
              {activeChat&&draft.trim()&&!attachment&&<button className="send-button queue-button" onClick={sendFromComposer} aria-label="Kirim brief lanjutan" title="Kirim brief lanjutan · dibaca setelah tugas ini selesai"><ArrowUp size={19} /></button>}
              {activeChat ? <button className="send-button stop-button" onClick={props.onCancel} aria-label="Hentikan agent"><Square size={15} fill="currentColor" /></button> : <button className="send-button" onClick={sendFromComposer} disabled={reading||!draft.trim()} aria-label="Kirim pesan"><ArrowUp size={19} /></button>}
            </div>
          </div>
        {!messages.length && <Launchpad advanced={props.advanced} disabled={!!draft} onPick={text=>{props.onDraft(text);inputRef.current?.focus()}}/>}
        {!messages.length && <TrainingInvite/>}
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
      <div><b>Katalog skill resmi</b><p>Pilih satu skill atau biarkan Cik Hermes memilih otomatis. Untuk memakai paket lain, pilih folder skill.</p></div>
      <div className="skill-catalog-links">
        <button onClick={() => void window.hermes.openSkillCatalog('codex')}>Codex <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('claude')}>Claude <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('microsoft')}>Microsoft <ArrowRight size={13} /></button>
        <button onClick={() => void window.hermes.openSkillCatalog('apple')}>Apple Developer docs <ArrowRight size={13} /></button>
      </div>
      <small>Repo Apple resmi untuk Agent Skills belum tersedia di katalog ini; tautan Apple membuka dokumentasi developer.</small>
    </section>
    <div className="skill-grid">{visibleSkills.map((skill) => <button key={skill.id} className={`skill-card ${selected === skill.id ? 'selected' : ''}`} onClick={() => onSelect(selected === skill.id ? null : skill.id)}><div className="skill-card-top"><span className="skill-card-icon"><BookOpen size={17} /></span><span className={selected === skill.id ? 'selected-label' : 'inactive-label'}>{selected === skill.id ? <><Check size={12} /> Aktif</> : 'Pilih skill'}</span></div><b>{skill.name}</b><p>{skill.description || 'Skill tersedia dari paket plugin.'}</p><div className="skill-card-footer"><code>{skill.id}</code><ArrowRight size={15} /></div></button>)}</div>
    {!skills.length && <div className="empty-state-panel"><BookOpen size={25} /><h3>Folder skill belum terbaca</h3><p>Pilih folder <code>skills</code> atau kembalikan paket bawaan di Pengaturan.</p><button className="primary-button" onClick={onSettings}><FolderOpen size={15} /> Pilih folder</button></div>}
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
        setNotice(error instanceof Error ? error.message : 'Sesi akun Cik Hermes tidak dapat dibaca.')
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
      setNotice('Selesaikan login di browser. Cik Hermes akan terbuka kembali otomatis.')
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
      setNotice('Akun Cik Hermes sudah keluar dari perangkat ini.')
      setNoticeIsError(false)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Akun Cik Hermes belum dapat dikeluarkan.')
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

  return <section className="settings-card cloud-account-card" aria-label="Akun Cik Hermes">
    <div className="account-line">
      <div className="account-avatar" aria-hidden="true">{email ? email.slice(0, 1) : <UserRound size={19} />}</div>
      <div><b title={email || undefined}>{email || 'Akun Cik Hermes'}</b><p role="status">{email && <span className={access === 'active' ? 'account-dot active' : 'account-dot'} />}{state}</p></div>
      {!supabaseConfigured
        ? <button className="secondary-button" disabled>Login belum disiapkan</button>
        : email
          ? <button className="secondary-button" disabled={busy} onClick={() => void signOut()}><LogOut size={14} /> Keluar</button>
          : <button className="primary-button" disabled={busy || !authReady} onClick={() => void signIn()}>{busy ? <><span className="loading-ring small" /> Membuka…</> : <><LogIn size={14} /> Masuk dengan Google</>}</button>}
    </div>
    {!supabaseConfigured && <div className="connection-message cloud-auth-error"><CircleAlert size={14} /> Koneksi Cik Hermes belum disiapkan pada build aplikasi ini.</div>}
    {notice && <div className={noticeIsError ? 'connection-message cloud-auth-error' : 'connection-message'} role={noticeIsError ? 'alert' : 'status'}>{noticeIsError ? <CircleAlert size={14} /> : <CircleCheck size={14} />}{notice}</div>}
    {email && cloud.configured && access === 'active' && <AccountSessions cloud={cloud} />}
    <p className="account-note">Satu akun Google untuk semua laptopmu: cek perangkat dan sesi di sini. ChatGPT, Copilot, Claude, dan model lain tetap memakai login atau API key-nya sendiri, yang hanya disimpan di tiap laptop.</p>
    {email && <DeleteCloud />}
  </section>
}

const shortcutOptions:SelectOption[]=[
  {value:'Alt+Space',label:'Alt + Spasi'},
  {value:'Control+Alt+Space',label:'Ctrl + Alt + Spasi'},
  {value:'Control+Shift+Space',label:'Ctrl + Shift + Spasi'},
  {value:'off',label:'Mati'},
]
function QuickShortcut({value,onChange}:{value:HermesSettings['quickShortcut'];onChange:(value:HermesSettings['quickShortcut'])=>Promise<unknown>|void}){
  const [active,setActive]=useState<boolean|null>(null)
  useEffect(()=>{
    let live=true
    void window.hermes.quickStatus().then(state=>{if(live)setActive(state.active)}).catch(()=>{if(live)setActive(null)})
    return ()=>{live=false}
  },[value])
  const label=shortcutOptions.find(option=>option.value===value)?.label||value
  const note=value==='off'?'Bar tanya cepat hanya bisa dibuka dari menu tray.'
    :active===false?label+' sudah dipakai aplikasi lain. Pilih kombinasi lain.'
    :'Tekan '+label+' di mana saja untuk bertanya atau memberi perintah seperti “volume 50” dan “buka spotify”.'
  return <div className="provider-settings-row background-setting-row"><div><b>Tanya cepat</b><span className={active===false&&value!=='off'?'shortcut-warning':undefined}>{note}</span></div>
    <AppSelect className="shortcut-select" ariaLabel="Shortcut tanya cepat" value={value} options={shortcutOptions} onChange={next=>void onChange(next as HermesSettings['quickShortcut'])}/></div>
}

const megabytes=(bytes:number)=>Math.round(bytes/1e6)+' MB'
function VoiceSettings({settings,onPersist}:{settings:HermesSettings;onPersist:(patch:Partial<HermesSettings>)=>Promise<boolean>}){
  const [state,setState]=useState<VoiceState|null>(null)
  const [indonesian,setIndonesian]=useState<boolean|null>(null)
  const [note,setNote]=useState('')
  useEffect(()=>{
    let live=true
    void window.hermes.voiceState().then(value=>{if(live)setState(value)}).catch(()=>{})
    void window.hermes.voiceIndonesian().then(value=>{if(live)setIndonesian(value)}).catch(()=>{})
    const off=window.hermes.onVoice(event=>{if(event.type==='state'&&live)setState(event.state)})
    return ()=>{live=false;off()}
  },[])
  const ready=state?.model==='ready'
  const download=()=>{setNote('');void window.hermes.voiceDownload().then(value=>{setState(value);if(value.error)setNote(value.error)}).catch(error=>setNote(error instanceof Error?error.message:'Unduhan gagal.'))}
  const remove=async()=>{if(!await askConfirm({title:'Hapus model suara?',text:'Fitur suara mati sampai model diunduh lagi.',confirm:'Hapus',danger:true}))return;void window.hermes.voiceRemove().then(setState).catch(()=>{})}
  const accurate=state?.accurate
  const downloadAccurate=()=>{setNote('');void window.hermes.voiceDownload('akurat').then(value=>{setState(value);if(value.accurate?.error)setNote(value.accurate.error)}).catch(error=>setNote(error instanceof Error?error.message:'Unduhan gagal.'))}
  const removeAccurate=async()=>{if(!await askConfirm({title:'Hapus suara lebih akurat?',text:'Cik Hermes kembali memakai model suara biasa.',confirm:'Hapus',danger:true}))return;void window.hermes.voiceRemove('akurat').then(setState).catch(()=>{})}
  const wake=state?.wake==='listening'?'Sedang mendengarkan “Hai Cik”.'
    :state?.wake==='unsupported'?'Pengenal suara Windows tidak tersedia di PC ini.'
    :state?.wake==='no-microphone'?'Mikrofon tidak ditemukan.'
    :state?.wake==='failed'?'Pendengar berhenti. Matikan lalu nyalakan lagi.'
    :'Ucapkan “Hai Cik” (dilafalkan “hey chick”) untuk membuka bar dan langsung bicara. Hanya kata itu yang dicari, di PC ini, tanpa rekaman.'
  return <section className="settings-card">
    <div className="settings-card-heading"><div className="settings-icon blue"><Mic size={17} /></div><div><b>Suara</b><p>Bicara ke Cik Hermes lewat tombol mikrofon di bar tanya cepat atau di chat. Suaramu dikenali di PC ini dengan Whisper dan tidak dikirim ke mana pun.</p></div></div>
    <div className="provider-settings-row background-setting-row"><div><b>Model suara (Whisper)</b><span>{ready?'Siap dipakai. Tersimpan di PC ini.'
      :state?.model==='downloading'?'Mengunduh… '+Math.round((state.progress||0)*100)+'% dari '+megabytes(state.size)
      :'Diunduh sekali dari Hugging Face, sekitar '+megabytes(state?.size||137000000)+'.'}</span></div>
      {ready?<button className="secondary-button" onClick={remove}>Hapus model</button>:<button className="secondary-button" disabled={state?.model==='downloading'} onClick={download}>{state?.model==='downloading'?'Mengunduh…':'Unduh model suara'}</button>}</div>
    {ready&&<div className="provider-settings-row background-setting-row"><div><b>Suara lebih akurat</b><span>{accurate?.ready?'Dipakai. Lebih tepat untuk Bahasa Indonesia, sedikit lebih lama mengenali.'
      :accurate?.downloading?'Mengunduh… '+Math.round((accurate.progress||0)*100)+'% dari '+megabytes(accurate.size)
      :'Model Whisper yang lebih besar, sekitar '+megabytes(accurate?.size||251846113)+'. Di uji kami salah dengar turun dari sekitar 36% ke 14%, tapi butuh sekitar dua kali lebih lama.'}</span></div>
      {accurate?.ready?<button className="secondary-button" onClick={removeAccurate}>Hapus</button>:<button className="secondary-button" disabled={accurate?.downloading} onClick={downloadAccurate}>{accurate?.downloading?'Mengunduh…':'Unduh'}</button>}</div>}
    {note&&<div className="connection-message">{note}</div>}
    <div className="provider-settings-row background-setting-row"><div><b>Bacakan jawaban</b><span>{indonesian===false?'Belum ada suara Bahasa Indonesia di Windows, jadi jawaban dibacakan dengan logat Inggris.':'Saat kamu bertanya dengan suara, jawabannya dibacakan.'}</span></div>
      <label className="toggle"><input type="checkbox" checked={settings.voiceSpeak} onChange={()=>void onPersist({voiceSpeak:!settings.voiceSpeak})}/><span/></label></div>
    {indonesian===false&&<div className="provider-refresh-row"><button className="secondary-button" onClick={()=>void window.hermes.voiceSpeechSettings()}>Pasang suara Indonesia</button><span>Di Pengaturan Windows, pilih Tambahkan suara lalu Bahasa Indonesia. Setelah itu buka ulang Cik Hermes.</span></div>}
    <div className="provider-settings-row background-setting-row"><div><b>Panggil dengan “Hai Cik”</b><span className={state?.wake&&!['off','listening'].includes(state.wake)?'shortcut-warning':undefined}>{ready?wake:'Unduh model suara dulu.'}</span></div>
      <label className="toggle"><input type="checkbox" disabled={!ready} checked={settings.wakeWord} onChange={()=>void onPersist({wakeWord:!settings.wakeWord})}/><span/></label></div>
  </section>
}

// Everyday examples for a first visit. They only fill the box, so nothing runs until the person sends it.
function SettingsPage({ advanced, changeMode, initialTraining, initialSchedule, settings, providers, docker, usage, codexModels, modelCatalog, localModels, onPersist, onChooseFolder, onRefreshProviders, refreshingProviders, providerRefreshError, onConnectCodex, onConnectHermes, onConnectHermesCodex, onConnectPortal, onOpenDocker, onInstallComputerUse, onInstallBrowser, onOpenClaude, onOpenGoogleInfo, workspaceMemory, onMemoryChange, onSaveMemory, memorySaving, memoryNotice }: {
  advanced:boolean
  changeMode:(next:boolean)=>void
  initialTraining: boolean
  initialSchedule: number
  settings: HermesSettings
  providers: HermesBootstrap['providers']
  docker: HermesBootstrap['docker']
  usage: HermesBootstrap['usage']
  codexModels: HermesBootstrap['codexModels']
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
  const [picked,setTab] = useState(initialTraining?'Training':initialSchedule?'Tugas terjadwal':'Akun & model')
  // Training belongs to the full view. Switching to the simple view from any place closes it.
  const tab = !advanced&&picked==='Training'?'Akun & model':picked
  useEffect(()=>{if(initialSchedule)setTab('Tugas terjadwal')},[initialSchedule])


  const changeFolder = async (field: 'workspacePath' | 'skillRoot') => {
    const folder = await onChooseFolder()
    if (folder) await onPersist({ [field]: folder })
  }
  // Setup of the Hermes runtime: first in the full view, after the everyday settings in the simple one.
  const runtimeCards = <>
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
  </>
  return <div className="secondary-page settings-page">
    <nav className="settings-tabs" aria-label="Bagian pengaturan">{['Akun & model',...(advanced?['Training']:[]),'Ingatan','Tugas terjadwal','Sambungan','Proyek','Komputer'].map(name=><button aria-pressed={tab===name} key={name} onClick={e=>{setTab(name);e.currentTarget.closest('.settings-page')?.scrollTo(0,0)}}>{name}</button>)}<button className="mode-switch" aria-pressed={advanced} aria-label="Mode lanjutan" onClick={()=>{if(tab==='Training')setTab('Akun & model');changeMode(!advanced)}}><Settings2 size={14}/>{advanced?'Tampilan sederhana':'Mode lanjutan'}</button></nav>
    {tab==='Akun & model' && <>
      <CloudAccountCard />
      <ProjectSync key={settings.workspacePath}/>
      <section className="settings-card approval-card">
        <div className="settings-card-heading"><div className="settings-icon amber"><ShieldCheck size={17} /></div><div><b>Persetujuan aksi sensitif</b><p>Aksi pembayaran, hapus, upload, deploy, shell berisiko, dan remote tinggi membutuhkan konfirmasi eksplisit.</p></div></div>
        <div className="provider-settings-row background-setting-row"><div><b>Wajib approve</b><span>Tugas sensitif berhenti sampai Anda menulis persetujuan atau konfirmasi pada alur aman.</span></div><label className="toggle"><input type="checkbox" checked readOnly /><span /></label></div>
      </section>
      <TokenUsage initial={usage} settings={settings} onPersist={onPersist} />
      <ModelSettings advanced={advanced} settings={settings} providers={providers} codexModels={codexModels} modelCatalog={modelCatalog} localModels={localModels} onPersist={onPersist} onRefresh={onRefreshProviders} refreshing={refreshingProviders}/>
      <GoogleAccount/>
      <DepupAccount/>
      <PhoneSettings advanced={advanced}/>
      <TerminalSettings advanced={advanced}/>
      {advanced&&<>{securitySnapshot && <section className="settings-card security-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><ShieldCheck size={17} /></div><div><b>Keamanan aplikasi</b><p>Status integritas runtime lokal dan binding perangkat.</p></div></div>
        <div className="security-grid"><div><b>HWID binding</b><span>{securitySnapshot.hwid.slice(0,12)}••••</span></div><div><b>Integritas</b><span>{securitySnapshot.integrity}</span></div><div><b>Context isolation</b><span>{securitySnapshot.contextIsolation ? 'Aktif' : 'Tidak aktif'}</span></div><div><b>Sandbox</b><span>{securitySnapshot.sandbox ? 'Aktif' : 'Tidak aktif'}</span></div></div>
        {checkpoints.length > 0 && <div className="checkpoint-list"><b>Checkpoint terbaru</b>{checkpoints.slice(0,5).map(row => <div key={row.id}><span>{new Date(row.ts).toLocaleString('id-ID')}</span><b>{row.state}</b><span>{row.status}</span></div>)}</div>}
        {securityAudit.length > 0 && <div className="audit-list"><b>Peristiwa terbaru</b>{securityAudit.slice(0,6).map(row => <div key={row.id}><span>{new Date(row.ts).toLocaleString('id-ID')}</span><b>{row.category}</b><span>{row.action} · {row.outcome}</span></div>)}</div>}
      </section>}
      <section className="settings-card budget-card">
        <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Mode pintar & pembatasan</b><p>Gunakan cache dan lesson dulu; berhenti aman saat limit tercapai.</p></div></div>
        <div className="provider-settings-row background-setting-row"><div><b>Mode pintar</b><span>Routing otomatis ke tugas lokal, tool reusable, atau model.</span></div><label className="toggle"><input type="checkbox" checked={settings.smartMode} onChange={() => onPersist({smartMode:!settings.smartMode})}/><span /></label></div>
        <div className="budget-grid"><label>Turn maks.<input type="number" min="1" max="100" value={settings.maxTurns} onChange={event=>void onPersist({maxTurns:Number(event.target.value)||30})}/></label><label>Tool-call maks.<input type="number" min="1" max="200" value={settings.maxToolCalls} onChange={event=>void onPersist({maxToolCalls:Number(event.target.value)||40})}/></label><label>Durasi maks. menit<input type="number" min="1" max="1440" value={settings.budgetMinutes} onChange={event=>void onPersist({budgetMinutes:Number(event.target.value)||90})}/></label></div>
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
        </div>
        {toolActionMessage && <div className="connection-message">{toolActionMessage}</div>}
      </section>
      </details>
    </>}
    {tab==='Ingatan' && <MemorySettings/>}
    {tab==='Tugas terjadwal' && <ScheduledJobs/>}
    {tab==='Sambungan' && <Connections startAtLogin={settings.startAtLogin} onStartAtLogin={startAtLogin=>void onPersist({startAtLogin})}/>}
    {tab==='Proyek' && <>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon"><FolderOpen size={17} /></div><div><b>Workspace agent</b><p>Folder utama yang dapat dibaca agent pada sesi baru.</p></div></div>
      <div className="folder-control"><code title={settings.workspacePath}>{settings.workspacePath}</code><button className="secondary-button" onClick={() => changeFolder('workspacePath')}>Pilih folder</button></div>
    </section>
    {(advanced||Boolean(settings.skillRoot)) && <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon violet"><BookOpen size={17} /></div><div><b>Paket skill</b><p>{settings.skillRoot ? 'Paket dari folder pilihanmu. Kalau versinya lebih lama dari paket bawaan, yang bawaan dipakai.' : 'Skill bawaan tersedia tanpa unduhan.'}</p></div></div>
      <div className="folder-control"><code title={settings.skillRoot}>{settings.skillRoot || 'Deep Research Domain Council · Bawaan'}</code>{settings.skillRoot && <button className="secondary-button" onClick={()=>void onPersist({skillRoot:''})}>Pakai bawaan</button>}<button className="secondary-button" onClick={() => changeFolder('skillRoot')}>Pilih folder</button></div>
    </section>}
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
      {advanced && <div className="provider-settings-row hermes-connection">
        <div className="provider-logo hermes-logo">H</div>
        <div><b>Login Codex untuk Hermes</b><span>{providers.hermes.available ? 'Sesi OAuth terpisah dari Codex CLI. Login ulang di sini jika browser lokal berhenti dengan HTTP 401.' : 'Runtime Hermes belum ditemukan di perangkat.'}</span></div>
        <button className="secondary-button" disabled={!providers.hermes.available} onClick={() => void onConnectHermesCodex().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Login Hermes tidak dapat dibuka.'))}>Hubungkan ulang</button>
      </div>}
      {/* API keys need the Hermes runtime, so its guide stays in the simple view while the runtime is missing. */}
      {(advanced || !providers.hermes.available) && <div className="provider-settings-row hermes-connection">
        <div className="provider-logo hermes-logo">H</div>
        <div><b>Provider dan model lainnya</b><span>Atur daftar model langsung di pemilih resmi Hermes, termasuk model per akun yang sudah Anda hubungkan.</span></div>
        <button className="secondary-button" onClick={() => void onConnectHermes().then((result) => setConnectionMessage(result.message)).catch((error) => setConnectionMessage(error instanceof Error ? error.message : 'Pemilih model Hermes tidak dapat dibuka.'))}>{providers.hermes.available ? 'Atur provider' : 'Panduan Hermes'}</button>
      </div>}
      {advanced && <><div className="provider-note"><strong>Cara paling ringkas:</strong> hubungkan Nous Portal sekali untuk memakai satu katalog multi-model. Portal adalah layanan berlangganan tersendiri, bukan pembuatan API key vendor.</div>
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
      <div className="google-availability"><div><b>Gemini</b><span>Akses langsung melalui Google API key atau Vertex AI; model Gemini juga tersedia lewat Nous Portal bila ada di katalognya. Login Google saja tidak memberi akses API.</span></div><button className="text-button" onClick={() => void onOpenGoogleInfo()}>Pelajari</button></div></>}
    </section>
    </>}
    {tab==='Komputer' && <>{advanced && <section className="settings-card capability-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Activity size={17} /></div><div><b>Ringkasan akses agent</b><p>Semua alat memakai izin lokal yang sama, tetapi tetap dipisah agar mudah diaudit.</p></div></div>
      <div className="capability-grid"><div><Globe2 size={15}/><span><b>Browser kerja</b><small>Profil login tersimpan per proyek</small></span></div><div><Monitor size={15}/><span><b>Remote desktop</b><small>CUA Driver + indikator kontrol</small></span></div><div><Network size={15}/><span><b>MCP tools</b><small>Aktif sesuai server yang dipilih</small></span></div><div><Terminal size={15}/><span><b>CLI</b><small>Codex/Hermes menjalankan tugas lokal</small></span></div></div>
    </section>}
    {advanced && runtimeCards}
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon blue"><Power size={17} /></div><div><b>Berjalan di latar belakang</b><p>Jika jendela masuk tray, tugas yang sedang berjalan tetap aktif selama Windows dan laptop menyala.</p></div></div>
      <div className="provider-settings-row background-setting-row"><div><b>Mulai saat Windows masuk</b><span>Buka Cik Hermes otomatis setelah Anda login ke Windows.</span></div><label className="toggle"><input type="checkbox" checked={settings.startAtLogin} onChange={() => onPersist({ startAtLogin: !settings.startAtLogin })} /><span /></label></div>
      <QuickShortcut value={settings.quickShortcut} onChange={quickShortcut => onPersist({ quickShortcut })}/>
      <div className="provider-settings-row background-setting-row"><div><b>Tutup ke system tray</b><span>Tombol X menyembunyikan jendela ke tray dekat jam, jadi tanya cepat tetap siap. Pilih Keluar di menu tray untuk benar-benar menutup.</span></div><label className="toggle"><input type="checkbox" checked={settings.closeToTray} onChange={() => onPersist({ closeToTray: !settings.closeToTray })} /><span /></label></div>
    </section>
    <VoiceSettings settings={settings} onPersist={onPersist}/>
    <section className="settings-card">
      <div className="settings-card-heading"><div className="settings-icon amber"><ShieldCheck size={17}/></div><div><b>Mode kerja</b><p>Saat berganti proyek, Akses penuh kembali ke Agent.</p></div></div>
      <div className="mode-choice-row access-choices">
        {accessModes.map(({value,label,description})=>{
          const Icon=accessIcons[value]
          return <button key={value} className={settings.mode===value?'mode-choice active':'mode-choice'} aria-pressed={settings.mode===value} onClick={()=>onPersist({mode:value})}><Icon size={16}/><span><b>{label}</b><small>{description}</small></span>{settings.mode===value&&<Check size={15}/>}</button>
        })}
      </div>
    </section>
    <AppHealth/>
    {!advanced && runtimeCards}
    </>}
    <div className="settings-version">Cik Hermes <span>v{__APP_VERSION__}</span></div>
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
