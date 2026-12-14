import { createClient } from '@supabase/supabase-js'
import { addressWait, userWait, type Bucket } from './limit.js'

export const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
  'cache-control': 'no-store',
  'content-type': 'application/json; charset=utf-8',
}

export function json(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: corsHeaders })
}

function serverSupabase(token: string) {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new Error('Supabase belum dikonfigurasi.')
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: {headers:{Authorization:'Bearer ' + token}} })
}

export function tooMany(seconds: number) {
  const response = json({error: 'rate_limited', retryAfter: seconds}, 429)
  response.headers.set('retry-after', String(seconds))
  return response
}

// Verifies the session and counts the request for that account.
export async function limitedUser(request: Request, bucket: Bucket = 'api') {
  const early = addressWait(request)
  if (early) return tooMany(early)
  const auth = await authenticatedUser(request)
  if (!auth) return json({error: 'unauthorized'}, 401)
  const wait = await userWait(auth.user.id, bucket)
  return wait ? tooMany(wait) : auth
}

export async function authenticatedUser(request: Request) {
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  if (!token) return null
  const supabase = serverSupabase(token)
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) return null
  return { supabase, user: data.user }
}

export function safeText(value: unknown, max = 4096) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

export async function betaUser(request: Request, bucket: Bucket = 'api') {
  const auth = await limitedUser(request, bucket)
  if (auth instanceof Response) return auth
  const {data, error} = await auth.supabase.from('portal_profiles')
    .select('access_status').eq('user_id', auth.user.id).maybeSingle()
  if (error) return json({error: 'profile_unavailable'}, 503)
  if (data?.access_status !== 'active') {
    return json({error: data?.access_status === 'suspended' ? 'account_suspended' : 'beta_waitlist'}, 403)
  }
  return auth
}

export function safeNumber(value: unknown, fallback = 0, max = 1_000_000_000) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.trunc(number))) : fallback
}
