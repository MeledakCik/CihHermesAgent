const path=require('node:path')
const tools=require('./workspace-tools.cjs')
const {scan}=require('./project-scan.cjs')
const terms=require('./knowledge-terms.json')
// The profile is built only from names in knowledge-terms.json. File names, private
// package names, script contents and source code never become part of it.
const languages=new Map(Object.entries({js:'JavaScript',mjs:'JavaScript',cjs:'JavaScript',jsx:'JavaScript',ts:'TypeScript',tsx:'TypeScript',mts:'TypeScript',py:'Python',go:'Go',rs:'Rust',java:'Java',kt:'Kotlin',kts:'Kotlin',php:'PHP',rb:'Ruby',c:'C',h:'C',cpp:'C++',cc:'C++',hpp:'C++',cs:'C#',swift:'Swift',dart:'Dart',vue:'Vue',svelte:'Svelte',html:'HTML',css:'CSS',scss:'CSS',sql:'SQL',sh:'Shell',ps1:'PowerShell',md:'Markdown',json:'JSON',yml:'YAML',yaml:'YAML'}))
const packages=new Map(Object.entries({'@modelcontextprotocol/sdk':'mcp','pg':'postgres','mysql2':'mysql','better-sqlite3':'sqlite','mongodb':'mongoose','ioredis':'redis','drizzle-orm':'drizzle','react-native':'react-native','socket.io-client':'socket.io','psycopg2':'postgres','psycopg2-binary':'postgres','sklearn':'scikit-learn','actix-web':'actix'}))
const managers=new Map(Object.entries({'package-lock.json':'npm','pnpm-lock.yaml':'pnpm','yarn.lock':'yarn','bun.lock':'bun','bun.lockb':'bun','requirements.txt':'pip','poetry.lock':'poetry','Cargo.toml':'cargo','go.mod':'go','composer.json':'composer'}))
const known=new Set(terms.stack)
function library(name){
  const value=String(name).toLowerCase()
  if(packages.has(value))return packages.get(value)
  const [scope,item]=value.startsWith('@')?value.slice(1).split('/'):['',value]
  return [item,scope].find(part=>part&&known.has(part))
}
const pick=(allowed,found,max)=>allowed.filter(x=>found.has(x)).slice(0,max)
async function collect({folder,signal=new AbortController().signal,valid=()=>true}){
  const {names}=await scan({folder,signal,valid},{entries:8000,depth:10})
  const count=new Map(),layout=new Set(),found=new Set(),stack=new Set(),scripts=new Set()
  let tests=0
  for(const name of names){
    const parts=name.split('/'),file=parts.at(-1)
    const language=languages.get(path.extname(file).slice(1).toLowerCase())
    if(language)count.set(language,(count.get(language)||0)+1)
    if(/(?:^test[-_].+|[._-](?:test|spec))\.[a-z]+$/i.test(file))tests++
    if(parts.length===1&&managers.has(file))found.add(managers.get(file))
    for(const dir of parts.slice(0,-1).slice(0,2))layout.add(dir.toLowerCase())
  }
  const read=async name=>{
    const at=path.join(folder,path.dirname(name))
    return tools.preview(at,path.basename(name),true).catch(()=>'')
  }
  for(const name of names.filter(n=>/^(?:[^/]+\/)?package\.json$/.test(n)).slice(0,6)){
    let manifest
    try{manifest=JSON.parse((await read(name)).replace(/^﻿/,''))}catch{continue}
    if(!manifest||typeof manifest!=='object')continue
    for(const key of Object.keys({...manifest.dependencies,...manifest.devDependencies})){const item=library(key);if(item)stack.add(item)}
    for(const key of Object.keys(manifest.scripts||{}))scripts.add(key.split(':')[0].toLowerCase())
  }
  for(const name of names.filter(n=>/^(?:requirements\.txt|pyproject\.toml|go\.mod|Cargo\.toml|composer\.json)$/.test(n)))
    for(const word of (await read(name)).slice(0,60000).match(/[@A-Za-z][\w@./-]*/g)||[]){
      const item=library(word)||word.toLowerCase().split('/').map(library).find(Boolean)
      if(item)stack.add(item)
    }
  signal.throwIfAborted()
  if(!names.length)return null
  return {languages:[...count].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,8),
    stack:pick(terms.stack,stack,40),scripts:pick(terms.scripts,scripts,20),layout:pick(terms.layout,layout,30),managers:pick(terms.managers,found,9),
    tests,size:names.length<200?'small':names.length<2000?'medium':'large'}
}
const sizes={small:'kecil',medium:'sedang',large:'besar'}
function describe(p){
  if(!p)return ''
  return [p.languages.length?'Bahasa: '+p.languages.slice(0,5).map(([n,c])=>n+' '+c+' file').join(', '):'',
    p.stack.length?'Teknologi: '+p.stack.slice(0,18).join(', '):'',p.layout.length?'Folder: '+p.layout.slice(0,14).join(', '):'',
    p.scripts.length?'Jenis skrip: '+p.scripts.join(', ')+(p.managers.length?' ('+p.managers.join(', ')+')':''):'',
    'Ukuran: '+sizes[p.size]+' · '+(p.tests?p.tests+' file tes':'belum ada file tes yang dikenali')].filter(Boolean).join('\n')
}
module.exports={collect,describe,library}
