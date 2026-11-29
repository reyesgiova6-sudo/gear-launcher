import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { getConfig, mutateConfig, saveConfig } from './store'
import { instanceDir } from './paths'
import { loaderVersionId } from './meta'
import type { Instance, LoaderType, ModFile, WorldInfo, CreateInstanceInput } from '../../shared/types'

const COLORS = ['#8b5cf6', '#22d3ee', '#f472b6', '#34d399', '#f59e0b', '#60a5fa', '#fb7185']
const EMOJIS = ['⚡', '🔥', '🌌', '🗿', '🐉', '🛡️', '💎', '🌿', '👑', '🧪']

export type { CreateInstanceInput }

export async function listInstances(): Promise<Instance[]> {
  const config = await getConfig()
  return [...config.instances].sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0))
}

export async function getInstance(id: string): Promise<Instance> {
  const config = await getConfig()
  const instance = config.instances.find((i) => i.id === id)
  if (!instance) throw new Error('La instancia no existe')
  return instance
}

export async function ensureInstanceDirs(id: string): Promise<string> {
  const dir = instanceDir(id)
  await fs.mkdir(dir, { recursive: true })
  for (const sub of ['mods', 'resourcepacks', 'shaderpacks', 'saves', 'screenshots', 'logs', 'config']) {
    await fs.mkdir(join(dir, sub), { recursive: true })
  }
  return dir
}

export async function createInstance(input: CreateInstanceInput): Promise<Instance> {
  const config = await getConfig()
  const name = input.name.trim()
  if (!name) throw new Error('Ponle un nombre a la instancia')

  const instance: Instance = {
    id: randomUUID(),
    name,
    mcVersion: input.mcVersion,
    loader: { type: input.loader, version: input.loaderVersion },
    color: input.color || COLORS[config.instances.length % COLORS.length],
    emoji: input.emoji || EMOJIS[config.instances.length % EMOJIS.length],
    ramMb: input.ramMb || config.settings.defaultRamMb,
    jvmArgs: input.jvmArgs || '',
    createdAt: Date.now(),
    playtimeMs: 0,
    installedVersionId: loaderVersionId(input.loader, input.mcVersion, input.loaderVersion)
  }

  config.instances.push(instance)
  await saveConfig(config)
  await ensureInstanceDirs(instance.id)
  return instance
}

export async function updateInstance(id: string, patch: Partial<Instance>): Promise<Instance> {
  return mutateConfig((config) => {
    const instance = config.instances.find((i) => i.id === id)
    if (!instance) throw new Error('La instancia no existe')
    Object.assign(instance, patch, { id: instance.id })
    return instance
  })
}

export async function deleteInstance(id: string): Promise<void> {
  await mutateConfig((config) => {
    config.instances = config.instances.filter((i) => i.id !== id)
  })
  await fs.rm(instanceDir(id), { recursive: true, force: true })
}

export async function addPlaytime(id: string, ms: number): Promise<void> {
  await mutateConfig((config) => {
    const instance = config.instances.find((i) => i.id === id)
    if (!instance) return
    instance.playtimeMs += Math.max(0, ms)
    instance.lastPlayedAt = Date.now()
  })
}

export async function listMods(id: string): Promise<ModFile[]> {
  const modsDir = join(instanceDir(id), 'mods')
  await fs.mkdir(modsDir, { recursive: true })
  const entries = await fs.readdir(modsDir, { withFileTypes: true })
  const files: ModFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const lower = entry.name.toLowerCase()
    if (!/\.jar(\.disabled)?$/.test(lower)) continue
    const full = join(modsDir, entry.name)
    const stat = await fs.stat(full)
    files.push({
      name: entry.name,
      path: full,
      size: stat.size,
      enabled: !lower.endsWith('.disabled'),
      modified: stat.mtimeMs
    })
  }
  return files.sort((a, b) => a.name.localeCompare(b.name))
}

export async function toggleMod(id: string, fileName: string): Promise<void> {
  const dir = join(instanceDir(id), 'mods')
  const full = join(dir, fileName)
  if (fileName.toLowerCase().endsWith('.disabled')) {
    await fs.rename(full, join(dir, fileName.replace(/\.disabled$/i, '')))
  } else {
    await fs.rename(full, `${full}.disabled`)
  }
}

export async function deleteMod(id: string, fileName: string): Promise<void> {
  await fs.rm(join(instanceDir(id), 'mods', fileName), { force: true })
}

export async function listWorlds(id: string): Promise<WorldInfo[]> {
  const savesDir = join(instanceDir(id), 'saves')
  await fs.mkdir(savesDir, { recursive: true })
  const entries = await fs.readdir(savesDir, { withFileTypes: true })
  const worlds: WorldInfo[] = []
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const path = join(savesDir, entry.name)
    try {
      await fs.access(join(path, 'level.dat'))
      worlds.push({ name: entry.name, path })
    } catch {
      /* not a world */
    }
  }
  return worlds
}

export async function directorySize(path: string): Promise<number> {
  let total = 0
  try {
    const entries = await fs.readdir(path, { withFileTypes: true })
    for (const entry of entries) {
      const full = join(path, entry.name)
      if (entry.isDirectory()) total += await directorySize(full)
      else if (entry.isFile()) total += (await fs.stat(full)).size
    }
  } catch {
    /* ignore */
  }
  return total
}
