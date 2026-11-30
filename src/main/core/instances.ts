import { promises as fs, createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, sep, basename } from 'node:path'
import AdmZip from 'adm-zip'
import { nativeImage } from 'electron'
import { getConfig, mutateConfig, saveConfig } from './store'
import { instanceDir, paths } from './paths'
import { exists } from './download'
import { loaderVersionId } from './meta'
import { slugify } from '../../shared/slug'
import type {
  BackupInfo,
  Instance,
  InstanceContentType,
  InstanceFile,
  InstanceLog,
  LoaderType,
  ModFile,
  ModIconInfo,
  ScreenshotInfo,
  WorldInfo,
  CreateInstanceInput
} from '../../shared/types'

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

async function uniqueInstanceId(name: string): Promise<string> {
  const base = slugify(name)
  let candidate = base
  let counter = 2
  while (await exists(instanceDir(candidate))) {
    candidate = `${base}-${counter++}`
  }
  return candidate
}

export async function createInstance(input: CreateInstanceInput): Promise<Instance> {
  const config = await getConfig()
  const name = input.name.trim()
  if (!name) throw new Error('Ponle un nombre a la instancia')

  const instance: Instance = {
    id: await uniqueInstanceId(name),
    name,
    mcVersion: input.mcVersion,
    loader: { type: input.loader, version: input.loaderVersion },
    color: input.color || COLORS[config.instances.length % COLORS.length],
    emoji: input.emoji || EMOJIS[config.instances.length % EMOJIS.length],
    ramMb: input.ramMb || config.settings.defaultRamMb,
    jvmArgs: input.jvmArgs || '',
    group: input.group?.trim() || undefined,
    icon: input.icon || undefined,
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

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Renombra las carpetas antiguas (UUID) a un nombre legible y actualiza la configuración.
 * Es idempotente: si ya está migrado, no hace nada.
 */
export async function migrateInstanceFolders(): Promise<number> {
  const config = await getConfig()
  let changed = 0

  for (const instance of config.instances) {
    if (!UUID_PATTERN.test(instance.id)) continue
    const oldDir = join(paths.instances, instance.id)
    if (!(await exists(oldDir))) continue

    const newId = await uniqueInstanceId(instance.name)
    try {
      await fs.rename(oldDir, join(paths.instances, newId))
    } catch {
      continue
    }

    const oldBackups = join(paths.backups, instance.id)
    if (await exists(oldBackups)) {
      await fs.rename(oldBackups, join(paths.backups, newId)).catch(() => undefined)
    }

    instance.id = newId
    changed++
  }

  if (changed > 0) await saveConfig(config)
  return changed
}

export async function duplicateInstance(id: string): Promise<Instance> {
  const config = await getConfig()
  const source = config.instances.find((instance) => instance.id === id)
  if (!source) throw new Error('La instancia no existe')

  const copy: Instance = {
    ...source,
    id: await uniqueInstanceId(`${source.name} copia`),
    name: `${source.name} (copia)`,
    createdAt: Date.now(),
    lastPlayedAt: undefined,
    playtimeMs: 0
  }
  config.instances.push(copy)
  await saveConfig(config)
  await fs.cp(instanceDir(id), instanceDir(copy.id), { recursive: true })
  return copy
}

export async function exportInstance(id: string, dest: string): Promise<string> {
  const instance = await getInstance(id)
  const zip = new AdmZip()
  const meta = {
    format: 'gear-instance',
    version: 1,
    name: instance.name,
    mcVersion: instance.mcVersion,
    loader: instance.loader,
    color: instance.color,
    emoji: instance.emoji,
    ramMb: instance.ramMb,
    jvmArgs: instance.jvmArgs,
    notes: instance.notes || '',
    group: instance.group || '',
    icon: instance.icon || ''
  }
  zip.addFile('gear-instance.json', Buffer.from(JSON.stringify(meta, null, 2), 'utf8'))
  zip.addLocalFolder(instanceDir(id))
  zip.writeZip(dest)
  return dest
}

export async function importInstance(zipPath: string): Promise<Instance> {
  const zip = new AdmZip(zipPath)
  const entry = zip.getEntry('gear-instance.json')
  if (!entry) throw new Error('El ZIP no contiene una instancia de GEAR')

  let meta: {
    name?: string
    mcVersion?: string
    loader?: { type?: LoaderType; version?: string }
    color?: string
    emoji?: string
    ramMb?: number
    jvmArgs?: string
    group?: string
    icon?: string
  }
  try {
    meta = JSON.parse(entry.getData().toString('utf8'))
  } catch {
    throw new Error('El archivo de la instancia está dañado')
  }
  if (!meta.mcVersion) throw new Error('La instancia no indica la versión de Minecraft')

  const instance = await createInstance({
    name: `${meta.name || 'Instancia importada'} (importada)`,
    mcVersion: meta.mcVersion,
    loader: meta.loader?.type || 'vanilla',
    loaderVersion: meta.loader?.version,
    color: meta.color,
    emoji: meta.emoji,
    ramMb: meta.ramMb,
    jvmArgs: meta.jvmArgs,
    group: meta.group,
    icon: meta.icon
  })

  const base = instanceDir(instance.id)
  for (const item of zip.getEntries()) {
    if (item.isDirectory || item.entryName === 'gear-instance.json') continue
    // Evita zip-slip: todo debe quedar dentro de la carpeta de la instancia.
    const target = join(base, item.entryName)
    if (target !== base && !target.startsWith(base + sep)) continue
    await fs.mkdir(dirname(target), { recursive: true })
    await fs.writeFile(target, item.getData())
  }
  return instance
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
      let icon: string | undefined
      try {
        const png = await fs.readFile(join(path, 'icon.png'))
        if (png.length <= 512 * 1024) icon = `data:image/png;base64,${png.toString('base64')}`
      } catch {
        /* mundo sin icono */
      }
      worlds.push({ name: entry.name, path, icon })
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

// ---------------------------------------------------------------------------
// Backups de mundos
// ---------------------------------------------------------------------------

function backupDir(instanceId: string): string {
  return join(paths.backups, instanceId)
}

function safeLabel(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 30) || 'manual'
  )
}

export async function listBackups(instanceId: string): Promise<BackupInfo[]> {
  const dir = backupDir(instanceId)
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    const backups: BackupInfo[] = []
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.zip')) continue
      const stat = await fs.stat(join(dir, entry.name))
      backups.push({ name: entry.name, size: stat.size, createdAt: stat.mtimeMs })
    }
    return backups.sort((a, b) => b.createdAt - a.createdAt)
  } catch {
    return []
  }
}

