import AdmZip from 'adm-zip'
import { promises as fs } from 'node:fs'
import { basename, join, normalize, sep } from 'node:path'
import { instanceDir, paths } from './paths'
import { downloadFile, httpJson, mapPool } from './download'
import { createInstance, deleteInstance, ensureInstanceDirs, getInstance, listWorlds } from './instances'
import { identifyInstalled } from './modupdates'
import { log } from './logbus'
import type {
  ContentType,
  InstallResult,
  Instance,
  InstalledContent,
  LoaderType,
  MrProject,
  MrProjectDetail,
  MrSearchResponse,
  MrVersion
} from '../../shared/types'

const API = 'https://api.modrinth.com/v2'

export interface SearchOptions {
  query: string
  type: ContentType
  mcVersion?: string
  loader?: string
  offset?: number
  limit?: number
  sort?: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'
}

export async function searchProjects(options: SearchOptions): Promise<MrSearchResponse> {
  const { query, type, mcVersion, loader, offset = 0, limit = 20, sort = 'relevance' } = options
  const facets: string[][] = []

  const projectType = type === 'modpack' ? 'modpack' : type === 'shader' ? 'shader' : type
  facets.push([`project_type:${projectType}`])
  if (mcVersion) facets.push([`versions:${mcVersion}`])
  if (loader && (type === 'mod' || type === 'modpack')) facets.push([`categories:${loader}`])

  const params = new URLSearchParams({
    query: query || '',
    facets: JSON.stringify(facets),
    index: sort,
    offset: String(offset),
    limit: String(limit)
  })
  return httpJson<MrSearchResponse>(`${API}/search?${params.toString()}`)
}

export async function getProject(idOrSlug: string): Promise<MrProjectDetail> {
  return httpJson<MrProjectDetail>(`${API}/project/${encodeURIComponent(idOrSlug)}`)
}

export async function getProjectVersions(
  idOrSlug: string,
  filters: { mcVersion?: string; loader?: string } = {}
): Promise<MrVersion[]> {
  const params = new URLSearchParams()
  if (filters.mcVersion) params.set('game_versions', JSON.stringify([filters.mcVersion]))
  if (filters.loader) params.set('loaders', JSON.stringify([filters.loader]))
  const suffix = params.toString() ? `?${params.toString()}` : ''
  return httpJson<MrVersion[]>(`${API}/project/${encodeURIComponent(idOrSlug)}/version${suffix}`)
}

export async function getVersion(versionId: string): Promise<MrVersion> {
  return httpJson<MrVersion>(`${API}/version/${encodeURIComponent(versionId)}`)
}

function targetFolder(type: ContentType, gameDir: string, worldName?: string): string {
  switch (type) {
    case 'mod':
      return join(gameDir, 'mods')
    case 'resourcepack':
      return join(gameDir, 'resourcepacks')
    case 'shader':
      return join(gameDir, 'shaderpacks')
    case 'datapack':
      if (!worldName) throw new Error('Elige un mundo para instalar el datapack')
      return join(gameDir, 'saves', worldName, 'datapacks')
    default:
      throw new Error('Tipo de contenido no soportado')
  }
}

export async function installContent(params: {
  instanceId: string
  projectId?: string
  versionId: string
  type: ContentType
  worldName?: string
  signal?: AbortSignal
  onProgress?: (current: number, total: number, label: string) => void
}): Promise<string[]> {
  const { instanceId, versionId, type, worldName, signal, onProgress } = params
  const instance = await getInstance(instanceId)
  const version = await getVersion(versionId)

  const gameDir = await ensureInstanceDirs(instanceId)
  const folder = targetFolder(type, gameDir, worldName)
  await fs.mkdir(folder, { recursive: true })

  const existingType =
    type === 'mod'
      ? 'mods'
      : type === 'resourcepack'
        ? 'resourcepacks'
        : type === 'shader'
          ? 'shaderpacks'
          : null
  const existing = existingType
    ? await identifyInstalled(instanceId, existingType).catch(() => [])
    : []
  const existingMap = new Map(existing.map((item) => [item.projectId, item]))

  if (type !== 'mod') {
    const current = existingMap.get(version.project_id)
    if (current?.versionId === version.id) return []
    const file = version.files.find((f) => f.primary) || version.files[0]
    if (!file) throw new Error('La versión no tiene archivos descargables')
    const dest = join(folder, basename(file.filename))
    onProgress?.(0, 1, file.filename)
    await downloadFile(file.url, dest, { sha1: file.hashes.sha1, size: file.size, signal })
    if (current && current.fileName !== basename(file.filename)) {
      await fs.rm(join(folder, current.fileName), { force: true })
    }
    onProgress?.(1, 1, file.filename)
    log.info(`Instalado ${file.filename} en ${folder}`)
    return [file.filename]
  }

  const visited = new Set<string>()
  const installed = await installModTree({
    instance,
    version,
    folder,
    visited,
    existing: existingMap,
    signal,
    depth: 0,
    onProgress
  })
  log.info(`Instalados ${installed.length} archivos en ${folder}`)
  return installed
}

