import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import health from '../.build/api/health.js'
import me from '../.build/api/me.js'
import usage from '../.build/api/usage.js'
import training from '../.build/api/training.js'
import lessons from '../.build/api/lessons.js'
import tools from '../.build/api/tools.js'

const routes = new Map([['/',health],['/api/health',health],['/api/me',me],['/api/usage',usage],['/api/lessons',lessons],['/api/training',training],['/api/tools',tools]])
const port = Number(process.env.PORT || 3000)
const server = createServer(async (input, output) => {
  try {
    const url = new URL(input.url, 'http://127.0.0.1')
    const route = routes.get(url.pathname)
    if (!route) { output.writeHead(404).end(); return }
    const init = {method:input.method, headers:new Headers(input.headers)}
    if (!['GET','HEAD'].includes(input.method)) {
      init.body = Readable.toWeb(input)
      init.duplex = 'half'
    }
    const response = await route.fetch(new Request(url,init))
    output.writeHead(response.status, Object.fromEntries(response.headers))
    output.end(Buffer.from(await response.arrayBuffer()))
  } catch {
    output.writeHead(500,{'content-type':'application/json'}).end('{"error":"server_error"}')
  }
})
server.listen(port,'127.0.0.1',()=>console.log('CikHarmes API · http://127.0.0.1:' + server.address().port + '/api/health'))
