async function createTursoAdapter({ url, authToken }) {
  const configured = typeof url === 'string' && /^libsql:/i.test(url)
  if (!configured) return { available:false, sync:async()=>({synced:false,reason:'Turso belum dikonfigurasi.'}) }
  if (!authToken) throw new Error('Turso auth token belum tersedia.')

  let client
  async function getClient() {
    if (!client) {
      const { createClient } = require('@libsql/client')
      client = createClient({ url, authToken })
    }
    return client
  }

  async function sync(store) {
    const db = await getClient()
    await db.execute(`CREATE TABLE IF NOT EXISTS cikharmes_lessons (
      id TEXT PRIMARY KEY,
      workspace_path TEXT NOT NULL,
      pattern TEXT NOT NULL,
      instruction TEXT NOT NULL,
      success INTEGER NOT NULL,
      uses INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`)
    await db.execute(`CREATE TABLE IF NOT EXISTS cikharmes_tools (
      name TEXT PRIMARY KEY,
      kind TEXT NOT NULL,
      description TEXT NOT NULL,
      reusable INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`)

    let records = 0
    for (const lesson of (store?.lessons || []).slice(0,1000)) {
      await db.execute({
        sql:'INSERT INTO cikharmes_lessons (id,workspace_path,pattern,instruction,success,uses,updated_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET workspace_path=excluded.workspace_path, pattern=excluded.pattern, instruction=excluded.instruction, success=excluded.success, uses=excluded.uses, updated_at=excluded.updated_at',
        args:[lesson.id || 'lesson-' + records, lesson.workspacePath || '', lesson.pattern || '', lesson.instruction || '', lesson.success ? 1 : 0, lesson.uses || 0, lesson.updatedAt || Date.now()],
      })
      records++
    }
    for (const tool of (store?.tools || []).slice(0,250)) {
      await db.execute({ sql:'INSERT INTO cikharmes_tools (name,kind,description,reusable,updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(name) DO UPDATE SET kind=excluded.kind, description=excluded.description, reusable=excluded.reusable, updated_at=excluded.updated_at', args:[tool.name, tool.kind || 'custom', tool.description || '', tool.reusable === false ? 0 : 1, Date.now()] })
      records++
    }
    await db.execute('SELECT 1')
    return { synced:true, records }
  }

  return { available:true, sync }
}

module.exports = { createTursoAdapter }
