type ScheduledRun={at:number;status:'ok'|'silent'|'failed'|'stopped'|'missed'|'interrupted';label:string;when:string;text:string;ms?:number;manual?:boolean;provider?:string}
type ScheduledView={jobs:{id:string;name:string;prompt:string;when:string;whenInput:string;schedule:{kind:'once'|'rule'|'cron'};enabled:boolean;next:number|null;nextText:string;times:number|null;done:number;catchUp:boolean;useLast:boolean;from:string|null;running:boolean;queued:boolean;last:{at:number;status:string}|null}[];runs:Record<string,ScheduledRun[]>}
type ConnectionOp='view'|'connect'|'disconnect'|'enable'|'code'|'unpair'|'set'|'cs'|'release'|'hello'|'awake'
type ConnectionChange={on?:boolean;name?:string;info?:string;commands?:boolean;notify?:{tasks?:boolean;jobs?:boolean;reminders?:boolean}}
type ConnectionLink={id:string;name:string;customersOnly:boolean;hook:{port:number;path:string;verify:string}|null;connected:boolean;enabled:boolean;state:'off'|'wait'|'on'|'retry'|'refused';note:string;bot:{name:string;link:string}|null;owner:string;code:{text:string;until:number}|null;commands:boolean;
  notify:{tasks:boolean;jobs:boolean;reminders:boolean};cs:{on:boolean;name:string;info:string};waiting:{id:string;name:string}[]}
type ConnectionsState={awake:boolean;limits:{minute:number;day:number;all:number;info:number};links:ConnectionLink[]}
type StudioAttachment={name:string;text?:string;png?:Uint8Array}
type StudioData={scope:string;feedback:string;enabled:boolean;notes:{id:string;text:string;time:number}[];rows:{id:string;kind:string;title:string;due:number;finished?:number;retries:number;state:'waiting'|'running'|'paused'|'failed'|'done';step:number;created:number;report?:{details:string[];next:string};error?:string}[]
  tools:{name:string;summary:string;id:string;uses:number;version:number;canRollback:boolean;history:{version:number;summary:string;passed:number;failures:number;last:number;ms:number}[]}[]}
