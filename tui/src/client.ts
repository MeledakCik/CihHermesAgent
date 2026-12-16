// Connects to the Cik Hermes desktop app over its private local pipe (see electron/tui-bridge.cjs).
// Newline-delimited JSON, like the gateway of NousResearch hermes-agent's ui-tui (MIT).
import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {createHmac, randomUUID} from 'node:crypto'
import {EventEmitter} from 'node:events'

export type Discovery = {pipe: string; key: string; pid: number; version: string}

export function discoveryFile() {
  if (process.env.CIKHERMES_TUI_FILE) return process.env.CIKHERMES_TUI_FILE
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  return path.join(base, 'CikHermes', 'tui.json')
}

export function readDiscovery(): Discovery | null {
  try {
    const data = JSON.parse(fs.readFileSync(discoveryFile(), 'utf8'))
    return typeof data?.pipe === 'string' && typeof data?.key === 'string' ? data : null
  } catch {
    return null
  }
}

export class Client extends EventEmitter {
  private socket?: net.Socket
  private pending = new Map<string, {resolve: (v: any) => void; reject: (e: Error) => void}>()
  version = ''

  connect(found: Discovery): Promise<void> {
    return new Promise((resolve, reject) => {
      let buffer = ''
      let ready = false
      const socket = net.createConnection(found.pipe)
      this.socket = socket
      socket.setEncoding('utf8')
      const fail = () => {
        if (!ready) reject(new Error('Cik Hermes belum jalan di laptop ini.'))
        else this.emit('closed')
        for (const p of this.pending.values()) p.reject(new Error('Koneksi ke Cik Hermes terputus.'))
        this.pending.clear()
      }
      socket.on('error', () => {})
      socket.on('close', fail)
      socket.on('data', (chunk: string) => {
        buffer += chunk
        let at
        while ((at = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, at)
          buffer = buffer.slice(at + 1)
          let msg: any
          try { msg = JSON.parse(line) } catch { continue }
          if (msg.hello) {
            this.version = msg.version || ''
            socket.write(JSON.stringify({auth: createHmac('sha256', found.key).update(msg.nonce).digest('hex')}) + '\n')
          } else if (msg.ready) {
            ready = true
            resolve()
          } else if (msg.event) {
            this.emit(msg.event, msg.data)
          } else if (msg.id && this.pending.has(msg.id)) {
            const p = this.pending.get(msg.id)!
            this.pending.delete(msg.id)
            if (msg.error) p.reject(new Error(msg.error))
            else p.resolve(msg.result)
          }
        }
      })
    })
  }

  call<T = any>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = randomUUID()
    return new Promise((resolve, reject) => {
      if (!this.socket || this.socket.destroyed) return reject(new Error('Koneksi ke Cik Hermes terputus.'))
      this.pending.set(id, {resolve, reject})
      this.socket.write(JSON.stringify({id, method, params}) + '\n')
    })
  }

  close() { this.socket?.end() }
}
