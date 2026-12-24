import {Compartment,EditorState,Prec,type Extension} from '@codemirror/state'
import {EditorView,keymap} from '@codemirror/view'
import {HighlightStyle,LanguageDescription,indentUnit,syntaxHighlighting} from '@codemirror/language'
import {completeAnyWord} from '@codemirror/autocomplete'
import {indentWithTab} from '@codemirror/commands'
import {languages} from '@codemirror/language-data'
import {basicSetup} from 'codemirror'
import {tags as t} from '@lezer/highlight'

export const language=new Compartment()
export const review=new Compartment()

// Colours come from CSS variables, so light and dark follow the app without rebuilding the editor.
const colours=HighlightStyle.define([
  {tag:[t.keyword,t.modifier,t.operatorKeyword],color:'var(--code-key)'},
  {tag:[t.string,t.special(t.string),t.regexp],color:'var(--code-text)'},
  {tag:[t.number,t.bool,t.null,t.atom],color:'var(--code-value)'},
  {tag:[t.comment,t.meta],color:'var(--code-note)',fontStyle:'italic'},
  {tag:[t.function(t.variableName),t.function(t.propertyName),t.labelName],color:'var(--code-call)'},
  {tag:[t.typeName,t.className,t.namespace,t.tagName],color:'var(--code-type)'},
  {tag:[t.propertyName,t.attributeName],color:'var(--code-name)'},
  {tag:t.heading,fontWeight:'600',color:'var(--code-key)'},
  {tag:t.strong,fontWeight:'600'},{tag:t.emphasis,fontStyle:'italic'},
  {tag:[t.link,t.url],color:'var(--code-call)',textDecoration:'underline'},
  {tag:t.invalid,color:'var(--code-bad)'},
])
const look=EditorView.theme({
  '&':{height:'100%',backgroundColor:'transparent',color:'var(--ink)',fontSize:'13px'},
  '&.cm-focused':{outline:'none'},
  '.cm-scroller':{fontFamily:'"Cascadia Mono", Consolas, monospace',lineHeight:'1.6',overflow:'auto'},
  '.cm-content':{caretColor:'var(--blue)',paddingBlock:'8px'},
  '.cm-cursor':{borderLeftColor:'var(--blue)',borderLeftWidth:'2px'},
  '.cm-gutters':{backgroundColor:'transparent',color:'var(--code-line)',border:'0'},
  '.cm-activeLine':{backgroundColor:'color-mix(in srgb,var(--hover) 45%,transparent)'},
  '.cm-activeLineGutter':{backgroundColor:'transparent',color:'var(--ink)'},
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground':{backgroundColor:'color-mix(in srgb,var(--blue) 28%,transparent)'},
  '.cm-selectionMatch':{backgroundColor:'color-mix(in srgb,var(--blue) 15%,transparent)'},
  '.cm-foldPlaceholder':{backgroundColor:'var(--hover)',border:'0',color:'var(--dim)'},
})
const phrases=EditorState.phrases.of({
  Find:'Cari',Replace:'Ganti dengan',next:'berikutnya',previous:'sebelumnya',all:'pilih semua','match case':'besar kecil huruf','by word':'kata utuh',regexp:'regex',
  replace:'ganti','replace all':'ganti semua',close:'tutup','Go to line':'Ke baris',go:'buka','current match':'hasil sekarang','No matches':'Tidak ada hasil',
  'replaced $ matches':'$ hasil diganti','replaced match on line $':'hasil di baris $ diganti','Fold line':'Lipat','Unfold line':'Buka lipatan',
})
export type Keys={save:()=>void;ask:()=>void}
export function extensions(name:string,text:string,keys:Keys,changed:(update:import('@codemirror/view').ViewUpdate)=>void):Extension[]{
  // A file keeps the indentation it already has.
  const tab=/^\t/m.test(text)?'\t':(/^( {2,8})\S/m.exec(text)?.[1]||'  ')
  return [
    Prec.highest(keymap.of([
      {key:'Mod-s',preventDefault:true,run:()=>{keys.save();return true}},
      {key:'Mod-i',preventDefault:true,run:()=>{keys.ask();return true}},
    ])),
    basicSetup,keymap.of([indentWithTab]),indentUnit.of(tab),EditorState.tabSize.of(tab==='\t'?4:tab.length),
    EditorState.languageData.of(()=>[{autocomplete:completeAnyWord}]),
    language.of([]),review.of([]),phrases,look,syntaxHighlighting(colours),
    /\.(?:md|markdown|txt)$/i.test(name)?EditorView.lineWrapping:[],
    EditorView.contentAttributes.of({'aria-label':'Isi '+name}),
    EditorView.updateListener.of(changed),
  ]
}
// Each language is its own small download from disk, loaded only when a file needs it.
export const languageFor=(name:string)=>LanguageDescription.matchFilename(languages,name.split('/').at(-1)||name)