type BrainNode={id:string;group:string;title:string;sub?:string;text?:string;example?:string;learned?:string;path?:string;hub?:boolean;total?:number;rows?:{name:string;line?:number;by?:string[]}[]}
type SelfLearning={account:'on'|'off'|'out'|'paused';syncedAt:number;unsent:number;enabled:boolean;at:number;looked:number;waiting:number;rows:{id:string;kind:'kalimat'|'gaya';said:string;means:string;to:string;why:string;active:boolean;at:number;uses:number}[]}
type BrainLink={from:string;to:string;kind:'isi'|'pakai'|'alur'|'simpan'}
type BrainGraph={groups:{id:string;title:string;count:number}[];nodes:BrainNode[];links:BrainLink[];functions:number;partial:boolean;found?:number}
type BrowserPanelState = {recent:string[];historyError:string;tabs:{id:string;title:string}[];active:string;address:string;error:string;loading:boolean;back:boolean;forward:boolean}
type ToolCatalog = {tasks:Record<string,string[]>; saved:{id:string;trigger:string;steps:string[];uses:number;source:string}[]}
declare const __APP_VERSION__:string
type ProjectFile = {name:string;dir:boolean}
type ToolResult = {steps:string[];results:{id:string;label:string;text:string}[]}
type HermesSkill = { id: string; name: string; description: string; path: string }
type TrainingData = {
  toolSync:{store:'unknown'|'missing'|'local'|'syncing'|'pending'|'ready';at:number;off:string[];results:number
    runs:{kind:string;title:string;at:number;passed:number;total:number}[]
    tools:{id:string;kind:'program'|'workflow';name:string;source:string;version:number;uses:number;passed:number;failed:number;last:number;active:boolean;local:boolean;summary:string}[]}
  cloudCheck?:{at:number;memory:"off"|"unknown"|"empty"|"verified"|"different";memoryAt:number;tools:number;results:number;runs:number;names:string[];lastRun:number;catalog:{turso:number;supabase:number}}
  mcpTools:boolean
  archiveStatus:'local'|'ready'|'syncing'|'pending';archiveAt?:number;archiveTrials:number
  trials:{at:number;passed:number;total:number}[]
  ruleStats:{name:string;uses:number;version:number;failures:number}[]
  shareMemory:boolean; memorySynced:boolean
  consent:{granted:boolean;asked:boolean;version:string;pending:boolean;signedIn:boolean;examples:number}
  // “Belajar bersama”. notice: this account has not been told yet.
  together:{on:boolean;notice:boolean;pending:boolean}
  knowledge:{profile:string;notes:number;checks:number}
  job:null|{next:number;labels:string[];uncertain:boolean}
  metrics:{reused:number;saved:number;repairs:number;rollbacks:number;routes:{at:number;kind:'light'|'normal'|'deep'|'visual';model:string;provider:string;limited:boolean;ok:boolean;quota?:number}[]}
  useMemory:boolean
  memory:{enabled:boolean;traits:string[];last:{labels:string[];count:number}|null;frequent:{labels:string[];count:number}|null;recovered:number;attempts:number;lastFix:string;site:string}
  builds:{passed:number;failed:number}
  agentLab:{passed:number;total:number;items:{id:string;title:string;ok:boolean}[]}
  tools?:{count:number;items:{step:string;label:string;prompt:string;passed:number;runs:number;local:number;elapsed:number}[];shortcuts:{prompt:string;labels:string[]}[]}
  plans:{total:number;passed:number;items:{keys:string[];labels:string[];attempts:number;passed:number;failed:number}[]}
  adaptive:{limit:number;total:number;passed:number;items:{key:string;label:string;passed:number;count:number;last:boolean}[]}
  scope:string; practicing:boolean; feedback:string
  practice:{total:number;limit:number;at:number;cases:{id:string;title:string;detail:string;attempts:number;passed:number;last:boolean|null;ms:number|null;issue:string}[]}
  key:string; enabled:boolean; autoRead:boolean; cloud:boolean; status:string; backup:string; queue:number; lastSync:number; mcp:string
  rows: { id:string; changed:number; uses:number; attempts:number; passed:number; failures:number; source:string; revision:number; rolledBack:boolean; checked:boolean; decision:'pending'|'active'|'rejected'
    tool:{trigger:string;action:'research'|'timeline'|'read'|'catalog'|'skill'|'workflow';steps?:string[];topic?:string;skill?:string} }[]
}
type HermesConversation = { id: string; title: string; updatedAt: number; workspacePath: string; messageCount: number; files?: number }
type PlanRow={key:string;label:string;state:'pending'|'active'|'done'|'stopped'|'failed';explicit?:boolean}
type ActivityRow = {
  id:string;kind:'terminal'|'file'|'tool'|'browser'|'desktop'|'training';label:string;state:'running'|'ok'|'failed'|'stopped'
  started?:number;ms?:number;code?:number;archived?:boolean;log?:string;added?:number;removed?:number;clipped?:boolean
  lines?:{mark:string;n:number;text:string}[]
}
type HermesStoredMessage = { hasAttachment?:boolean; id: string; role: 'user' | 'assistant'; text: string; error?: boolean; provider?: string; steps?: string[]; trace?:ActivityRow[]; outputs?:string[];plan?:PlanRow[];partial?:string;previousChat?:string;images?:ChatImage[] }
type HermesConversationData = HermesConversation & { messages: HermesStoredMessage[] }
type HermesMcpServer = {
  id: string
  name: string
  enabled: boolean
  transport: 'stdio' | 'http' | 'sse'
  command?: string
  args?: string[]
  env?: Record<string, string>
  cwd?: string
  sourceProvider?: 'codex' | 'claude' | 'gemini'
  sourceName?: string
  url?: string
  headers?: Record<string, string>
}
type HermesSettings = {
  skillRoot: string
  workspacePath: string
  projectFolders: string[]
  provider: 'auto' | 'codex' | 'hermes' | 'copilot'
  cikMode: 'flash' | 'pro' | 'base'
  codexModel: string
  thinking: string
  hermesProvider: 'default' | 'nous' | 'openai-codex' | 'anthropic' | 'gemini' | 'deepseek' | 'custom'
  hermesModel: string
  modelProvider: 'default' | 'copilot' | 'codex' | 'claude' | 'gemini' | 'deepseek' | 'mistral' | 'xai' | 'groq' | 'openai' | 'openrouter' | 'nous' | 'local'
  modelId: string
  apiKeys: Record<string, string>
  localModel: string
  mode: 'plan' | 'agent' | 'full'
  sandbox: 'docker' | 'local'
  startAtLogin: boolean
  closeToTray: boolean
  voiceSpeak: boolean
  wakeWord: boolean
  quickShortcut: 'Alt+Space' | 'Control+Alt+Space' | 'Control+Shift+Space' | 'off'
  smartMode: boolean
  maxTurns: number
  maxToolCalls: number
  budgetTokens: number
  dailyTokens: number
  weeklyTokens: number
  autoFallback: boolean
  localFirst: boolean
  budgetMinutes: number
  selectedSkill: string | null
  mcpServers: HermesMcpServer[]
}
type TokenUsageView = { used:number; chat:number; limit:number; rows:{id:string;name:string;requests:number;tokens:number;cached:number;guessed:boolean}[]; days:{day:string;tokens:number}[] }
type TokenWeek = { start:number; resets:number; used:number; limit:number; guessed:boolean; local:number; talk:number; unknown:number
  models:{id:string;name:string;requests:number;tokens:number;guessed:boolean}[]; chats:{id:string;tokens:number}[]; tools:{name:string;calls:number;tokens:number}[]
  today:{used:number;limit:number;resets:number} }