export async function createWorldBackup(instanceId: string, label = 'manual'): Promise<BackupInfo> {
  const worlds = await listWorlds(instanceId)
  if (worlds.length === 0) throw new Error('Esta instancia todavía no tiene mundos')

  const dir = backupDir(instanceId)
  await fs.mkdir(dir, { recursive: true })
  const stamp = new Date()
    .toISOString()
    .replace(/[:T]/g, '-')
    .replace(/\..+$/, '')
  const name = `${stamp}-${safeLabel(label)}.zip`
  const zip = new AdmZip()
  zip.addLocalFolder(join(instanceDir(instanceId), 'saves'), 'saves')
  zip.writeZip(join(dir, name))
  const stat = await fs.stat(join(dir, name))
  return { name, size: stat.size, createdAt: stat.mtimeMs }
}

export async function restoreWorldBackup(instanceId: string, name: string): Promise<void> {
  if (!name.toLowerCase().endsWith('.zip') || name.includes('/') || name.includes('\\')) {
    throw new Error('Nombre de backup no válido')
  }
  const file = join(backupDir(instanceId), name)
  if (!(await exists(file))) throw new Error('El backup ya no existe')

  // Copia de seguridad del estado actual antes de sobrescribir.
  try {
    await createWorldBackup(instanceId, 'antes-de-restaurar')
  } catch {
    /* no había mundos */
  }

  const saves = join(instanceDir(instanceId), 'saves')
  await fs.mkdir(saves, { recursive: true })
  const zip = new AdmZip(file)
  for (const item of zip.getEntries()) {
    if (item.isDirectory) continue
    const relative = item.entryName.replace(/^saves[\\/]/i, '')
    const target = join(saves, relative)
    if (target !== saves && !target.startsWith(saves + sep)) continue
    await fs.mkdir(dirname(target), { recursive: true })
    await fs.writeFile(target, item.getData())
  }
}

export async function deleteWorldBackup(instanceId: string, name: string): Promise<void> {
  if (!name.toLowerCase().endsWith('.zip') || name.includes('/') || name.includes('\\')) {
    throw new Error('Nombre de backup no válido')
  }
  await fs.rm(join(backupDir(instanceId), name), { force: true })
}

