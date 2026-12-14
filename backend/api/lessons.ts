import { betaUser, json, safeNumber, safeText } from '../lib/cloud.js'
import { capacityFailure, mergeLessons, overflow } from '../lib/overflow.js'
import { archive } from '../lib/training.js'

async function handler(request: Request) {
  if (request.method === 'OPTIONS') return json({}, 204)
  if (!['GET','POST','DELETE'].includes(request.method)) return json({error:'method_not_allowed'},405)

  try {
    const auth = await betaUser(request, request.method === 'DELETE' ? 'remove' : 'api')
    if (auth instanceof Response) return auth
    const params = new URL(request.url).searchParams
    // Turso keeps training and memory. Supabase rows from older versions are still read and copied over.
    const store = archive()

    if (request.method === 'GET') {
      let query = auth.supabase
        .from('cloud_lessons')
        .select('id, user_id, workspace_path, pattern, instruction, success, uses, updated_at')
        .eq('user_id', auth.user.id)
      if (params.has('workspace')) query = query.eq('workspace_path', params.get('workspace') || '')
      const { data, error } = await query.order('updated_at', { ascending: false })
        .limit(500)
      const spare=overflow()
      if (error && !store && (!capacityFailure(error) || !spare)) return json({ error: 'lessons_read_failed', code: error.code }, 500)
      const older = await spare?.list(auth.user.id,params.get('workspace')).catch(()=>null)
      if (error && !older && !store) return json({error:'storage_unavailable'},503)
      const current = await store?.listLessons(auth.user.id,params.get('workspace'))
      if (store && current) {
        const known = new Map(current.map(row=>[JSON.stringify([row.workspace_path,row.pattern]),Date.parse(row.updated_at)]))
        const missing = mergeLessons(data || [],older || []).filter(row=>!(known.get(JSON.stringify([row.workspace_path,row.pattern]))! >= Date.parse(row.updated_at)))
        await store.saveLessons(missing.map(({id:_,...row})=>({...row,updated_at:new Date(row.updated_at).toISOString()}))).catch(()=>{})
      }
      const extra = older || current ? [...(older || []),...(current || [])] : null
      return json({ backup: extra ? 'ready' : spare ? 'unavailable' : 'disabled', data: mergeLessons(data || [],extra || []).map(row => ({
        id: row.id,
        workspacePath: row.workspace_path,
        pattern: row.pattern,
        instruction: row.instruction,
        success: row.success,
        uses: row.uses,
        updatedAt: row.updated_at,
      })) })
    }

    if (request.method === 'POST') {
      const raw = await request.text()
      if (raw.length > 1_500_000) return json({error:'too_large'},413)
      let body: { lessons?: unknown[] } | null = null
      try { body = JSON.parse(raw) } catch { /* answered below */ }
      if (!Array.isArray(body?.lessons) || body.lessons.length > 500) return json({error:'invalid_lessons'},400)
      const lessons = body.lessons
      const rows = lessons.map((raw) => {
        const lesson = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {}
        return {
          user_id: auth.user.id,
          workspace_path: safeText(lesson.workspacePath, 1024),
          pattern: safeText(lesson.pattern, 500),
          instruction: safeText(lesson.instruction, 2000),
          success: lesson.success === true,
          uses: safeNumber(lesson.uses, 0, 100_000),
          updated_at: new Date().toISOString(),
        }
      })
      if (rows.some(row => !row.workspace_path || !row.pattern || !row.instruction)) return json({error:'invalid_lesson'},400)

      if (store) {
        await store.saveLessons(rows)
        return json({ data: { synced: rows.length, storage:'turso' } })
      }
      if (rows.length) {
        const { error } = await auth.supabase.from('cloud_lessons').upsert(rows, { onConflict: 'user_id,workspace_path,pattern' })
        if (error && capacityFailure(error)) {
          const spare=overflow()
          if (!spare) return json({error:'storage_full'},507)
          await spare.save(rows)
          return json({data:{synced: rows.length, storage:'turso'}})
        }
        if (error) return json({ error: 'lessons_write_failed', code: error.code }, 500)
      }
      return json({ data: { synced: rows.length, storage:'supabase' } })
    }

    if (request.method === 'DELETE') {
      const url = new URL(request.url)
      const workspace = url.searchParams.get('workspace') || ''
      if (!workspace.trim()) return json({error:'workspace_required'},400)
      let query = auth.supabase.from('cloud_lessons').delete().eq('user_id', auth.user.id).eq('workspace_path', workspace)
      if (params.has('pattern')) query = query.eq('pattern', params.get('pattern') || '')
      const { error } = await query
      if (error) return json({ error: 'lessons_delete_failed', code: error.code }, 500)
      await overflow()?.remove(auth.user.id,workspace,params.get('pattern'))
      await store?.removeLessons(auth.user.id,workspace,params.get('pattern'))
      return json({ data: { deleted: true } })
    }

    return json({ error: 'method_not_allowed' }, 405)
  } catch (error) {
    if ((error as Error)?.message === 'quota_exceeded') return json({error:'quota_exceeded'},409)
    return json({ error: 'cloud_unavailable' }, 503)
  }
}
export default {fetch:handler}
