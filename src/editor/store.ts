import {EditorState,type Text,type TransactionSpec} from '@codemirror/state'
import {EditorView,type ViewUpdate} from '@codemirror/view'
import {getChunks,getOriginalDoc,unifiedMergeView} from '@codemirror/merge'
import {extensions,language,languageFor,review} from './setup'

// Everything open in the editor lives here instead of in the component, so another page or chat never loses it.
export type ReviewKind='ask'|'disk'|'git'
export type Tab={path:string;state:EditorState;saved:Text;version:string|null;stamp:string|null;eol:string;bom:boolean;dirty:boolean
  scroll:number;saving?:boolean;review?:{kind:ReviewKind;label:string;count:number};conflict?:EditorFile|'missing';kind:string}
export type Project={folder:string;tabs:Tab[];active:string;open:Set<string>;ready?:Promise<void>;timer?:number}

const projects=new Map<string,Project>()
const listeners=new Set<()=>void>()
let view:EditorView|undefined
let shown:Tab|undefined
let ranges:{tab:Tab;from:number;to:number}|undefined
let actions={save:()=>{},ask:()=>{}}
export const onChange=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}}
export const update=()=>listeners.forEach(fn=>fn())
export const setActions=(next:typeof actions)=>{actions=next}
export const currentView=()=>view
export const message=(error:unknown)=>String(error instanceof Error?error.message:error).split('Error: ').at(-1)||'Tindakan gagal.'
export function projectFor(folder:string){
  let project=projects.get(folder)
  if(!project)projects.set(folder,project={folder,tabs:[],active:'',open:new Set()})
  return project
}
export const activeTab=(project:Project)=>project.tabs.find(tab=>tab.path===project.active)

export const setFolders=(project:Project,open:Set<string>)=>{project.open=open}
export function activate(project:Project,tab:Tab){project.active=tab.path;remember(project);update()}

function refresh(tab:Tab){
  tab.dirty=tab.version===null||!tab.state.doc.eq(tab.saved)
  if(tab.review)tab.review.count=getChunks(tab.state)?.chunks.length??0
}
function changed(tab:Tab,project:Project,u:ViewUpdate){
  tab.state=u.state
  if(u.docChanged&&ranges?.tab===tab){ranges.from=u.changes.mapPos(ranges.from,1);ranges.to=u.changes.mapPos(ranges.to,-1)}
  const had=tab.review?.count
  if(u.docChanged||u.transactions.some(tr=>tr.effects.length))refresh(tab)
  if(u.docChanged)remember(project)
  // The last change was accepted or undone one by one, so the review is over.
  if(tab.review&&had&&!tab.review.count&&tab.review.kind!=='git')queueMicrotask(()=>endReview(tab))
  if(u.docChanged||u.selectionSet||u.transactions.length)update()
}
// A tab that is not on screen changes its stored state; the visible one goes through the view.
export function apply(tab:Tab,spec:TransactionSpec){
  if(view&&shown===tab)view.dispatch(spec)
  else{tab.state=tab.state.update(spec).state;refresh(tab)}
}
function makeTab(project:Project,file:EditorFile,text=file.text,line=1):Tab{
  const tab={path:file.path,version:file.version,stamp:file.stamp,eol:file.eol,bom:file.bom,dirty:false,scroll:0,kind:'Teks'} as Tab
  tab.state=EditorState.create({doc:text,extensions:extensions(file.path,text,{save:()=>actions.save(),ask:()=>actions.ask()},u=>changed(tab,project,u))})
  tab.saved=text===file.text?tab.state.doc:EditorState.create({doc:file.text}).doc
  if(line>1)tab.state=tab.state.update({selection:{anchor:tab.state.doc.line(Math.min(line,tab.state.doc.lines)).from}}).state
  refresh(tab)
  loadLanguage(tab)
  return tab
}
function loadLanguage(tab:Tab){
  const found=tab.state.doc.length<1_000_000?languageFor(tab.path):null
  tab.kind=found?.name||'Teks'
  void found?.load().then(support=>{apply(tab,{effects:language.reconfigure(support)});update()}).catch(()=>{})
}
// Only the part that differs is replaced, so the cursor and scroll position stay where they were.
export function replaceText(tab:Tab,next:string):TransactionSpec{
  const old=tab.state.doc.toString()
  let from=0,a=old.length,b=next.length
  while(from<a&&from<b&&old[from]===next[from])from++
  while(a>from&&b>from&&old[a-1]===next[b-1]){a--;b--}
  return {changes:{from,to:a,insert:next.slice(from,b)}}
}
export function startReview(tab:Tab,kind:ReviewKind,label:string,original:string,change:TransactionSpec={}){
  if(tab.review&&(kind==='git'||tab.review.kind==='git'))endReview(tab)
  // Several edits in a row are reviewed together against the text before the first of them.
  if(tab.review){Object.assign(tab.review,{kind,label});apply(tab,change)}
  else{
    tab.review={kind,label,count:0}
    apply(tab,{...change,effects:review.reconfigure(unifiedMergeView({original,mergeControls:kind==='git'?false:(type,action)=>{
      const button=document.createElement('button')
      button.type='button';button.className='code-chunk '+type;button.textContent=type==='accept'?'Terima':'Kembalikan'
      button.onmousedown=event=>{event.preventDefault();action(event)}
      return button
    }}))})
  }
  refresh(tab)
  if(tab.review&&!tab.review.count&&kind!=='git')endReview(tab)
  update()
}
export function endReview(tab:Tab){
  if(!tab.review)return
  tab.review=undefined
  apply(tab,{effects:review.reconfigure([])})
  update()
}
export function undoReview(tab:Tab){
  const original=getOriginalDoc(tab.state).toString()
  apply(tab,replaceText(tab,original))
  endReview(tab)
}

