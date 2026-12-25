import { createClient } from '@supabase/supabase-js'
import { blockedFor, signal, signalFrom, strike, tokenState } from './guard.js'
import { addressWait, userWait, type Bucket } from './limit.js'

export const baseHeaders = {
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'content-type': 'application/json; charset=utf-8',
}

export function json(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: baseHeaders })
}

// The desktop app is a local file, so its origin is "null" or file://. The two others are the development server.
// This keeps other websites from using a visitor's browser against the API. A program that is not a browser can send
// any origin or none, so it is never what decides whether a request is allowed: the session and the limits do that.
const appOrigins = new Set(['null', 'file://', 'http://127.0.0.1:5173', 'http://localhost:5173'])
export function serve(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request) => {
    const origin = request.headers.get('origin')
    if (origin !== null && !appOrigins.has(origin)) {
      await signalFrom('origin', request)
      return json({ error: 'origin_not_allowed' }, 403)
    }
    let response: Response
    try {
      response = request.method === 'OPTIONS' ? json(null, 204) : await handler(request)
    } catch {
      response = json({ error: 'cloud_unavailable' }, 503)
    }
    response.headers.set('vary', 'Origin')
    // The packaged app sends no Origin at all from its local page, and earlier versions were always answered with "*".
    if (origin === null) response.headers.set('access-control-allow-origin', '*')
    else {
      response.headers.set('access-control-allow-origin', origin)
      response.headers.set('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS')
      response.headers.set('access-control-allow-headers', 'authorization, content-type')
      response.headers.set('access-control-expose-headers', 'retry-after')
    }
    return response
  }
}

// Reads a JSON body without ever holding more than the limit, whatever content-length says.
export async function readJson(request: Request, max: number): Promise<{ value: unknown } | Response> {
  const tooLarge = async () => { await signalFrom('size', request); return json({ error: 'too_large' }, 413) }
  if (Number(request.headers.get('content-length')) > max) return tooLarge()
  const chunks: Uint8Array[] = []
  let size = 0
  if (request.body) for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > max) return tooLarge()
    chunks.push(chunk)
  }
  try { return { value: JSON.parse(Buffer.concat(chunks).toString('utf8')) } } catch { return json({ error: 'invalid_json' }, 400) }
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
  if (early) {
    await signalFrom('burst', request)
    return tooMany(early)
  }
  const blocked = blockedFor(request)
  if (blocked) return tooMany(blocked)
  const auth = await authenticatedUser(request)
  if (auth instanceof Response) return auth
  const wait = await userWait(auth.user.id, bucket)
  if (!wait) return auth
  await signal('account', auth.user.id)
  return tooMany(wait)
}

export async function authenticatedUser(request: Request) {
  const authorization = request.headers.get('authorization') || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : ''
  const refused = () => json({error: 'unauthorized'}, 401)
  if (!token) return refused()
  const state = tokenState(token)
  if (state === 'bad') await strike(request)
  if (state !== 'check') return refused()
  const supabase = serverSupabase(token)
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data.user) {
    // The session service being down says nothing about the token.
    if (error && !(error.status && error.status >= 400 && error.status < 500)) return json({error: 'cloud_unavailable'}, 503)
    if (error?.status !== 429) await strike(request)
    return error?.status === 429 ? tooMany(30) : refused()
  }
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

// Raised by the database itself when one account passes its limits, see supabase/migrations/202612260001_account_limits.sql.
export const overLimit = (error: { code?: string } | null) => error?.code === '54000'

export function safeNumber(value: unknown, fallback = 0, max = 1_000_000_000) {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(max, Math.trunc(number))) : fallback
}
