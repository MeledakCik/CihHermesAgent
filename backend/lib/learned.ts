import { requestText } from './privacy.js'

// What Cik Hermes learned by itself, per account: “this sentence means that sentence”, or one of the fixed answer styles.
// A cancelled lesson keeps only its id and time, so other devices of the account drop it too. Its wording is gone.
export type Learned={id:string,at:number}&(
  {gone:true,forget?:boolean}|{kind:'kalimat',said:string,means:string,taught:boolean}|{kind:'gaya',key:string})
const styles=['singkat','rinci','santai','mudah']
const only=(v:object,fields:string[])=>Object.keys(v).every(k=>fields.includes(k))
export function validLearned(value:unknown):value is Learned{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const v=value as Record<string,unknown>
  if(typeof v.id!=='string'||!/^[0-9a-f]{64}$/.test(v.id)||!Number.isSafeInteger(v.at)||Number(v.at)<1)return false
  if(v.gone!==undefined)return v.gone===true&&only(v,['id','at','gone','forget'])&&(v.forget===undefined||typeof v.forget==='boolean')
  if(v.kind==='gaya')return only(v,['id','at','kind','key'])&&styles.includes(String(v.key))
  return v.kind==='kalimat'&&only(v,['id','at','kind','said','means','taught'])&&requestText(v.said)&&requestText(v.means)&&typeof v.taught==='boolean'
}
export const validBatch=(value:unknown):value is {rows:Learned[]}=>!!value&&typeof value==='object'&&only(value,['rows'])&&
  Array.isArray((value as {rows:unknown}).rows)&&(value as {rows:unknown[]}).rows.length<=60&&(value as {rows:unknown[]}).rows.every(validLearned)