type DepupState = { connected:boolean; expired:boolean; waiting:boolean }
type GoogleState = { client:boolean; connected:boolean; expired:boolean; waiting:boolean; calendar:boolean; mail:boolean; send:boolean }
type PhoneOp = 'view'|'install'|'pair'|'connect'|'choose'|'vstart'|'vstop'|'sandbox'
type PhoneState = { adb:boolean; chosen:string; devices:{ serial:string; state:string; model:string; wireless:boolean }[]
  virtual?:{ ready:boolean; reason:string; avds:string[]; running:string; starting:boolean }; sandbox?:{ ready:boolean; reason:string } }
type LocalBrainState = { state:'missing'|'downloading'|'ready'; progress:number; size:number; name:string; error:string; full?:boolean; needs?:number
  light?:{ name:string; ready:boolean; size:number; downloading:boolean; needs:number } }

type HermesBootstrap = {
  settings: HermesSettings
  codexModels: { slug: string; displayName: string; description: string; efforts:string[] }[]
  modelCatalog: { id: string; name: string; description: string; kind: 'account' | 'api-key' | 'local' | 'default'; provider: string; authenticated: boolean | null; apiKeyRequired: boolean; recommended?: boolean }[]
  localModels: { id: string; name: string; runtime: string; available: boolean }[]
  usage: TokenUsageView
  providers: {
    codex: { available: boolean; authenticated: boolean | null; command: string }
    hermes: { available: boolean; authenticated: boolean | null; command: string }
    claude: { available: boolean; authenticated: boolean | null; command: string }
    gemini: { available: boolean; authenticated: boolean | null; command: string }
    copilot: { available: boolean; authenticated: boolean | null; command: string }
  }
  docker: { available: boolean; running: boolean; version: string }
  skillsDirectory: string | null
  skills: HermesSkill[]
}
type Operation={kind:'terminal'|'browser'|'desktop'|'phone'|'model'|'calendar'|'mail';title:string;info:string;token?:string;button?:string;detail?:string;image?:string;log?:string;controls?:{kind:'type'|'click';label:string;draft:string}[]}
type ChatImage={src:string;file:string}
type WindowPreview = { app:string; image:string; w:number; h:number }
type HermesChatEvent = {id:string;type:'trace';data:ActivityRow}|{id:string;type:'image';data:ChatImage}|{ id: string; type: 'panel' | 'chunk' | 'draft' | 'status' | 'activity' | 'done' | 'error' | 'provider' | 'output'; text: string; activityKind?: 'browser' | 'desktop' | 'terminal' | 'file' | 'agent' }|{id:string;type:'operation';data:Partial<Operation>&{append?:string;clear?:boolean}}|{id:string;type:'plan';data:{rows:PlanRow[];paused:boolean;hint:string;partial:string}}|{id:string;type:'phone-frame';data:import('./PhoneLive').PhoneFrame}|{id:string;type:'briefs';data:string[]}

type EditorEntry={name:string;path:string;dir:boolean}
type EditorFile={path:string;text:string;bom:boolean;eol:string;version:string;stamp:string}
type EditorSearch={rows:{path:string;line:number;col:number;text:string;at:number}[];files:number;partial:boolean}
type EditorDrafts={active:string;tabs:{path:string;line:number;text?:string;version?:string|null;eol?:string;bom?:boolean}[]}
type VoiceState={model:'ready'|'downloading'|'missing';progress:number;size:number;error:string;wake:'off'|'listening'|'unsupported'|'no-microphone'|'failed';accurate?:{ready:boolean;downloading:boolean;progress:number;size:number;error:string};recognizer?:'whisper-base'|'whisper-small'}
type UpdateState={status:'unsupported'|'idle'|'checking'|'current'|'downloading'|'ready'|'failed';version:string;percent:number}