// ---------------------------------------------------------------------------
// Contenido, logs y capturas de una instancia
// ---------------------------------------------------------------------------

export async function listInstanceFiles(
  id: string,
  type: InstanceContentType
): Promise<InstanceFile[]> {
  const dir = join(instanceDir(id), type)
  await fs.mkdir(dir, { recursive: true })
  const entries = await fs.readdir(dir, { withFileTypes: true })
  const files: InstanceFile[] = []
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const lower = entry.name.toLowerCase()
    if (!/\.(jar|zip)(\.disabled)?$/.test(lower)) continue
    const stat = await fs.stat(join(dir, entry.name))
    let icon: string | undefined
    if (type !== 'mods') {
      try {
        const zip = new AdmZip(join(dir, entry.name))
        const png = zip.getEntry('pack.png')
        if (png && png.header.size > 0 && png.header.size <= 512 * 1024) {
          icon = `data:image/png;base64,${png.getData().toString('base64')}`
        }
      } catch {
        /* sin pack.png */
      }
    }
    files.push({
      name: entry.name,
      size: stat.size,
      enabled: !lower.endsWith('.disabled'),
      modified: stat.mtimeMs,
      icon
    })
  }
  return files.sort((a, b) => a.name.localeCompare(b.name))
}

export async function toggleInstanceFile(
  id: string,
  type: InstanceContentType,
  fileName: string
): Promise<void> {
  const dir = join(instanceDir(id), type)
  const full = join(dir, fileName)
  if (fileName.toLowerCase().endsWith('.disabled')) {
    await fs.rename(full, join(dir, fileName.replace(/\.disabled$/i, '')))
  } else {
    await fs.rename(full, `${full}.disabled`)
  }
}

export async function removeInstanceFile(
  id: string,
  type: InstanceContentType,
  fileName: string
): Promise<void> {
  await fs.rm(join(instanceDir(id), type, fileName), { force: true })
}

export async function readInstanceLog(id: string): Promise<InstanceLog | null> {
  const dir = join(instanceDir(id), 'logs')
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    const logs = entries.filter((entry) => entry.isFile() && /\.(log|txt)$/i.test(entry.name))
    if (logs.length === 0) return null
    const preferred =
      logs.find((entry) => entry.name.toLowerCase() === 'latest.log') ||
      logs.sort((a, b) => b.name.localeCompare(a.name))[0]
    const full = join(dir, preferred.name)
    const stat = await fs.stat(full)
    const start = Math.max(0, stat.size - 300_000)
    const length = stat.size - start
    const buffer = Buffer.alloc(length)
    const handle = await fs.open(full, 'r')
    try {
      await handle.read(buffer, 0, length, start)
    } finally {
      await handle.close()
    }
    return {
      name: preferred.name,
      content: buffer.toString('utf8'),
      size: stat.size,
      modified: stat.mtimeMs
    }
  } catch {
    return null
  }
}

export async function listScreenshots(id: string, limit = 36): Promise<ScreenshotInfo[]> {
  const dir = join(instanceDir(id), 'screenshots')
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    const images = entries.filter((entry) => entry.isFile() && /\.(png|jpe?g)$/i.test(entry.name))
    const stats = await Promise.all(
      images.map(async (entry) => {
        const full = join(dir, entry.name)
        try {
          const stat = await fs.stat(full)
          return { name: entry.name, full, size: stat.size, modified: stat.mtimeMs }
        } catch {
          return null
        }
      })
    )
    const ordered = stats
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.modified - a.modified)
      .slice(0, limit)

    const screenshots: ScreenshotInfo[] = []
    for (const item of ordered) {
      try {
        const thumbnail = await nativeImage.createThumbnailFromPath(item.full, {
          width: 320,
          height: 180
        })
        screenshots.push({
          name: item.name,
          dataUrl: thumbnail.toDataURL(),
          size: item.size,
          modified: item.modified
        })
      } catch {
        /* imagen no compatible */
      }
    }
    return screenshots
  } catch {
    return []
  }
}

const modIconCache = new Map<string, ModIconInfo>()

export async function fileSha1(path: string): Promise<string> {
  return await new Promise((resolve, reject) => {
    const hash = createHash('sha1')
    const stream = createReadStream(path)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
    stream.on('error', reject)
  })
}

