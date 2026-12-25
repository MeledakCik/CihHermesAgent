const { contextBridge, ipcRenderer } = require('electron')
const authCallbackListeners = new Set()
const pendingAuthCallbacks = []

function safeString(value, maxLength = 4096) {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : null
}

function safePositiveInt(value, fallback = 0, max = 1_000_000) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.trunc(number))) : fallback
}

function safeId(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value) ? value : null
}

function safeWorkspacePath(value) {
  return typeof value === 'string' && value.length <= 1024 ? value : ''
}


ipcRenderer.on('auth:callback', (_, url) => {
  if (authCallbackListeners.size === 0) pendingAuthCallbacks.push(url)
  else for (const listener of authCallbackListeners) listener(url)
})

contextBridge.exposeInMainWorld('hermes', {
  terminal:(op,id,value)=>ipcRenderer.invoke('terminal:control',safeString(op,12),safeId(id),value),
  onTerminal:callback=>{
    const listener=(_event,data)=>callback(data)
    ipcRenderer.on('terminal:event',listener)
    return ()=>ipcRenderer.removeListener('terminal:event',listener)
  },
  editor:(op,folder,value)=>ipcRenderer.invoke('editor:control',safeString(op,12),safeWorkspacePath(folder),value),
  workspaceTools:(action,value)=>ipcRenderer.invoke('workspace:tools',safeString(action,20),value),
  browserPanel:(action,value)=>ipcRenderer.invoke('workspace:browser',safeString(action,20),value),
  onBrowserState:callback=>{
    const listener=(_event,state)=>callback(state)
    ipcRenderer.on('workspace:browser-state',listener)
    return ()=>ipcRenderer.removeListener('workspace:browser-state',listener)
  },
  trainingAuth:(owner,token)=>ipcRenderer.invoke('training:auth',safeId(owner),safeString(token,12000)),
  studio:(op='view',id='',scope='',delay=0)=>ipcRenderer.invoke('studio:view',safeString(op,20),safeString(id,64),safeString(scope,80),delay),
  onStudioNotice:fn=>{
    const notify=(_,text)=>fn(text)
    ipcRenderer.on('studio:notice',notify)
    return ()=>ipcRenderer.removeListener('studio:notice',notify)
  },
  selfLearning:(op='view',value='')=>ipcRenderer.invoke('learn:view',safeString(op,10),typeof value==='boolean'?value:safeString(value,40)),
  onLearned:fn=>{
    const changed=()=>fn()
    ipcRenderer.on('learn:changed',changed)
    return ()=>ipcRenderer.removeListener('learn:changed',changed)
  },
  brainGraph:scope=>ipcRenderer.invoke('graph:load',scope==='proyek'?'proyek':'otak'),
  recordProblem:(kind,error)=>ipcRenderer.invoke('problems:record',safeString(kind,12),{name:safeString(error?.name,40),stack:safeString(error?.stack,20000)}),
  problemSettings:enabled=>ipcRenderer.invoke('problems:settings',enabled),
  updateState:()=>ipcRenderer.invoke('updates:state'),
  checkUpdate:()=>ipcRenderer.invoke('updates:check'),
  installUpdate:()=>ipcRenderer.invoke('updates:install'),
  onUpdate:fn=>{
    const notify=(_,state)=>fn(state)
    ipcRenderer.on('updates:state',notify)
    return ()=>ipcRenderer.removeListener('updates:state',notify)
  },
  onQuickAsk:fn=>{
    const ask=(_,request)=>{if(safeId(request?.id)&&typeof request.text==='string')fn({id:request.id,text:safeString(request.text,2000)})}
    ipcRenderer.on('quick:ask',ask)
    return ()=>ipcRenderer.removeListener('quick:ask',ask)
  },
  quickReply:(id,state,text)=>ipcRenderer.invoke('quick:reply',safeId(id),safeString(state,10),safeString(text,20000)),
  reminders:(op='view',id='')=>ipcRenderer.invoke('reminders:view',safeString(op,10),safeString(id,40)),
  scheduledJobs:(op='view',id='',value)=>{
    const fields=value&&typeof value==='object'?{name:safeString(value.name,60),prompt:safeString(value.prompt,2000),when:safeString(value.when,80),
      times:Number.isInteger(value.times)&&value.times>0&&value.times<1000?value.times:null,catchUp:value.catchUp!==false,useLast:value.useLast!==false,from:safeString(value.from||'',40)}:undefined
    return ipcRenderer.invoke('schedule:op',safeString(op,10),safeString(id,40),fields)
  },
  scheduledTemplates:()=>ipcRenderer.invoke('schedule:op','templates'),
  schedulePreview:text=>ipcRenderer.invoke('schedule:op','preview','',safeString(text,80)),
  onScheduleChanged:fn=>{
    const changed=()=>fn()
    ipcRenderer.on('schedule:changed',changed)
    return ()=>ipcRenderer.removeListener('schedule:changed',changed)
  },
  onScheduleOpen:fn=>{
    const open=(_,value)=>fn({conversation:safeId(value?.conversation)?value.conversation:'',job:typeof value?.job==='string'?safeString(value.job,40):''})
    ipcRenderer.on('schedule:open',open)
    return ()=>ipcRenderer.removeListener('schedule:open',open)
  },
  personal:(op='view',value='')=>ipcRenderer.invoke('personal:view',safeString(op,10),typeof value==='boolean'?value:safeString(value,40)),
  quickStatus:()=>ipcRenderer.invoke('quick:status'),
  voiceState:()=>ipcRenderer.invoke('voice:state'),
  voiceDownload:which=>ipcRenderer.invoke('voice:download',which==='akurat'?'akurat':'base'),
  voiceRemove:which=>ipcRenderer.invoke('voice:remove',which==='akurat'?'akurat':'all'),
  voiceSpeak:text=>ipcRenderer.invoke('voice:speak',safeString(text,20000)),
  voiceStop:()=>ipcRenderer.invoke('voice:stop'),
  voiceIndonesian:()=>ipcRenderer.invoke('voice:indonesian'),
  voiceSpeechSettings:()=>ipcRenderer.invoke('voice:speech-settings'),
  voiceResult:(id,stage,text)=>ipcRenderer.invoke('voice:result',safeId(id),safeString(stage,10),safeString(text,2000)),
  onVoice:fn=>{
    const state=(_,value)=>fn({type:'state',state:value})
    const listen=(_,value)=>{if(safeId(value?.id))fn({type:'listen',id:value.id})}
    const finish=(_,value)=>{if(safeId(value?.id))fn({type:'finish',id:value.id,cancel:value.cancel===true})}
    ipcRenderer.on('voice:state',state)
    ipcRenderer.on('voice:listen',listen)
    ipcRenderer.on('voice:finish',finish)
    return ()=>{ipcRenderer.removeListener('voice:state',state);ipcRenderer.removeListener('voice:listen',listen);ipcRenderer.removeListener('voice:finish',finish)}
  },
  exportAnswer:(format,text)=>ipcRenderer.invoke('studio:export',format,text),
  trainingPanel:(op='view',value)=>ipcRenderer.invoke('training:panel',safeString(op,20),typeof value==='boolean'?value:safeString(value,80)),
  privateIntent: (text, history) => ipcRenderer.invoke('private:intent', text, history),
  openWorkBrowser: () => ipcRenderer.invoke('work-browser:open'),
  beginPrivate: () => ipcRenderer.invoke('private:begin'),
  openPrivate: (id, kind, address, action) => ipcRenderer.invoke('private:open', id, kind, address, action),
  checkPrivate: id => ipcRenderer.invoke('private:check', id),
  recheckPrivate: id => ipcRenderer.invoke('private:recheck', id),
  listPrivateApps: id => ipcRenderer.invoke('private:apps', id),
  invokePrivate: (id, method) => ipcRenderer.invoke('private:invoke', id, method),
  finishPrivate: (id, result) => ipcRenderer.invoke('private:finish', id, result),
  closePrivate: id => ipcRenderer.invoke('private:close', id),
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  authOpenOAuth: (url) => ipcRenderer.invoke('auth:open-oauth', url),
  authStorageGet: (key) => ipcRenderer.invoke('auth:storage-get', key),
  authStorageSet: (key, value) => ipcRenderer.invoke('auth:storage-set', key, value),
  authStorageRemove: (key) => ipcRenderer.invoke('auth:storage-remove', key),
  onAuthCallback: (callback) => {
    if (typeof callback !== 'function') throw new Error('Callback autentikasi tidak valid.')
    authCallbackListeners.add(callback)
    for (const url of pendingAuthCallbacks.splice(0)) callback(url)
    return () => authCallbackListeners.delete(callback)
  },
  refreshProviders: () => ipcRenderer.invoke('provider:refresh'),
  connectCodex: () => ipcRenderer.invoke('provider:connect-codex'),
  connectCopilot: () => ipcRenderer.invoke('provider:connect-copilot'),
  deviceSummary: () => ipcRenderer.invoke('account:device'),
  connectHermes: () => ipcRenderer.invoke('provider:connect-hermes'),
  connectHermesCodex: () => ipcRenderer.invoke('provider:connect-hermes-codex'),
  connectPortal: () => ipcRenderer.invoke('provider:connect-portal'),
  openDockerDesktop: () => ipcRenderer.invoke('runtime:open-docker'),
  installComputerUse: () => ipcRenderer.invoke('runtime:install-computer-use'),
  installBrowser: () => ipcRenderer.invoke('runtime:install-browser'),
  openSkillCatalog: (catalog) => ipcRenderer.invoke('skills:open-catalog', catalog),
  openClaudeWeb: () => ipcRenderer.invoke('provider:open-claude-web'),
  openGoogleInfo: () => ipcRenderer.invoke('provider:open-google-info'),
  saveSettings: (settings) => {
    const candidate = safeObject(settings)
    if (!candidate) throw new Error('Pengaturan tidak valid.')
    return ipcRenderer.invoke('app:save-settings', candidate)
  },
  listConversations: () => ipcRenderer.invoke('conversation:list'),
  loadConversation: (id) => ipcRenderer.invoke('conversation:load', id),
  saveConversation: (conversation) => {
    const candidate = safeObject(conversation)
    if (!candidate || !safeId(candidate.id) || !Array.isArray(candidate.messages) || candidate.messages.length > 240) throw new Error('Percakapan tidak valid.')
    return ipcRenderer.invoke('conversation:save',{...candidate,messages:candidate.messages.map(m=>!Array.isArray(m?.trace)?m:{
      ...m,trace:m.trace.map(({id,kind,label,step,state,ms,code,added,removed})=>({id,kind,label:kind==='file'?label:undefined,step,state,ms,code,added,removed}))
    })})
  },
  deleteConversation: (id) => ipcRenderer.invoke('conversation:delete', id),
  loadWorkspaceMemory: (workspacePath) => ipcRenderer.invoke('memory:load', workspacePath),
  saveWorkspaceMemory: (workspacePath, content) => ipcRenderer.invoke('memory:save', safeWorkspacePath(workspacePath), safeString(content, 12_000)),
  chooseFolder: () => ipcRenderer.invoke('app:choose-folder'),
  importMcp: () => ipcRenderer.invoke('app:import-mcp'),
  importExistingMcp: () => ipcRenderer.invoke('app:import-existing-mcp'),
  testMcp: (id) => ipcRenderer.invoke('mcp:test', id),
  startChat: (request) => {
    const candidate = safeObject(request)
    if (!candidate || !safeId(candidate.id) || typeof candidate.prompt !== 'string' || candidate.prompt.length > 80_000) throw new Error('Permintaan chat tidak valid.')
    candidate.prompt = safeString(candidate.prompt, 80_000)
    candidate.workspacePath = safeWorkspacePath(candidate.workspacePath)
    candidate.conversationHistory = Array.isArray(candidate.conversationHistory) ? candidate.conversationHistory.slice(-96) : []
    candidate.mcpServerIds = Array.isArray(candidate.mcpServerIds) ? candidate.mcpServerIds.filter(value => typeof value === 'string').slice(0,50) : []
    return ipcRenderer.invoke('chat:start', candidate)
  },
  cancelChat: (id) => ipcRenderer.invoke('chat:cancel', id),
  pausePlan:(id,value)=>ipcRenderer.invoke('chat:pause-plan',safeId(id),value),
  steerChat:(id,text)=>ipcRenderer.invoke('chat:steer',safeId(id),safeString(text,2000)),
  openImage:(file,reveal=false)=>ipcRenderer.invoke('image:open',safeString(file,1000),reveal===true),
  decideOperation:(id,token,allow)=>ipcRenderer.invoke('chat:decision',safeId(id),safeId(token),allow),
  listAgentTools: () => ipcRenderer.invoke('agent:tools'),
  matchAgentLesson: (workspacePath, prompt) => ipcRenderer.invoke('agent:lesson-match', workspacePath, prompt),
  saveAgentLesson: (workspacePath, lesson) => ipcRenderer.invoke('agent:lesson-save', workspacePath, lesson),
  loadAgentMemory: (workspacePath) => ipcRenderer.invoke('agent:memory-load', workspacePath),
  listModels: (provider) => ipcRenderer.invoke('models:list', safeString(provider, 20)),
  clearToolCache: (workspacePath) => ipcRenderer.invoke('agent:tool-cache-clear', workspacePath || ''),
  rejectAgentLesson: (workspacePath, pattern) => ipcRenderer.invoke('agent:lesson-reject', workspacePath, pattern),
  getCachedTool: (name, input) => ipcRenderer.invoke('agent:cached-tool', name, input),
  cacheTool: (name, input, result, ttlMs) => ipcRenderer.invoke('agent:cache-tool', safeString(name, 120), safeObject(input) || {}, result, safePositiveInt(ttlMs, 600_000, 3_600_000)),
  registerAgentTool: (tool) => ipcRenderer.invoke('agent:register-tool', tool),
  saveCheckpoint: (checkpoint) => {
    const candidate = safeObject(checkpoint)
    if (!candidate || JSON.stringify(candidate).length > 20_000) throw new Error('Checkpoint tidak valid.')
    return ipcRenderer.invoke('agent:checkpoint-save', candidate)
  },
  listCheckpoints: (requestId) => requestId!==undefined&&!safeId(requestId)?Promise.resolve([]):ipcRenderer.invoke('agent:checkpoint-list', safeId(requestId)),
  latestCheckpoint: (requestId) => requestId!==undefined&&!safeId(requestId)?Promise.resolve(null):ipcRenderer.invoke('agent:checkpoint-latest', safeId(requestId)),
  getSecuritySnapshot: () => ipcRenderer.invoke('security:snapshot'),
  listSecurityAudit: () => ipcRenderer.invoke('security:audit-list'),
  connections:(op='view',id='',value)=>{
    const part=v=>typeof v==='boolean'?v:typeof v==='string'?safeString(v,13000):undefined
    const fields=value&&typeof value==='object'?{on:part(value.on),name:part(value.name),info:part(value.info),commands:part(value.commands),token:part(value.token),phoneId:part(value.phoneId),secret:part(value.secret),
      notify:value.notify&&typeof value.notify==='object'?{tasks:part(value.notify.tasks),jobs:part(value.notify.jobs),reminders:part(value.notify.reminders)}:undefined}:part(value)
    return ipcRenderer.invoke('connections:control',safeString(op,12),safeString(id,20),fields)
  },
  onConnectionsChanged:fn=>{
    const changed=()=>fn()
    ipcRenderer.on('connections:changed',changed)
    return ()=>ipcRenderer.removeListener('connections:changed',changed)
  },
  google:(op='view')=>ipcRenderer.invoke('google:control',safeString(op,10)),
  depup:(op='view')=>ipcRenderer.invoke('depup:control',safeString(op,10)),
  localBrain:(op='view')=>ipcRenderer.invoke('brain:control',safeString(op,10)),
  terminalAccess:(op='view')=>ipcRenderer.invoke('terminal:access',safeString(op,4)),
  phone:(op='view',first='',second='')=>ipcRenderer.invoke('phone:control',safeString(op,10),safeString(first,80),safeString(second,6)),
  onLocalBrain:fn=>{
    const notify=(_,state)=>fn(state)
    ipcRenderer.on('brain:state',notify)
    return ()=>ipcRenderer.removeListener('brain:state',notify)
  },
  usageView: () => ipcRenderer.invoke('usage:view'),
  usageWeek: () => ipcRenderer.invoke('usage:week'),
  resetUsage: () => ipcRenderer.invoke('usage:reset'),
  auditAgentText: (text) => ipcRenderer.invoke('security:audit', text),
  exportTrainingData: (workspacePath) => ipcRenderer.invoke('agent:training-export', safeWorkspacePath(workspacePath)),
  clearAgentLessons: (workspacePath) => ipcRenderer.invoke('agent:lesson-clear', safeWorkspacePath(workspacePath)),
  watchWindow: (id, callback) => {
    if(typeof id!=='string'||typeof callback!=='function')throw Error('Pratinjau tidak valid.')
    const ready=(_,task)=>{if(task===id)ipcRenderer.send('chat:preview-watch',id,true)}
    const frame=(_,task,data)=>{if(task===id)callback(data)}
    ipcRenderer.on('chat:preview-ready',ready)
    ipcRenderer.on('chat:preview-frame',frame)
    ipcRenderer.send('chat:preview-watch',id,true)
    return ()=>{
      ipcRenderer.removeListener('chat:preview-ready',ready)
      ipcRenderer.removeListener('chat:preview-frame',frame)
      ipcRenderer.send('chat:preview-watch',id,false)
    }
  },
  onChatEvent: (callback) => {
    if (typeof callback !== 'function') throw new Error('Callback chat tidak valid.')
    const listener = (_, event) => callback(event)
    ipcRenderer.on('chat:event', listener)
    return () => ipcRenderer.removeListener('chat:event', listener)
  },
})
