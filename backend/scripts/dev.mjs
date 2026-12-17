import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { readdir } from 'node:fs/promises'

// Keep the dev server on the same handlers as Vercel.
const routes = new Map()
const api = new URL('../.build/api/', import.meta.url)
for (const file of await readdir(new URL('../api/', import.meta.url))) {
  if (!/^[a-z][a-z0-9-]*\.ts$/.test(file)) continue
  const name = file.slice(0, -3)
  routes.set('/api/' + name, (await import(new URL(name + '.js', api))).default)
}
routes.set('/', routes.get('/api/health'))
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
