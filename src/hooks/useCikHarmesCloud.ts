import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase, supabaseConfigured } from '../supabase'
import type { CloudDevice, CloudLesson, CloudProfile, CloudToolUsage, CloudApiResponse } from '../cloud/types'
import { cloudApiBase } from '../cloud/api-base'

const apiBase = cloudApiBase(import.meta.env.VITE_CIKHARMES_API_URL, import.meta.env.DEV)

export function useCikHarmesCloud(account: string) {
  const [result, setResult] = useState<{ account: string; profile: CloudProfile | null; error: string } | null>(null)
  const configured = Boolean(apiBase) && supabaseConfigured
  const current = configured && account && result?.account === account ? result : null
  const loading = Boolean(configured && account && !current)
  const profile = current?.profile ?? null
  const error = current?.error ?? ''

  const getToken = useCallback(async () => {
    if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
    const { data, error: sessionError } = await supabase.auth.getSession()
    if (sessionError) throw sessionError
    if (!data.session?.access_token) throw new Error('Masuk dengan akun Cik Hermes terlebih dahulu.')
    return data.session.access_token
  }, [])

  const callCloud = useCallback(async <T>(path: string, init: RequestInit = {}) => {
    if (!apiBase) throw new Error('Alamat API cloud belum diatur pada build desktop.')
    const token = await getToken()
    const headers = new Headers(init.headers || {})
    headers.set('authorization', `Bearer ${token}`)
    headers.set('content-type', 'application/json')
    const response = await fetch(`${apiBase}${path}`, { ...init, headers, cache: 'no-store' })
    const payload = await response.json().catch(() => ({ error: 'invalid_response' })) as CloudApiResponse<T>
    if (!response.ok) throw new Error(payload.error || `Cloud request gagal (${response.status}).`)
    return payload.data as T
  }, [getToken])

  const readProfile = useCallback(async (signal?: AbortSignal) => {
    if (!configured || !account) return null
    try {
      const profile = await callCloud<CloudProfile>('/me', { signal })
      return { account, profile, error: '' }
    } catch (cause) {
      return { account, profile: null, error: cause instanceof Error ? cause.message : 'Profil cloud tidak dapat dibaca.' }
    }
  }, [callCloud, account, configured])

  const refresh = useCallback(async () => {
    setResult(await readProfile())
  }, [readProfile])

  useEffect(() => {
    const controller = new AbortController()
    void readProfile(controller.signal).then(next => {
      if (!controller.signal.aborted) setResult(next)
    })
    return () => controller.abort()
  }, [readProfile])

  const recordUsage = useCallback((usage: CloudToolUsage) =>
    callCloud<{ recorded: true }>('/usage', { method: 'POST', body: JSON.stringify(usage) }),
  [callCloud])

  const syncLessons = useCallback((lessons: CloudLesson[]) =>
    callCloud<{ synced: number }>('/lessons', { method: 'POST', body: JSON.stringify({ lessons }) }),
  [callCloud])

  const listLessons = useCallback(() =>
    callCloud<CloudLesson[]>('/lessons'),
  [callCloud])

  // Devices signed in to this account; the install id is sent so the server can mark this device.
  const saveDevice = useCallback((device: { deviceId: string; name: string; appVersion: string; platform: string; providers: string[] }) =>
    callCloud<{ saved: true }>('/devices', { method: 'POST', body: JSON.stringify(device) }),
  [callCloud])

  const listDevices = useCallback((deviceId: string) =>
    callCloud<CloudDevice[]>('/devices?current=' + encodeURIComponent(deviceId)),
  [callCloud])

  const removeDevice = useCallback((id: string) =>
    callCloud<{ removed: true }>('/devices?id=' + encodeURIComponent(id), { method: 'DELETE' }),
  [callCloud])

  return useMemo(() => ({
    loading,
    profile,
    error,
    configured,
    refresh,
    recordUsage,
    syncLessons,
    listLessons,
    saveDevice,
    listDevices,
    removeDevice,
  }), [loading, profile, error, configured, refresh, recordUsage, syncLessons, listLessons, saveDevice, listDevices, removeDevice])
}
