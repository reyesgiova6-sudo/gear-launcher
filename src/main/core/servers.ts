import { promises as fs } from 'node:fs'
import { createConnection } from 'node:net'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { instanceDir } from './paths'
import { parseNbt } from './nbt'
import type { ServerInfo, ServerStatus } from '../../shared/types'

/** Lee servers.dat (NBT comprimido) de la instancia. */
export async function listServers(instanceId: string): Promise<ServerInfo[]> {
  try {
    const raw = await fs.readFile(join(instanceDir(instanceId), 'servers.dat'))
    const parsed = parseNbt(gunzipSync(raw)) as { servers?: unknown }
    const entries = Array.isArray(parsed?.servers) ? parsed.servers : []
    return entries
      .map((entry) => {
        const server = entry as { name?: unknown; ip?: unknown; icon?: unknown }
        const ip = typeof server.ip === 'string' ? server.ip : ''
        return {
          name: typeof server.name === 'string' && server.name ? server.name : ip,
          ip,
          icon: typeof server.icon === 'string' && server.icon.startsWith('data:image') ? server.icon : undefined
        }
      })
      .filter((server) => Boolean(server.ip))
  } catch {
    return []
  }
}

function writeVarInt(value: number): Buffer {
  const bytes: number[] = []
  let current = value >>> 0
  do {
    let byte = current & 0x7f
    current >>>= 7
    if (current !== 0) byte |= 0x80
    bytes.push(byte)
  } while (current !== 0)
  return Buffer.from(bytes)
}

function readVarInt(buffer: Buffer, offset = 0): { value: number; size: number } | null {
  let value = 0
  let size = 0
  let byte = 0
  do {
    if (offset + size >= buffer.length) return null
    byte = buffer[offset + size]
    value |= (byte & 0x7f) << (7 * size)
    size++
    if (size > 5) return null
  } while (byte & 0x80)
  return { value, size }
}

function packet(id: number, payload: Buffer): Buffer {
  const body = Buffer.concat([writeVarInt(id), payload])
  return Buffer.concat([writeVarInt(body.length), body])
}

function parseMotd(description: unknown): string {
  if (typeof description === 'string') return description
  if (description && typeof description === 'object') {
    const node = description as { text?: string; extra?: unknown[] }
    const extra = Array.isArray(node.extra)
      ? node.extra
          .map((part) => (part && typeof part === 'object' ? (part as { text?: string }).text : ''))
          .join('')
      : ''
    return `${node.text || ''}${extra}`.trim()
  }
  return ''
}

export function pingServer(host: string, port: number, timeoutMs = 3500): Promise<ServerStatus> {
  return new Promise((resolve) => {
    const started = Date.now()
    let settled = false
    let buffer = Buffer.alloc(0)
    const finish = (status: ServerStatus): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      socket.destroy()
      resolve(status)
    }
    const socket = createConnection({ host, port })
    const timer = setTimeout(
      () => finish({ name: host, ip: `${host}:${port}`, online: false, error: 'Sin respuesta' }),
      timeoutMs
    )

    socket.on('connect', () => {
      const hostBuffer = Buffer.from(host, 'utf8')
      const handshakePayload = Buffer.concat([
        writeVarInt(0), // protocolo 0: el ping de estado no depende de la versión
        writeVarInt(hostBuffer.length),
        hostBuffer,
        Buffer.from([(port >> 8) & 0xff, port & 0xff]),
        writeVarInt(1)
      ])
      socket.write(packet(0x00, handshakePayload))
      socket.write(packet(0x00, Buffer.alloc(0)))
    })

    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk])
      const length = readVarInt(buffer, 0)
      if (!length) return
      if (buffer.length < length.size + length.value) return
      const body = buffer.subarray(length.size, length.size + length.value)
      const id = readVarInt(body, 0)
      if (!id) return
      let offset = id.size
      const jsonLength = readVarInt(body, offset)
      if (!jsonLength) return
      offset += jsonLength.size
      const text = body.toString('utf8', offset, offset + jsonLength.value)
      try {
        const data = JSON.parse(text) as {
          description?: unknown
          players?: { online?: number; max?: number }
          version?: { name?: string }
          favicon?: string
        }
        finish({
          name: host,
          ip: `${host}:${port}`,
          online: true,
          motd: parseMotd(data.description),
          players: {
            online: Number(data.players?.online) || 0,
            max: Number(data.players?.max) || 0
          },
          version: data.version?.name,
          ping: Date.now() - started
        })
      } catch {
        finish({ name: host, ip: `${host}:${port}`, online: false, error: 'Respuesta inválida' })
      }
    })

    socket.on('error', () => {
      finish({ name: host, ip: `${host}:${port}`, online: false, error: 'No se pudo conectar' })
    })
  })
}

export async function pingServers(servers: ServerInfo[]): Promise<ServerStatus[]> {
  const results: ServerStatus[] = []
  const queue = [...servers]
  const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
    while (queue.length) {
      const server = queue.shift()
      if (!server) break
      const [host, portText] = server.ip.split(':')
      const port = Number(portText) || 25565
      const status = await pingServer(host, port)
      results.push({ ...server, ...status, name: server.name || status.name })
    }
  })
  await Promise.all(workers)
  return results.sort((a, b) => (a.name || '').localeCompare(b.name || ''))
}