async function installModTree(options: {
  instance: Instance
  version: MrVersion
  folder: string
  visited: Set<string>
  existing: Map<string, InstalledContent>
  signal?: AbortSignal
  depth: number
  onProgress?: (current: number, total: number, label: string) => void
}): Promise<string[]> {
  const { instance, version, folder, visited, existing, signal, depth, onProgress } = options
  if (visited.has(version.project_id)) return []
  visited.add(version.project_id)

  const current = existing.get(version.project_id)
  if (current?.versionId === version.id) return []

  const result: string[] = []
  const file = version.files.find((f) => f.primary) || version.files[0]
  if (file) {
    const dest = join(folder, basename(file.filename))
    onProgress?.(0, 1, file.filename)
    await downloadFile(file.url, dest, { sha1: file.hashes.sha1, size: file.size, signal })
    if (current && current.fileName !== basename(file.filename)) {
      await fs.rm(join(folder, current.fileName), { force: true })
    }
    result.push(file.filename)
  }

  if (depth >= 2) return result

  for (const dependency of version.dependencies || []) {
    if (dependency.dependency_type !== 'required' || !dependency.project_id) continue
    if (visited.has(dependency.project_id)) continue
    try {
      let dependencyVersion: MrVersion | undefined
      if (dependency.version_id) {
        dependencyVersion = await getVersion(dependency.version_id)
      } else {
        const list = await getProjectVersions(dependency.project_id, {
          mcVersion: instance.mcVersion,
          loader: instance.loader.type !== 'vanilla' ? instance.loader.type : undefined
        })
        dependencyVersion = list[0]
      }
      if (!dependencyVersion) continue
      const nested = await installModTree({
        ...options,
        version: dependencyVersion,
        depth: depth + 1
      })
      result.push(...nested)
    } catch (error) {
      log.warn(`No se pudo instalar la dependencia ${dependency.project_id}: ${(error as Error).message}`)
    }
  }

  return result
}

function safeJoin(base: string, relative: string): string {
  const cleaned = normalize(relative).replace(/^([/\\])+/, '')
  const full = join(base, cleaned)
  const baseNormalized = normalize(base + sep)
  if (!normalize(full).startsWith(baseNormalized)) {
    throw new Error(`Ruta no segura dentro del modpack: ${relative}`)
  }
  return full
}

interface MrpackIndex {
  formatVersion: number
  name: string
  versionId: string
  files: {
    path: string
    hashes: { sha1?: string; sha512?: string }
    env?: { client?: 'required' | 'optional' | 'unsupported'; server?: string }
    downloads: string[]
    fileSize: number
  }[]
  dependencies: Record<string, string>
}

function loaderFromDependencies(deps: Record<string, string>): { loader: LoaderType; version?: string } {
  if (deps['fabric-loader']) return { loader: 'fabric', version: deps['fabric-loader'] }
  if (deps['quilt-loader']) return { loader: 'quilt', version: deps['quilt-loader'] }
  if (deps.neoforge) return { loader: 'neoforge', version: deps.neoforge }
  if (deps.forge) return { loader: 'forge', version: deps.forge }
  return { loader: 'vanilla' }
}

