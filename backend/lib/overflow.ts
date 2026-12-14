import { createClient, type Client } from '@libsql/client/web'

export type Lesson = {
  id?:string, user_id:string, workspace_path:string, pattern:string, instruction:string,
  success:boolean, uses:number, updated_at:string
}

export function capacityFailure(error: {code:string, message?:string}) {
  return ['53100','53400','25006','507'].includes(error.code) ||
    (!['42501','PGRST301','PGRST302'].includes(error.code) && /disk (?:quota exceeded|full)|no space left on device|database (?:size limit|is read.only)|insufficient storage/i.test(error.message || ''))
}

export function createOverflow(db: Client) {
  let initialized:Promise<unknown> | undefined
  const ready = () => initialized ??= db.execute(`CREATE TABLE IF NOT EXISTS training_overflow (
    owner TEXT NOT NULL, project TEXT NOT NULL, trigger_key TEXT NOT NULL,
    body TEXT NOT NULL, changed TEXT NOT NULL,
    PRIMARY KEY (owner,project,trigger_key))`).catch(e=>{initialized=undefined;throw e})
  return {
    async save(rows:Lesson[]) {
      await ready()
      await db.batch(rows.map(row=>({
        sql:`INSERT INTO training_overflow(owner,project,trigger_key,body,changed) VALUES(?,?,?,?,?)
          ON CONFLICT(owner,project,trigger_key) DO UPDATE SET body=excluded.body,changed=excluded.changed
          WHERE excluded.changed>=training_overflow.changed`,
        args:[row.user_id,row.workspace_path,row.pattern,JSON.stringify(row),row.updated_at]
      })),'write')
    },
    async list(owner:string, project:string|null) {
      await ready()
      const result = await db.execute({
        sql:'SELECT body FROM training_overflow WHERE owner=?'+(project===null?'':' AND project=?')+' ORDER BY changed DESC LIMIT 500',
        args:project===null?[owner]:[owner,project]
      })
      return result.rows.map(r=>JSON.parse(String(r.body)) as Lesson)
        .filter(r=>r.user_id===owner && (project===null || project===r.workspace_path))
    },
    async remove(owner:string, project:string, pattern:string|null) {
      await ready()
      await db.execute({
        sql:'DELETE FROM training_overflow WHERE owner=? AND project=?'+(pattern===null?'':' AND trigger_key=?'),
        args:pattern===null?[owner,project]:[owner,project,pattern]
      })
    },
    async clear(owner:string) {
      await ready()
      await db.execute({sql:'DELETE FROM training_overflow WHERE owner=?',args:[owner]})
    }
  }
}

export function mergeLessons(primary:Lesson[], backup:Lesson[]) {
  const merged = new Map<string,Lesson>()
  for(const row of [...primary,...backup]) {
    const key = JSON.stringify([row.workspace_path,row.pattern])
    const prior = merged.get(key)
    if(!prior || Date.parse(row.updated_at)>Date.parse(prior.updated_at)) merged.set(key,{...row,id:prior?.id || row.id || 'overflow-'+key})
  }
  return Array.from(merged.values()).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at)).slice(0,500)
}

let store:ReturnType<typeof createOverflow> | undefined
export function overflow(){
  const url=process.env.TURSO_DATABASE_URL?.trim()
  const authToken=process.env.TURSO_AUTH_TOKEN?.trim()
  if(!url || !authToken || !/^libsql:\/\/[a-z0-9.-]+\.turso\.io$/i.test(url)) return null
  return store ??= createOverflow(createClient({url,authToken,fetch:(input:RequestInfo|URL,init?:RequestInit)=>
    fetch(input,{...init,signal:AbortSignal.timeout(6000)})}))
}