export function mount(parent:HTMLElement){
  view=new EditorView({parent})
  return ()=>{keepScroll();view?.destroy();view=undefined;shown=undefined}
}
function keepScroll(){if(view&&shown){shown.scroll=view.scrollDOM.scrollTop}}
export function show(tab:Tab|undefined,focus=false){
  if(!view||shown===tab)return
  keepScroll()
  shown=tab
  if(!tab)return
  view.setState(tab.state)
  const {scroll}=tab,mine=view
  requestAnimationFrame(()=>{if(shown===tab&&view===mine){if(scroll)mine.scrollDOM.scrollTop=scroll;else mine.dispatch({effects:EditorView.scrollIntoView(mine.state.selection.main.head,{y:'center'})})}})
  if(focus)view.focus()
}
export function goTo(tab:Tab,line:number,col=0){
  const row=tab.state.doc.line(Math.max(1,Math.min(line,tab.state.doc.lines))),at=Math.min(row.to,row.from+col)
  apply(tab,{selection:{anchor:at},effects:EditorView.scrollIntoView(at,{y:'center'})})
  if(shown!==tab)tab.scroll=0
}

const opening=new Map<string,Promise<Tab>>()
export async function openFile(project:Project,path:string,line?:number,col=0){
  await restore(project)
  let tab=project.tabs.find(row=>row.path===path)
  if(!tab){
    const key=project.folder+'|'+path
    let wait=opening.get(key)
    if(!wait){
      wait=window.hermes.editor('open',project.folder,path).then(file=>{
        const known=project.tabs.find(row=>row.path===file.path)
        if(known)return known
        const fresh=makeTab(project,file)
        project.tabs.push(fresh)
        return fresh
      }).finally(()=>opening.delete(key))
      opening.set(key,wait)
    }
    tab=await wait
  }
  project.active=tab.path
  if(line)goTo(tab,line,col)
  remember(project);update()
  return tab
}
export function closeTab(project:Project,tab:Tab){
  const at=project.tabs.indexOf(tab)
  project.tabs=project.tabs.filter(row=>row!==tab)
  if(project.active===tab.path)project.active=project.tabs[Math.min(at,project.tabs.length-1)]?.path||''
  remember(project);update()
}
export async function save(project:Project,tab:Tab,force=false){
  if(tab.saving||!tab.dirty&&!force)return true
  if(tab.conflict&&!force)return false
  tab.saving=true
  const doc=tab.state.doc
  try{
    const done=await window.hermes.editor('save',project.folder,{path:tab.path,text:doc.toString(),eol:tab.eol,bom:tab.bom,version:tab.version,force})
    if(done.conflict){
      tab.conflict=done.missing?'missing':await window.hermes.editor('open',project.folder,tab.path)
      return false
    }
    Object.assign(tab,{saved:doc,version:done.version,stamp:done.stamp,conflict:undefined})
    refresh(tab);remember(project)
    return true
  }finally{tab.saving=false;update()}
}
export async function saveAll(project:Project){
  let count=0
  for(const tab of project.tabs)if(tab.dirty&&!tab.conflict&&await save(project,tab).catch(()=>false))count++
  return count
}
export function takeDisk(tab:Tab){
  const disk=tab.conflict
  if(!disk||disk==='missing')return
  endReview(tab)
  apply(tab,replaceText(tab,disk.text))
  Object.assign(tab,{saved:tab.state.doc,version:disk.version,stamp:disk.stamp,eol:disk.eol,bom:disk.bom,conflict:undefined})
  refresh(tab);update()
}

