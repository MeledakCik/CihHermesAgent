import { betaUser, json, safeNumber, safeText } from '../lib/cloud.js'

async function handler(request: Request) {
  if (request.method === 'OPTIONS') return json({}, 204)
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)

  try {
    const auth = await betaUser(request)
    if (auth instanceof Response) return auth

    const raw = await request.text()
    if (raw.length > 4000) return json({ error: 'too_large' }, 413)
    let body: Record<string, unknown> | null = null
    try { body = JSON.parse(raw) } catch { /* answered below */ }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'invalid_json' }, 400)

    const usage = {
      user_id: auth.user.id,
      provider: safeText(body.provider, 80) || 'unknown',
      model_id: safeText(body.modelId, 160) || null,
      estimated_tokens: safeNumber(body.estimatedTokens, 0, 10_000_000),
      tool_calls: safeNumber(body.toolCalls, 0, 100_000),
      duration_ms: safeNumber(body.durationMs, 0, 86_400_000),
      success: body.success === true,
    }

    if (body.eventId !== undefined && (typeof body.eventId !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(body.eventId))) return json({ error: 'invalid_event_id' }, 400)
    const table = auth.supabase.from('cloud_usage_events')
    const { error } = body.eventId
      ? await table.upsert({...usage, event_id:body.eventId}, {onConflict:'user_id,event_id', ignoreDuplicates:true})
      : await table.insert(usage)
    if (error) return json({ error: 'usage_write_failed', code: error.code }, 500)
    return json({ data: { recorded: true } })
  } catch {
    return json({ error: 'cloud_unavailable' }, 503)
  }
}
export default {fetch:handler}
