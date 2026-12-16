// Hides account details that a person typed or that a window shows. Shared by the chat store and computer control.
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
  return safe
}

module.exports = { extractCredentialValues, redactCredentialText }