// Looks for files that something else changed, mostly Cik Hermes in the chat next to the editor.
let syncing=false
export async function sync(project:Project,agent:boolean){
  if(syncing||!project.tabs.length)return
  syncing=true
  try{
    const now=await window.hermes.editor('stat',project.folder,project.tabs.map(tab=>tab.path))
    for(const tab of [...project.tabs]){
      const stamp=now[tab.path]
      if(tab.saving||stamp===undefined||stamp===tab.stamp)continue
      if(stamp===null){
        if(tab.version!==null){tab.version=null;tab.stamp=null;tab.conflict='missing';refresh(tab);update()}
        continue
      }
      const file=await window.hermes.editor('open',project.folder,tab.path).catch(()=>null)
      if(!file||tab.saving)continue
      const known=tab.version===file.version
      const dirty=tab.dirty&&tab.conflict!=='missing'
      tab.stamp=file.stamp
      if(known)continue
      if(dirty){tab.conflict=file;update();continue}
      const before=tab.state.doc.toString()
      const git=tab.review?.kind==='git'
      if(git)endReview(tab)
      Object.assign(tab,{version:file.version,eol:file.eol,bom:file.bom,conflict:undefined})
      startReview(tab,'disk',agent?'Cik Hermes baru saja mengubah file ini':'File ini baru saja diubah di luar editor',before,replaceText(tab,file.text))
      tab.saved=tab.state.doc
      refresh(tab);update()
    }
  }finally{syncing=false}
}

// Text not saved yet is kept encrypted on this laptop, so closing the app or a crash does not lose it.
function snapshot(project:Project):EditorDrafts{
  return {active:project.active,tabs:project.tabs.map(tab=>({path:tab.path,line:tab.state.doc.lineAt(tab.state.selection.main.head).number,
    ...(tab.dirty?{text:tab.state.doc.toString(),version:tab.version,eol:tab.eol,bom:tab.bom}:{})}))}
}
function remember(project:Project){
  window.clearTimeout(project.timer)
  project.timer=window.setTimeout(()=>{project.timer=undefined;void window.hermes.editor('drafts',project.folder,snapshot(project)).catch(()=>{})},1200)
}
export function restore(project:Project){
  return project.ready??=(async()=>{
    const kept=await window.hermes.editor('drafts',project.folder).catch(()=>null)
    for(const row of kept?.tabs||[]){
      const file=await window.hermes.editor('open',project.folder,row.path).catch(()=>null)
      if(!file&&row.text===undefined)continue
      const tab=makeTab(project,file||{path:row.path,text:'',version:'',stamp:'',eol:row.eol||'\n',bom:row.bom===true},row.text??file?.text,row.line)
      if(!file)Object.assign(tab,{version:null,stamp:null,conflict:row.version?'missing':undefined,dirty:true})
      else if(row.text!==undefined&&row.version!==file.version&&tab.dirty)tab.conflict=file
      project.tabs.push(tab)
    }
    project.active=project.tabs.some(tab=>tab.path===kept?.active)?kept!.active:project.tabs[0]?.path||''
    update()
  })()
}
// Called by the window before it closes. Only projects with a pending write have something new.
window.flushEditor=async()=>{
  for(const project of projects.values())if(project.timer){
    window.clearTimeout(project.timer);project.timer=undefined
    await window.hermes.editor('drafts',project.folder,snapshot(project)).catch(()=>{})
  }
}
window.saveEditor=folder=>saveAll(projectFor(folder))

export const track=(tab:Tab,from:number,to:number)=>{ranges={tab,from,to};return ranges}
export const untrack=()=>{ranges=undefined}
export function moved(project:Project,from:string,to:string){
  for(const tab of project.tabs)if(tab.path===from||tab.path.startsWith(from+'/')){
    const active=project.active===tab.path
    tab.path=to+tab.path.slice(from.length)
    if(active)project.active=tab.path
    loadLanguage(tab)
  }
  remember(project);update()
}
