import { json, serve } from '../lib/cloud.js'

function handler(request: Request) {
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405)
  return json({ service: 'cikharmes-cloud', status: 'ok', version: '1.5.4' })
}
export default {fetch:serve(handler)}
