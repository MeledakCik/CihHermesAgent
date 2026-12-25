// Hides account details that a person typed or that a window shows. Shared by the chat store and computer control.
// Keys and tokens with a recognisable shape. One list for chat, windows, the phone and tool results.
const keyShapes = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/,
  // Some keys have no digits. Keep hyphenated CSS names such as sk-loading-spinner visible.
  /\bsk-(?=[\w-]*\d|(?:proj-)?[a-zA-Z_]{16,})[\w-]{16,}/, /\b(?:sk|rk)_(?:live|test)_\w{12,}/, /\bwhsec_\w{16,}/,
  /\bgsk_\w{16,}/, /\bgh[pousr]_\w{16,}/, /\bgithub_pat_\w{16,}/, /\bglpat-[\w-]{16,}/, /\bnpm_\w{30,}/, /\bhf_\w{24,}/,
  /\b(?:AKIA|ASIA)[A-Z\d]{12,}/, /\bAIza[\w-]{20,}/, /\bGOCSPX-[\w-]{20,}/, /\bya29\.[\w-]{20,}/,
  /\bxox[abeprs]-[\w-]{10,}/, /\bsbp_\w{20,}/, /\bsb_secret_[\w-]{16,}/, /\bSG\.[\w-]{16,}\.[\w-]{16,}/, /\b\d{8,10}:AA[\w-]{30,}/,
  /\beyJ[\w-]{10,}\.[\w-]{10,}(?:\.[\w-]+)?/,
]
const keys = new RegExp(keyShapes.map(rule => rule.source).join('|'), 'g')
// The password inside an address such as postgres://user:password@host, and a token in a query string.
const inAddress = /(\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s:/@]{0,80}:)[^\s@/]{3,200}(?=@)/gi
const inQuery = /([?&](?:access_?token|auth_?token|api_?key|token|secret|sig|signature)=)[^\s&#"']{8,}/gi
const redactKeys = text => String(text || '').replace(keys, '[disamarkan]').replace(inAddress, '$1[disamarkan]').replace(inQuery, '$1[disamarkan]')
const hasKey = text => redactKeys(text) !== String(text || '')

function extractCredentialValues(text) {
  const source = String(text || '')
  const values = new Set()
  for (const match of source.matchAll(/\b(?:password|passwd|pwd|pw|sandi|kata\s+sandi|otp)\b(?:\s*[:=]\s*|\s+)(?:"([^"]*)"|'([^']*)'|([^\s,;]+))/gi)) {
    const value = match[1] ?? match[2] ?? match[3]
    if (value && value.length >= 3) values.add(value)
  }
  for (const match of source.matchAll(/\b(?:username|user\s*name|nim|akun|login)\s+([^\s,;]+)(?=\s*[,;]|\s+(?:password|passwd|pwd|pw|sandi)\b)/gi)) {
    if (match[1] && match[1].length >= 3) values.add(match[1])
  }
  return [...values]
}

function redactCredentialText(text, knownSecrets = []) {
  let safe = String(text || '')
  const secrets = [...new Set([...knownSecrets, ...extractCredentialValues(safe)])]
    .filter((secret) => typeof secret === 'string' && secret.length >= 3)
  for (const secret of secrets) safe = safe.split(secret).join('[disamarkan]')
  safe = safe
    .replace(/(\b(?:password|passwd|pwd|pw|sandi|kata\s+sandi)\b\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1[disamarkan]')
    .replace(/(\b(?:username|user\s*name|nim|akun|login)\s+)[^\s,;]+(?=\s*[,;]|\s+(?:password|passwd|pwd|pw|sandi)\b)/gi, '$1[disamarkan]')
  return redactKeys(safe)
}

module.exports = { extractCredentialValues, redactCredentialText, redactKeys, hasKey }
