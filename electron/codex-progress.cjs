const path = require('node:path')
const kinds = {
  command_execution:['terminal','Perintah CLI'], mcp_tool_call:['agent','Tool MCP'],
  file_change:['file','Perubahan file'], web_search:['browser','Pencarian web'],
}
function codexProgress(record, workspace) {
  const item = record?.item
  if (!item || !['item.started','item.completed'].includes(record.type) || !Object.hasOwn(kinds,item.type)) return null
  const [kind, label] = kinds[item.type]
  const complete = record.type === 'item.completed'
  const failed = item.status === 'failed' || item.status === 'error' || (Number.isInteger(item.exit_code) && item.exit_code !== 0)
  const files = complete && !failed && item.type === 'file_change' && Array.isArray(item.changes) ? item.changes.filter(c => c.kind !== 'delete' && typeof c.path === 'string').flatMap(change => {
    const relative = path.relative(workspace, path.resolve(workspace,change.path))
    return relative && !path.isAbsolute(relative) && !relative.startsWith('..' + path.sep) && relative !== '..' ? [relative.slice(0,260)] : []
  }).slice(0,24) : []
  return {kind, label:label + (failed ? ' · gagal' : complete ? ' · selesai' : ' · berjalan'),files}
}
module.exports = {codexProgress}
