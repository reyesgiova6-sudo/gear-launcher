import { existsSync, promises as fs } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import {
  defaultContentRoot,
  getContentRoot,
  setContentRoot
} from './paths'
import { getConfig, saveConfig } from './store'
import { directorySize } from './instances'
import { log } from './logbus'
import type { StorageInfo, StorageProbe } from '../../shared/types'

const CONTENT_DIRS = ['instances', 'data', 'runtimes'] as const

export interface MigrateProgress {
  phase: 'move' | 'cleanup' | 'done'
  current: number
  total: number
  detail?: string
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(resolve(parent), resolve(child))
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

async function diskSpace(path: string): Promise<{ freeBytes: number; totalBytes: number }> {
  try {
    const stat = await fs.statfs(path)
    return {
      freeBytes: Number(stat.bavail) * Number(stat.bsize),
      totalBytes: Number(stat.blocks) * Number(stat.bsize)
    }
  } catch {
    return { freeBytes: 0, totalBytes: 0 }
  }
}

export async function storageInfo(): Promise<StorageInfo> {
  const root = getContentRoot()
  const space = await diskSpace(root)
  return { root, defaultRoot: defaultContentRoot(), ...space }
}

export async function probeStorage(path: string): Promise<StorageProbe> {
  const resolved = resolve(path)
  await fs.mkdir(resolved, { recursive: true })
  return { path: resolved, ...(await diskSpace(resolved)) }
}

async function copyDir(source: string, target: string, onBytes: (bytes: number) => void): Promise<void> {
  await fs.mkdir(target, { recursive: true })
  const entries = await fs.readdir(source, { withFileTypes: true })
  for (const entry of entries) {
    const from = join(source, entry.name)
    const to = join(target, entry.name)
    if (entry.isDirectory()) {
      await copyDir(from, to, onBytes)
    } else {
      await fs.copyFile(from, to)
      const stat = await fs.stat(from).catch(() => null)
      onBytes(stat?.size || 0)
    }
  }
}

async function prepareDestinations(newRoot: string): Promise<void> {
  for (const dir of CONTENT_DIRS) {
    const target = join(newRoot, dir)
    try {
      const entries = await fs.readdir(target)
      if (entries.length > 0) {
        throw new Error(
          `La carpeta de destino ya contiene "${dir}" con archivos. Elige una carpeta vacía o una unidad nueva.`
        )
      }
      await fs.rmdir(target).catch(() => undefined)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}

function remapPath(path: string | undefined, oldRoot: string, newRoot: string): string | undefined {
  if (!path) return path
  const oldPrefix = resolve(oldRoot).toLowerCase()
  const normalized = resolve(path).toLowerCase()
  if (normalized !== oldPrefix && !normalized.startsWith(`${oldPrefix}\\`) && !normalized.startsWith(`${oldPrefix}/`)) {
    return path
  }
  return join(newRoot, path.slice(resolve(oldRoot).length).replace(/^[/\\]+/, ''))
}

/**
 * Mueve instancias, datos de versiones y runtimes a otra carpeta.
 * Si es la misma unidad usa rename (instantáneo); si no, copia con progreso y
 * solo cambia la configuración cuando todo se copió correctamente.
 */
export async function migrateContent(
  newRootRaw: string,
  report: (progress: MigrateProgress) => void
): Promise<StorageInfo> {
  const oldRoot = getContentRoot()
  const newRoot = resolve(newRootRaw)

  if (newRoot.toLowerCase() === resolve(oldRoot).toLowerCase()) return storageInfo()
  if (isInside(oldRoot, newRoot) || isInside(newRoot, oldRoot)) {
    throw new Error('La nueva carpeta no puede estar dentro de la carpeta actual (ni al revés)')
  }

  await fs.mkdir(newRoot, { recursive: true })
  await prepareDestinations(newRoot)

  const sources = CONTENT_DIRS.filter((dir) => existsSync(join(oldRoot, dir)))
  const sizes: Record<string, number> = {}
  let total = 0
  for (const dir of sources) {
    sizes[dir] = await directorySize(join(oldRoot, dir))
    total += sizes[dir]
  }

  report({ phase: 'move', current: 0, total, detail: 'Preparando…' })

  let moved: string[] = []
  const copied: string[] = []
  let mode: 'rename' | 'copy' = 'rename'

  for (const dir of sources) {
    try {
      await fs.rename(join(oldRoot, dir), join(newRoot, dir))
      moved.push(dir)
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'EXDEV') {
        for (const movedDir of moved.reverse()) {
          await fs.rename(join(newRoot, movedDir), join(oldRoot, movedDir)).catch(() => undefined)
        }
        throw error
      }
      mode = 'copy'
      break
    }
  }

  if (mode === 'copy') {
    // Deshacer los renombrados parciales antes de copiar
    for (const dir of moved.reverse()) {
      await fs.rename(join(newRoot, dir), join(oldRoot, dir)).catch(() => undefined)
    }
    moved = []

    const space = await diskSpace(newRoot)
    if (space.freeBytes > 0 && total > 0 && space.freeBytes < total * 1.02) {
      throw new Error(
        `No hay espacio suficiente en el destino. Necesitas ${(total / 1024 ** 3).toFixed(1)} GB libres.`
      )
    }

    let done = 0
    try {
      for (const dir of sources) {
        const target = join(newRoot, dir)
        await copyDir(join(oldRoot, dir), target, (bytes) => {
          done += bytes
          report({
            phase: 'move',
            current: Math.min(done, total),
            total,
            detail: dir
          })
        })
        copied.push(dir)
      }
    } catch (error) {
      for (const dir of copied) {
        await fs.rm(join(newRoot, dir), { recursive: true, force: true }).catch(() => undefined)
      }
      throw error
    }
  }

  report({ phase: 'move', current: total, total, detail: 'Actualizando configuración…' })

  const config = await getConfig()
  config.settings.javaPath = remapPath(config.settings.javaPath, oldRoot, newRoot) || ''
  config.instances = config.instances.map((instance) => ({
    ...instance,
    javaPath: remapPath(instance.javaPath, oldRoot, newRoot)
  }))
  config.settings.dataDir = newRoot.toLowerCase() === resolve(defaultContentRoot()).toLowerCase() ? '' : newRoot
  await saveConfig(config)
  setContentRoot(config.settings.dataDir || defaultContentRoot())

  report({ phase: 'cleanup', current: 0, total: 0, detail: 'Borrando copia anterior…' })
  for (const dir of sources) {
    await fs.rm(join(oldRoot, dir), { recursive: true, force: true }).catch((error) => {
      log.warn(`No se pudo borrar ${dir} de la carpeta anterior: ${(error as Error).message}`)
    })
  }

  report({ phase: 'done', current: 1, total: 1 })
  log.info(`Carpeta de datos cambiada a ${getContentRoot()}`)
  return storageInfo()
}