export async function installModpack(
  versionId: string,
  options: { instanceName?: string; onProgress?: (current: number, total: number, label: string) => void } = {}
): Promise<InstallResult> {
  const version = await getVersion(versionId)
  const file = version.files.find((f) => f.primary) || version.files[0]
  if (!file) throw new Error('El modpack no tiene archivo descargable')
  if (!file.filename.toLowerCase().endsWith('.mrpack')) {
    throw new Error('Este modpack no usa el formato .mrpack de Modrinth')
  }

  const tmpDir = join(paths.runtimes, 'tmp')
  await fs.mkdir(tmpDir, { recursive: true })
  const packPath = join(tmpDir, file.filename)
  log.info(`Descargando modpack ${file.filename}…`)
  await downloadFile(file.url, packPath, { sha1: file.hashes.sha1, size: file.size })

  const zip = new AdmZip(packPath)
  const indexEntry = zip.getEntry('modrinth.index.json')
  if (!indexEntry) throw new Error('El modpack no contiene modrinth.index.json')
  const index = JSON.parse(indexEntry.getData().toString('utf8')) as MrpackIndex

  const mcVersion = index.dependencies.minecraft
  if (!mcVersion) throw new Error('El modpack no indica la versión de Minecraft')
  const { loader, version: loaderVersion } = loaderFromDependencies(index.dependencies)

  const project = await getProject(version.project_id).catch(() => null)
  const instance = await createInstance({
    name: options.instanceName || index.name || project?.title || 'Modpack',
    mcVersion,
    loader,
    loaderVersion,
    ramMb: 4096
  })
  const gameDir = await ensureInstanceDirs(instance.id)

  try {
    const filesToDownload = (index.files || []).filter(
      (f) => f.env?.client !== 'unsupported' && f.downloads[0]
    )
    let done = 0
    await mapPool(
      filesToDownload,
      8,
      async (entry) => {
        const dest = safeJoin(gameDir, entry.path)
        await fs.mkdir(join(dest, '..'), { recursive: true })
        await downloadFile(entry.downloads[0], dest, {
          sha1: entry.hashes.sha1,
          size: entry.fileSize
        })
        done++
        options.onProgress?.(done, filesToDownload.length, entry.path.split('/').pop() || entry.path)
      },
      (current, total) => options.onProgress?.(current, total, 'archivos del modpack')
    )

    // overrides + client-overrides
    for (const folderName of ['overrides', 'client-overrides']) {
      const prefix = `${folderName}/`
      const entries = zip.getEntries().filter((entry) => entry.entryName.startsWith(prefix) && !entry.isDirectory)
      for (const entry of entries) {
        const relative = entry.entryName.slice(prefix.length)
        if (!relative) continue
        const dest = safeJoin(gameDir, relative)
        await fs.mkdir(join(dest, '..'), { recursive: true })
        await fs.writeFile(dest, entry.getData())
      }
    }

    const skipped = (index.files || []).length - filesToDownload.length
    await fs.rm(packPath, { force: true })
    log.info(`Modpack ${instance.name} instalado (${done} archivos)`)
    return { installed: done, skipped, instanceId: instance.id }
  } catch (error) {
    log.error(`Instalación del modpack fallida: ${(error as Error).message}`)
    await deleteInstance(instance.id).catch(() => undefined)
    await fs.rm(packPath, { force: true }).catch(() => undefined)
    throw error
  }
}

/** Picks a world to install a datapack into, preferring an existing world. */
export async function pickWorld(instanceId: string): Promise<string | undefined> {
  const worlds = await listWorlds(instanceId)
  return worlds[0]?.name
}

const PERFORMANCE_SLUGS = [
  'sodium',
  'lithium',
  'ferrite-core',
  'immediatelyfast',
  'entityculling',
  'krypton',
  'modernfix',
  'embeddium'
]

/** Installs the best-known performance mods that are compatible with the instance. */
export async function installPerformance(
  instanceId: string
): Promise<{ installed: string[]; skipped: string[] }> {
  const instance = await getInstance(instanceId)
  if (instance.loader.type === 'vanilla') {
    throw new Error('El pack de rendimiento necesita una instancia con Fabric, Quilt, Forge o NeoForge')
  }

  const installed: string[] = []
  const skipped: string[] = []
  const forgeFamily = instance.loader.type === 'forge'

  for (const slug of PERFORMANCE_SLUGS) {
    // Sodium y Embeddium son incompatibles entre sí: elige el adecuado al loader
    if (slug === 'embeddium' && !forgeFamily) {
      skipped.push(slug)
      continue
    }
    if (slug === 'sodium' && forgeFamily) {
      skipped.push(slug)
      continue
    }
    try {
      const versions = await getProjectVersions(slug, {
        mcVersion: instance.mcVersion,
        loader: instance.loader.type
      })
      const version = versions[0]
      if (!version) {
        skipped.push(slug)
        continue
      }
      const files = await installContent({
        instanceId,
        versionId: version.id,
        type: 'mod'
      })
      installed.push(...files)
      log.info(`Rendimiento: ${slug} instalado (${version.version_number})`)
    } catch (error) {
      skipped.push(slug)
      log.warn(`Rendimiento: ${slug} omitido (${(error as Error).message})`)
    }
  }

  return { installed, skipped }
}

export function projectIcon(project: MrProject | MrProjectDetail): string | null {
  return project.icon_url || null
}
