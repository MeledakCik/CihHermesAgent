// What accounts may teach each other: which general words in a request went with which built-in look-up tools, and
// whether that worked. Both lists are fixed, so no sentence, name, file or path can be in a vote.
// Same lists as electron/shared-terms.json. scripts/test-shared-learning.cjs compares both.
export const words=["baca","banding","baris","berat","berubah","buat","cari","catatan","cek","css","csv","daftar","data","dimana","error","excel","file","folder","fungsi","gambar","git","halaman","hitung","html","jalan","jelas","json","judul","kelas","kode","kolom","komponen","lacak","laporan","laptop","log","nilai","paket","panduan","penjualan","perbaiki","port","program","proyek","readme","ringkas","siswa","skill","skrip","soal","struktur","tabel","teks","terakhir","todo","ubah","uji","versi"]
export const tools=["file.read","file.find","file.list","text.search","todo.list","code.outline","code.map","kode.fungsi","git.status","git.log","git.changes","git.show","port.list","note.find","data.ringkas","data.banding","it.log","gambar.baca","gambar.banding","guru.nilai","guru.soal","project.scripts","proses.daftar","skill.daftar","skill.lihat","rilis.cek","council.reference","tulis.statistik"]
export type Vote={words:string[],steps:string[],good:number,bad:number}
export type Route={words:string[],steps:string[]}
const only=(v:object,fields:string[])=>Object.keys(v).every(k=>fields.includes(k))
const list=(v:unknown,allowed:string[],min:number,max:number):v is string[]=>Array.isArray(v)&&v.length>=min&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>allowed.includes(x))
const count=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0&&Number(n)<=20
export const validVote=(value:unknown):value is Vote=>{
  const v=value as Vote
  return !!v&&typeof v==='object'&&!Array.isArray(v)&&only(v,['words','steps','good','bad'])&&list(v.words,words,2,5)&&[...v.words].sort().join()===v.words.join()&&
    list(v.steps,tools,1,3)&&count(v.good)&&count(v.bad)&&v.good+v.bad>0
}
export const validVotes=(value:unknown):value is {votes:Vote[]}=>!!value&&typeof value==='object'&&only(value,['votes'])&&
  Array.isArray((value as {votes:unknown}).votes)&&(value as {votes:unknown[]}).votes.length>0&&(value as {votes:unknown[]}).votes.length<=60&&(value as {votes:unknown[]}).votes.every(validVote)
export const validChoice=(value:unknown):value is {on:boolean}=>!!value&&typeof value==='object'&&only(value,['on'])&&typeof (value as {on:unknown}).on==='boolean'
export const patternOf=(v:Route)=>v.words.join('+')+'>'+v.steps.join('+')
export function routeOf(pattern:string):Route|null{
  const [left='',right='']=pattern.split('>')
  const route={words:left.split('+'),steps:right.split('+')}
  return validVote({...route,good:1,bad:0})?route:null
}
// One account is one voice, however often it repeats something. Five accounts must agree, and at least four in five.
export const agree={accounts:5,share:0.8,days:3}