/** Busca en Modrinth el nombre e icono de cada mod instalado a partir de su SHA-1. */
export async function getModIcons(id: string): Promise<Record<string, ModIconInfo>> {
  const files = await listInstanceFiles(id, 'mods')
  const result: Record<string, ModIconInfo> = {}
  const pending: { name: string; hash: string }[] = []

  for (const file of files) {
    if (!/\.jar(\.disabled)?$/i.test(file.name)) continue
    try {
      const hash = await fileSha1(join(instanceDir(id), 'mods', file.name))
      const cached = modIconCache.get(hash)
      if (cached) result[file.name] = cached
      else pending.push({ name: file.name, hash })
    } catch {
      /* archivo bloqueado */
    }
  }
  if (pending.length === 0) return result

  try {
    const versionsResponse = await fetch('https://api.modrinth.com/v2/version_files', {
      method: 'POST',
      headers: { 'User-Agent': 'GearLauncher/0.6', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hashes: pending.map((item) => item.hash),
        algorithm: 'sha1'
      })
    })
    if (!versionsResponse.ok) return result
    const versions = (await versionsResponse.json()) as Record<
      string,
      { project_id?: string } | undefined
    >
    const ids = Array.from(
      new Set(
        Object.values(versions)
          .map((version) => version?.project_id)
          .filter((value): value is string => Boolean(value))
      )
    )
    if (ids.length === 0) return result

    const projectsResponse = await fetch(
      `https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(ids))}`,
      { headers: { 'User-Agent': 'GearLauncher/0.6' } }
    )
    if (!projectsResponse.ok) return result
    const projects = (await projectsResponse.json()) as {
      id: string
      title: string
      icon_url?: string
    }[]
    const byId = new Map(projects.map((project) => [project.id, project]))

    for (const item of pending) {
      const version = versions[item.hash]
      const project = version?.project_id ? byId.get(version.project_id) : undefined
      const info: ModIconInfo = project
        ? { title: project.title, iconUrl: project.icon_url }
        : { title: item.name.replace(/\.jar(\.disabled)?$/i, '') }
      result[item.name] = info
      if (project) modIconCache.set(item.hash, info)
    }
  } catch {
    /* sin conexión: se usan iconos genéricos */
  }

  return result
}

// ---------------------------------------------------------------------------
// Gestión de mundos
// ---------------------------------------------------------------------------

function cleanWorldName(name: string): string {
  const clean = name.trim().replace(/[\\/:*?"<>|]/g, '').slice(0, 80)
  if (!clean) throw new Error('Nombre de mundo no válido')
  return clean
}

async function uniqueWorldPath(instanceId: string, base: string): Promise<string> {
  const saves = join(instanceDir(instanceId), 'saves')
  const clean = cleanWorldName(base)
  let candidate = join(saves, clean)
  let counter = 2
  while (await exists(candidate)) {
    candidate = join(saves, `${clean}-${counter++}`)
  }
  return candidate
}

export async function renameWorld(
  instanceId: string,
  oldName: string,
  newName: string
): Promise<string> {
  const source = join(instanceDir(instanceId), 'saves', oldName)
  if (!(await exists(source))) throw new Error('El mundo no existe')
  const target = await uniqueWorldPath(instanceId, newName)
  await fs.rename(source, target)
  return basename(target)
}

export async function duplicateWorld(instanceId: string, name: string): Promise<string> {
  const source = join(instanceDir(instanceId), 'saves', name)
  if (!(await exists(source))) throw new Error('El mundo no existe')
  const target = await uniqueWorldPath(instanceId, `${name} copia`)
  await fs.cp(source, target, { recursive: true })
  return basename(target)
}

export async function deleteWorld(instanceId: string, name: string): Promise<void> {
  const target = join(instanceDir(instanceId), 'saves', name)
  if (!(await exists(target))) throw new Error('El mundo no existe')
  await fs.rm(target, { recursive: true, force: true })
}

export async function exportWorld(
  instanceId: string,
  name: string,
  dest: string
): Promise<string> {
  const source = join(instanceDir(instanceId), 'saves', name)
  if (!(await exists(source))) throw new Error('El mundo no existe')
  const zip = new AdmZip()
  zip.addLocalFolder(source)
  zip.writeZip(dest)
  return dest
}