interface Window {
  flushChatOnClose?: () => Promise<void>
  flushEditor?: () => Promise<void>
  saveEditor?: (folder:string) => Promise<number>
  hermes: {
    editor(op:'list',folder:string,path:string): Promise<EditorEntry[]>
    editor(op:'open',folder:string,path:string): Promise<EditorFile>
    editor(op:'save',folder:string,value:{path:string;text:string;eol:string;bom:boolean;version:string|null;force?:boolean}): Promise<{path:string;version:string;stamp:string;conflict?:undefined}|{conflict:true;missing:boolean}>
    editor(op:'stat',folder:string,paths:string[]): Promise<Record<string,string|null>>
    editor(op:'create',folder:string,value:{path:string;dir:boolean}): Promise<string>
    editor(op:'rename',folder:string,value:{from:string;to:string}): Promise<string>
    editor(op:'trash',folder:string,path:string): Promise<boolean>
    editor(op:'names',folder:string): Promise<{names:string[];partial:boolean}>
    editor(op:'search',folder:string,value:{text:string;exact:boolean}): Promise<EditorSearch>
    editor(op:'changes',folder:string): Promise<{git:boolean;files:Record<string,'A'|'M'|'D'>}>
    editor(op:'head',folder:string,path:string): Promise<string>
    editor(op:'ask',folder:string,value:{id:string;path:string;before:string;target:string;after:string;instruction:string}): Promise<{code:string;model:string}>
    editor(op:'stop',folder:string,id:string): Promise<boolean>
    editor(op:'drafts',folder:string): Promise<EditorDrafts|null>
    editor(op:'drafts',folder:string,value:EditorDrafts): Promise<boolean>
    privateIntent(text: string, history?: {role:string; text:string}[]): Promise<{ action: PrivateAction | null; site: string; nativeTyping?: boolean }>
    openWorkBrowser(): Promise<boolean>
    beginPrivate(): Promise<string>
    openPrivate(id: string, kind: 'web' | 'app' | 'running', address: string, action: PrivateAction): Promise<{ label: string } | null>
    listPrivateApps(id: string): Promise<{ key: string; label: string }[]>
    invokePrivate(id: string, method: 'form' | 'google'): Promise<string>
    checkPrivate(id: string): Promise<{ state: string; message: string }>
    recheckPrivate(id: string): Promise<{ state: string; message: string }>
    finishPrivate(id: string, choice: 'verify' | 'in' | 'out'): Promise<PrivateResult>
    closePrivate(id: string): Promise<void>
    bootstrap: () => Promise<HermesBootstrap>
    authOpenOAuth: (url: string) => Promise<boolean>
    authStorageGet: (key: string) => Promise<string | null>
    authStorageSet: (key: string, value: string) => Promise<void>
    authStorageRemove: (key: string) => Promise<void>
    onAuthCallback: (callback: (url: string) => void) => () => void
    refreshProviders: () => Promise<HermesBootstrap>
    connectCodex: () => Promise<{ message: string }>
    connectCopilot: () => Promise<{ message: string }>
    deviceSummary: () => Promise<{ deviceId: string; name: string; appVersion: string; platform: string; providers: string[] }>
    connectHermes: () => Promise<{ message: string }>
    connectHermesCodex: () => Promise<{ message: string }>
    connectPortal: () => Promise<{ started: boolean; message: string }>
    openDockerDesktop: () => Promise<{ message: string }>
    installComputerUse: () => Promise<{ message: string }>
    installBrowser: () => Promise<{ message: string }>
    openSkillCatalog: (catalog: 'codex' | 'claude' | 'microsoft' | 'apple') => Promise<boolean>
    openClaudeWeb: () => Promise<void>
    openGoogleInfo: () => Promise<void>
    saveSettings: (settings: HermesSettings) => Promise<HermesBootstrap>
    listConversations: () => Promise<HermesConversation[]>
    loadConversation: (id: string) => Promise<HermesConversationData | null>
    saveConversation: (conversation: { id: string; title?: string; workspacePath: string; messages: HermesStoredMessage[] }) => Promise<HermesConversation>
    deleteConversation: (id: string) => Promise<boolean>
    loadWorkspaceMemory: (workspacePath: string) => Promise<string>
    saveWorkspaceMemory: (workspacePath: string, content: string) => Promise<string>
    chooseFolder: () => Promise<string | null>
    importMcp: () => Promise<{ settings: HermesSettings; added: string[] }>
    importExistingMcp: () => Promise<{ settings: HermesSettings; added: string[] }>
    testMcp: (id: string) => Promise<{ name: string; description?: string }[]>
    startChat: (request: {
      attachment?:StudioAttachment
      id: string
      chatId?: string
      prompt: string
      conversationHistory: { role: 'user' | 'assistant'; text: string }[]
      provider: HermesSettings['provider']
      mode: HermesSettings['mode']
      sandbox: HermesSettings['sandbox']
      skillId: string | null
      workspacePath: string
      mcpServerIds: string[]
    }) => Promise<string>
    cancelChat: (id: string) => Promise<boolean>
    listAgentTools: () => Promise<{tools: {name:string;kind:string;description:string;reusable:boolean}[]; invocations:Record<string,unknown>; lessons:{pattern:string;instruction:string;uses:number}[]}>
    matchAgentLesson: (workspacePath:string, prompt:string) => Promise<{pattern:string;instruction:string} | null>
    saveAgentLesson: (workspacePath:string, lesson:{pattern:string;instruction:string;success?:boolean}) => Promise<boolean>
    loadAgentMemory: (workspacePath:string) => Promise<{tools:string[];lessons:unknown[];failures:unknown[];preferences:unknown[]}|null>
    listModels: (provider: string) => Promise<string[]>
    clearToolCache: (workspacePath?:string) => Promise<boolean>
    rejectAgentLesson: (workspacePath:string, pattern:string) => Promise<unknown>
    getCachedTool: (name:string, input:unknown) => Promise<unknown|null>
    cacheTool: (name:string, input:unknown, result:unknown, ttlMs?:number) => Promise<boolean>
    saveCheckpoint: (checkpoint:Record<string,unknown>) => Promise<unknown>
    listCheckpoints: (requestId?:string) => Promise<unknown[]>
    latestCheckpoint: (requestId?:string) => Promise<unknown|null>
    registerAgentTool: (tool:{name:string;kind:string;description:string;reusable?:boolean}) => Promise<unknown>
    depup: (op?: 'view'|'connect'|'disconnect'|'cancel') => Promise<DepupState>
    connections(op:'try',id:string,value:string):Promise<string>
    connections(op:'server'):Promise<string>
    connections(op?:ConnectionOp,id?:string,value?:string|boolean|ConnectionChange|Record<string,string>):Promise<ConnectionsState>
    onConnectionsChanged:(fn:()=>void)=>()=>void
    google: (op?: 'view'|'import'|'connect'|'disconnect'|'cancel') => Promise<GoogleState>
    localBrain: (op?: 'view'|'download'|'ringan'|'cancel'|'remove') => Promise<LocalBrainState>
    terminalAccess: (op?: 'view' | 'on' | 'off' | 'open') => Promise<{on: boolean; node: boolean}>
    phone: (op?: PhoneOp, first?: string, second?: string) => Promise<PhoneState>
    onLocalBrain: (fn: (state: LocalBrainState) => void) => () => void
    usageView: () => Promise<TokenUsageView>
    usageWeek: () => Promise<TokenWeek>
    resetUsage: () => Promise<boolean>
    workspaceTools(action:"files"):Promise<ProjectFile[]>
    workspaceTools(action:"file",value:string):Promise<string>
    workspaceTools(action:"catalog"):Promise<ToolCatalog>
    workspaceTools(action:"run",value:{id?:string;line?:string}):Promise<ToolResult>
    workspaceTools(action:"save",value:{trigger:string;steps:string[]}):Promise<unknown>
    workspaceTools(action:"copy"|"rotate"):Promise<boolean>
    browserPanel:(action:string,value?:string|{x:number;y:number;width:number;height:number})=>Promise<BrowserPanelState|null>
    onBrowserState:(callback:(state:BrowserPanelState)=>void)=>()=>void
    terminal:(op:'open'|'input'|'resize'|'close'|'ack',id:string,value?:unknown)=>Promise<void>
    onTerminal:(callback:(event:{id:string;type:'data';text:string}|{id:string;type:'ready';pid:number}|{id:string;type:'exit';code:number;error?:string})=>void)=>()=>void
    studio:(op?:string,id?:string,scope?:string,delay?:number)=>Promise<StudioData>
    selfLearning:(op?:'view'|'enable'|'remove'|'restore',value?:string|boolean)=>Promise<SelfLearning>
    onLearned:(fn:()=>void)=>()=>void
    brainGraph:(scope:'otak'|'proyek')=>Promise<BrainGraph>
    onStudioNotice:(fn:(text:string)=>void)=>()=>void
    recordProblem:(kind:'renderer'|'view',error:{name:string;stack:string})=>Promise<boolean>
    problemSettings:(enabled?:boolean)=>Promise<{enabled:boolean;waiting:number}>
    onQuickAsk:(fn:(request:{id:string;text:string})=>void)=>()=>void
    quickReply:(id:string,state:'working'|'answer'|'error'|'open'|'attention',text:string)=>Promise<boolean>
    reminders:(op?:'view'|'remove',id?:string)=>Promise<{id:string;kind:'alarm'|'timer'|'reminder';title:string;when:string;at:number}[]>
    scheduledJobs:(op?:'view'|'add'|'update'|'pause'|'resume'|'remove'|'run'|'cancel',id?:string,value?:{name:string;prompt:string;when:string;times:number|null;catchUp:boolean;useLast:boolean;from:string|null})=>Promise<ScheduledView>
    scheduledTemplates:()=>Promise<{id:string;title:string;schedule:string;prompt:string;slot?:{name:string;label:string;example:string}}[]>
    schedulePreview:(text:string)=>Promise<{ok:boolean;text:string}>
    onScheduleChanged:(fn:()=>void)=>()=>void
    onScheduleOpen:(fn:(value:{conversation:string;job:string})=>void)=>()=>void
    personal:(op?:'view'|'remove'|'clear'|'enable',value?:string|boolean)=>Promise<{enabled:boolean;rows:{id:string;label:string;text:string;time:number}[]}>
    quickStatus:()=>Promise<{shortcut:string;active:boolean}>
    voiceState:()=>Promise<VoiceState>
    voiceDownload:(which?:'base'|'akurat')=>Promise<VoiceState>
    voiceRemove:(which?:'akurat')=>Promise<VoiceState>
    voiceSpeak:(text:string)=>Promise<boolean>
    voiceStop:()=>Promise<boolean>
    voiceIndonesian:()=>Promise<boolean>
    voiceSpeechSettings:()=>Promise<boolean>
    voiceResult:(id:string,stage:'thinking'|'heard'|'error',text:string)=>Promise<boolean>
    onVoice:(fn:(event:{type:'state';state:VoiceState}|{type:'listen';id:string}|{type:'finish';id:string;cancel:boolean})=>void)=>()=>void
    updateState:()=>Promise<UpdateState>
    checkUpdate:()=>Promise<UpdateState>
    installUpdate:()=>Promise<void>
    onUpdate:(fn:(state:UpdateState)=>void)=>()=>void
    exportAnswer:(format:string,text:string)=>Promise<boolean>
    trainingPanel: (op?:string,value?:string|boolean)=>Promise<TrainingData>
    trainingAuth: (owner:string,token:string)=>Promise<void>
    listSecurityAudit: () => Promise<{id:string;ts:number;category:string;action:string;outcome:string}[]>
    getSecuritySnapshot: () => Promise<{hwid:string;integrity:string;contextIsolation:boolean;nodeIntegration:boolean;sandbox:boolean}>
    auditAgentText: (text:string) => Promise<{fatal:boolean;suspicious:boolean;signals:string[]}>
    exportTrainingData: (workspacePath:string) => Promise<{canceled:boolean;count:number;filePath?:string}>
    clearAgentLessons: (workspacePath:string) => Promise<boolean>
    watchWindow: (id:string,callback:(frame:WindowPreview|null)=>void)=>()=>void
    onChatEvent: (callback: (event: HermesChatEvent) => void) => () => void
    pausePlan:(id:string,value:boolean)=>Promise<boolean>
    steerChat:(id:string,text:string)=>Promise<boolean>
    openImage:(file:string,reveal?:boolean)=>Promise<boolean>
    decideOperation:(id:string,token:string,allow:boolean)=>Promise<boolean>
  }
}
type PrivateAction = 'login' | 'logout' | 'check'
type PrivateResult = { target: string; signedIn: boolean; verified: boolean }
