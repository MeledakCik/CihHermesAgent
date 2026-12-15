import { archive } from '../lib/training.js'
import { json, limitedUser } from '../lib/cloud.js'

async function handler(request: Request) {
  if (request.method === 'OPTIONS') return json({}, 204)
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405)

  try {
    const auth = await limitedUser(request)
    if (auth instanceof Response) return auth

    const { data, error } = await auth.supabase
      .from('portal_profiles')
      .select('user_id, display_name, access_status')
      .eq('user_id', auth.user.id)
      .maybeSingle()

    if (error) return json({ error: 'profile_read_failed', code: error.code }, 500)
    if (!data) return json({ error: 'profile_missing' }, 404)

    return json({
      data: {
        userId: data.user_id,
        displayName: data.display_name,
        accessStatus: data.access_status,
        trainingStore: archive() ? 'turso' : undefined,
        trainingVersion: archive() ? 2 : undefined,
        toolStore: archive() ? 1 : undefined,
        errorReports: archive() ? 1 : undefined,
      },
    })
  } catch {
    return json({ error: 'cloud_unavailable' }, 503)
  }
}
export default {fetch:handler}
