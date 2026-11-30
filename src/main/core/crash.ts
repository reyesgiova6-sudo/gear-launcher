import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import { instanceDir } from './paths'
import { diagnoseCrash } from './crash-rules'
import type { CrashAnalysis } from '../../shared/types'

async function newestFile(dir: string, extension: RegExp): Promise<string | null> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    const files = entries.filter((entry) => entry.isFile() && extension.test(entry.name))
    const stats = await Promise.all(
      files.map(async (entry) => {
        const full = join(dir, entry.name)
        try {
          return { full, modified: (await fs.stat(full)).mtimeMs }
        } catch {
          return null
        }
      })
    )
    const ordered = stats
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.modified - a.modified)
    return ordered[0]?.full || null
  } catch {
    return null
  }
}

/** Analiza el crash más reciente (o latest.log) y devuelve diagnósticos accionables. */
export async function analyzeCrash(instanceId: string): Promise<CrashAnalysis | null> {
  const base = instanceDir(instanceId)
  const crashFile = await newestFile(join(base, 'crash-reports'), /\.txt$/i)
  const logFile = crashFile ? null : await newestFile(join(base, 'logs'), /\.log$/i)
  const file = crashFile || logFile
  if (!file) return null

  let content = ''
  let size = 0
  let createdAt = Date.now()
  try {
    const stat = await fs.stat(file)
    size = stat.size
    createdAt = stat.mtimeMs
    if (crashFile) {
      content = await fs.readFile(file, 'utf8')
    } else {
      const start = Math.max(0, stat.size - 300_000)
      const length = stat.size - start
      const handle = await fs.open(file, 'r')
      try {
        const buffer = Buffer.alloc(length)
        await handle.read(buffer, 0, length, start)
        content = buffer.toString('utf8')
      } finally {
        await handle.close()
      }
    }
  } catch {
    return null
  }

  return {
    file: basename(file),
    createdAt,
    size,
    findings: diagnoseCrash(content),
    excerpt: content.slice(-5000)
  }
}
