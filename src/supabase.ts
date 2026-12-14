import { createClient, type SupportedStorage } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || ''
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || ''

export const supabaseConfigured = Boolean(supabaseUrl && publishableKey)

const secureStorage: SupportedStorage = {
  getItem: (key) => window.hermes.authStorageGet(key),
  setItem: (key, value) => window.hermes.authStorageSet(key, value),
  removeItem: (key) => window.hermes.authStorageRemove(key),
}

export const supabase = supabaseConfigured
  ? createClient(supabaseUrl, publishableKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
        persistSession: true,
        storage: secureStorage,
      },
    })
  : null
