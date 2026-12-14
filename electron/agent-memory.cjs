const fs = require('node:fs/promises')
const path = require('node:path')

function workspaceKey(folder) {
  return require('node:crypto').createHash('sha256').update(path.resolve(folder).toLowerCase()).digest('hex')
}

async function loadAgentMemory(file, folder) {
  try {
    const store = JSON.parse(await fs.readFile(file, 'utf8'))
    return store[workspaceKey(folder)] || { tools:[], lessons:[], failures:[], preferences:[] }
  } catch { return { tools:[], lessons:[], failures:[], preferences:[] } }
}

async function saveAgentMemory(file, folder, patch) {
  let store = {}
  try { store = JSON.parse(await fs.readFile(file, 'utf8')) } catch {}
  const key = workspaceKey(folder)
  const previous = store[key] || { tools:[], lessons:[], failures:[], preferences:[] }
  store[key] = {
    tools:[...(patch.tools||previous.tools||[])].slice(-250),
    lessons:[...(patch.lessons||previous.lessons||[])].slice(-500),
    failures:[...(patch.failures||previous.failures||[])].slice(-250),
    preferences:[...(patch.preferences||previous.preferences||[])].slice(-250),
  }
  await fs.mkdir(path.dirname(file), { recursive:true })
  await fs.writeFile(file, JSON.stringify(store,null,2), { encoding:'utf8', mode:0o600 })
  return store[key]
}

module.exports = { loadAgentMemory, saveAgentMemory, workspaceKey }
