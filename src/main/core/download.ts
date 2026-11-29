import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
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
}

/**
 * Downloads a file with retries, hash verification and atomic rename.
 * Skips the download when the destination already matches size + hash.
 */
export async function downloadFile(url: string, dest: string, opts: DownloadOptions = {}): Promise<void> {
  const { sha1: expectedSha, size, retries = 3, signal } = opts

  if (await exists(dest)) {
    try {
      const stat = await fs.stat(dest)
      if (size !== undefined && stat.size === size) return
      if (size === undefined && expectedSha) {
        const current = await fs.readFile(dest)
        if (sha1(current) === expectedSha) return
      }
    } catch {
      /* redownload */
    }
  }

  let lastError: Error | null = null
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const buffer = Buffer.from(await res.arrayBuffer())
      if (expectedSha && sha1(buffer) !== expectedSha) throw new Error('hash inválido')
      await fs.mkdir(dirname(dest), { recursive: true })
      const part = `${dest}.part`
      await fs.writeFile(part, buffer)
      await fs.rename(part, dest)
      return
    } catch (error) {
      if (signal?.aborted) throw new Error('cancelado')
      lastError = error as Error
      if (attempt < retries) await new Promise((r) => setTimeout(r, 400 * attempt))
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
