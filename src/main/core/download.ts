import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { dirname } from 'node:path'

export const USER_AGENT = 'GearLauncher/0.1.0 (github.com/reyesgiova6-sudo)'

export async function httpJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...(init?.headers || {}) }
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`)
  return (await res.json()) as T
}

export async function httpText(url: string): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } })
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`)
  return await res.text()
}

export async function exists(path: string): Promise<boolean> {
  try {
    await fs.access(path)
    return true
  } catch {
    return false
  }
}

export function sha1(buffer: Buffer): string {
  return createHash('sha1').update(buffer).digest('hex')
}

export function sha512(buffer: Buffer): string {
  return createHash('sha512').update(buffer).digest('hex')
}

export interface DownloadOptions {
  sha1?: string
  size?: number
  retries?: number
  signal?: AbortSignal
  onProgress?: (received: number, total: number) => void
}

/**
 * Descarga un archivo con reanudación (`Range`), reintentos y verificación de hash.
 * Si el destino ya coincide en tamaño/hash, no descarga nada.
 */
export async function downloadFile(url: string, dest: string, opts: DownloadOptions = {}): Promise<void> {
  const { sha1: expectedSha, size, retries = 4, signal, onProgress } = opts
  const part = `${dest}.part`

  if (await exists(dest)) {
    try {
      const stat = await fs.stat(dest)
      if (size !== undefined && stat.size === size) return
      if (size === undefined && expectedSha) {
        const hash = createHash('sha1')
        for await (const chunk of createReadStream(dest)) hash.update(chunk as Buffer)
        if (hash.digest('hex') === expectedSha) return
      }
    } catch {
      /* redownload */
    }
  }

  await fs.mkdir(dirname(dest), { recursive: true })

  let lastError: Error | null = null
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      let offset = 0
      if (await exists(part)) {
        try {
          offset = (await fs.stat(part)).size
        } catch {
          offset = 0
        }
      }

      const headers: Record<string, string> = { 'User-Agent': USER_AGENT }
      if (offset > 0) headers.Range = `bytes=${offset}-`

      const res = await fetch(url, { headers, signal })
      if (res.status === 416 && offset > 0) {
        await fs.rm(part, { force: true })
        throw new Error('reanudando desde cero')
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`)

      const resumed = res.status === 206 && offset > 0
      const total = Number(res.headers.get('content-length')) || 0
      const base = resumed ? offset : 0
      const handle = await fs.open(part, resumed ? 'a' : 'w')
      let written = base
      try {
        if (res.body) {
          for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
            const buffer = Buffer.from(chunk)
            await handle.write(buffer)
            written += buffer.length
            onProgress?.(written, total ? base + total : written)
          }
        } else {
          const buffer = Buffer.from(await res.arrayBuffer())
          await handle.write(buffer)
          written += buffer.length
          onProgress?.(written, written)
        }
      } finally {
        await handle.close()
      }

      const stat = await fs.stat(part)
      if (size !== undefined && stat.size !== size) {
        throw new Error(`tamaño incompleto ${stat.size}/${size}`)
      }
      if (expectedSha) {
        const hash = createHash('sha1')
        for await (const chunk of createReadStream(part)) hash.update(chunk as Buffer)
        if (hash.digest('hex') !== expectedSha) {
          await fs.rm(part, { force: true })
          throw new Error('hash inválido')
        }
      }
      if (size !== undefined && stat.size === size && written > size) {
        await fs.rm(part, { force: true })
        throw new Error('archivo más grande de lo esperado')
      }
      await fs.rename(part, dest)
      return
    } catch (error) {
      if (signal?.aborted) throw new Error('cancelado')
      lastError = error as Error
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** (attempt - 1)))
      }
    }
  }
  throw new Error(`No se pudo descargar ${url}: ${lastError?.message}`)
}

/** Runs async tasks with a fixed concurrency limit. */
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
  onProgress?: (done: number, total: number) => void
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let cursor = 0
  let done = 0
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (true) {
      const index = cursor++
      if (index >= items.length) return
      results[index] = await fn(items[index], index)
      done++
      onProgress?.(done, items.length)
    }
  })
  await Promise.all(workers)
  return results
}

export function splitArgs(input: string): string[] {
  const out: string[] = []
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(input)) !== null) {
    out.push(match[1] ?? match[2] ?? match[3])
  }
  return out.filter(Boolean)
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}
