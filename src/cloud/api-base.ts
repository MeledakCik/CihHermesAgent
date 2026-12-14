export function cloudApiBase(value: string | undefined, development: boolean) {
  const raw = value?.trim()
  if (!raw) return development ? '/api' : 'https://cikharmes-be.vercel.app/api'
  if (raw === '/api') return development ? '/api' : ''
  try {
    const url = new URL(raw)
    const local = development && url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)
    if ((!local && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash) return ''
    return url.origin + (url.pathname === '/' ? '/api' : url.pathname.replace(/\/+$/, ''))
  } catch { return '' }
}
