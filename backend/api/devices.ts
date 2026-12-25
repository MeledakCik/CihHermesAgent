import { createHash } from 'node:crypto'
import { betaUser, json, overLimit, readJson, safeText, serve } from '../lib/cloud.js'

// The devices signed in to one Google account, so the owner can check their sessions.
// A device sends a random install id (stored hashed), its name, app version and the names of the
// model providers connected there. Keys, tokens and logins of those providers are never sent.
const providerNames = new Set(['codex', 'copilot', 'claude', 'gemini', 'openai', 'deepseek', 'mistral', 'xai', 'groq', 'openrouter', 'nous', 'local', 'hermes'])
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i
const hashed = (id: string) => createHash('sha256').update('cikharmes-device:' + id.toLowerCase()).digest('hex')

async function handler(request: Request) {
  try {
    const auth = await betaUser(request)
    if (auth instanceof Response) return auth
    const table = () => auth.supabase.from('cloud_devices')

    if (request.method === 'GET') {
      const current = new URL(request.url).searchParams.get('current') || ''
      const { data, error } = await table()
        .select('id, hwid_hash, name, app_version, platform, providers, last_seen_at, created_at')
        .eq('user_id', auth.user.id).order('last_seen_at', { ascending: false }).limit(50)
      if (error) return json({ error: 'devices_read_failed' }, 500)
      const mine = uuid.test(current) ? hashed(current) : ''
      return json({ data: (data || []).map(row => ({
        id: row.id, name: row.name || 'Perangkat tanpa nama', appVersion: row.app_version || '', platform: row.platform || '',
        providers: Array.isArray(row.providers) ? row.providers : [], lastSeenAt: row.last_seen_at, createdAt: row.created_at,
        current: Boolean(mine) && row.hwid_hash === mine,
      })) })
    }

    if (request.method === 'POST') {
      const sent=await readJson(request,4000)
      if(sent instanceof Response)return sent
      const body=sent.value as Record<string, unknown> | null
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json({ error: 'invalid_json' }, 400)
      if (typeof body.deviceId !== 'string' || !uuid.test(body.deviceId)) return json({ error: 'invalid_device_id' }, 400)
      const providers = Array.isArray(body.providers) ? [...new Set(body.providers.filter((p): p is string => typeof p === 'string' && providerNames.has(p)))] : []
      const { error } = await table().upsert({
        user_id: auth.user.id,
        hwid_hash: hashed(body.deviceId),
        name: safeText(body.name, 80) || null,
        app_version: safeText(body.appVersion, 32) || null,
        platform: safeText(body.platform, 32) || null,
        providers,
        last_seen_at: new Date().toISOString(),
      }, { onConflict: 'user_id,hwid_hash' })
      if (overLimit(error)) return json({ error: 'quota_exceeded' }, 409)
      if (error) return json({ error: 'device_write_failed' }, 500)
      return json({ data: { saved: true } })
    }

    if (request.method === 'DELETE') {
      const id = new URL(request.url).searchParams.get('id') || ''
      if (!uuid.test(id)) return json({ error: 'invalid_id' }, 400)
      const { error } = await table().delete().eq('user_id', auth.user.id).eq('id', id)
      if (error) return json({ error: 'device_delete_failed' }, 500)
      return json({ data: { removed: true } })
    }
    return json({ error: 'method_not_allowed' }, 405)
  } catch {
    return json({ error: 'cloud_unavailable' }, 503)
  }
}
export default {fetch:serve(handler)}
