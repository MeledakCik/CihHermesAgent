import { corsHeaders, json } from '../lib/cloud.js'

function handler(request: Request) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405)
  return json({ service: 'cikharmes-cloud', status: 'ok', version: '1.5.0' })
}
export default {fetch:handler}
