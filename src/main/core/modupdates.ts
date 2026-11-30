import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { downloadFile, exists } from './download'
import { fileSha1, listInstanceFiles } from './instances'
import { instanceDir } from './paths'
import { getConfig } from './store'
import type { InstanceContentType, InstalledContent, ModUpdate } from '../../shared/types'

const API = 'https://api.modrinth.com/v2'
const HEADERS = { 'User-Agent': 'GearLauncher/0.7' }

interface ModrinthFile {
  url: string
  filename: string
  primary: boolean
  size: number
  hashes?: { sha1?: string; sha512?: string }
}

interface ModrinthVersion {
  id: string
  project_id?: string
  name: string
  version_number: string
  version_type?: string
  date_published?: string
  files: ModrinthFile[]
  dependencies?: { project_id?: string; version_id?: string; dependency_type?: string }[]
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { headers: HEADERS })
    if (!response.ok) return null
    return (await response.json()) as T
  } catch {
    return null
  }
}

/** Identifica qué proyectos de Modrinth hay instalados, con su archivo y versión. */
export async function identifyInstalled(
  instanceId: string,
  type: InstanceContentType
): Promise<InstalledContent[]> {
  const files = (await listInstanceFiles(instanceId, type)).filter((file) =>
    /\.(jar|zip)(\.disabled)?$/i.test(file.name)
  )
  if (files.length === 0) return []

  const hashes: string[] = []
  const byHash = new Map<string, string>()
  for (const file of files) {
    try {
      const hash = await fileSha1(join(instanceDir(instanceId), type, file.name))
      hashes.push(hash)
      byHash.set(hash, file.name)
    } catch {
      /* archivo bloqueado */
    }
  }
  if (hashes.length === 0) return []

  try {
    const response = await fetch(`${API}/version_files`, {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes, algorithm: 'sha1' })
    })
    if (!response.ok) return []
    const versions = (await response.json()) as Record<string, ModrinthVersion>
    const installed: InstalledContent[] = []
    for (const [hash, version] of Object.entries(versions)) {
      if (!version?.project_id) continue
      installed.push({
        fileName: byHash.get(hash) || '',
        projectId: version.project_id,
        versionId: version.id,
        versionNumber: version.version_number || version.name
      })
    }
    return installed.filter((item) => item.fileName)
  } catch {
    return []
  }
}

/** Detecta actualizaciones de mods, texturas o shaders comparando su SHA-1 con Modrinth. */
export async function checkContentUpdates(
  instanceId: string,
  type: InstanceContentType
): Promise<ModUpdate[]> {
  const config = await getConfig()
  const instance = config.instances.find((item) => item.id === instanceId)
  if (!instance) return []

  const files = (await listInstanceFiles(instanceId, type)).filter((file) =>
    /\.(jar|zip)(\.disabled)?$/i.test(file.name)
  )
  if (files.length === 0) return []

  const hashes: string[] = []
  const byHash = new Map<string, string>()
  for (const file of files) {
    try {
      const hash = await fileSha1(join(instanceDir(instanceId), type, file.name))
      hashes.push(hash)
      byHash.set(hash, file.name)
    } catch {
      /* archivo bloqueado */
    }
  }
  if (hashes.length === 0) return []

  let versions: Record<string, ModrinthVersion> | null = null
  try {
    const response = await fetch(`${API}/version_files`, {
      method: 'POST',
      headers: { ...HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ hashes, algorithm: 'sha1' })
    })
    if (response.ok) versions = (await response.json()) as Record<string, ModrinthVersion>
  } catch {
    return []
  }
  if (!versions) return []

  const loader = instance.loader.type === 'vanilla' ? null : instance.loader.type
  const updates: ModUpdate[] = []

  for (const [hash, current] of Object.entries(versions)) {
    if (!current?.project_id) continue
    const params = new URLSearchParams()
    // Los mods dependen de la versión de Minecraft y del loader. Texturas y shaders suelen ser
    // independientes de la versión, así que se busca la última versión del proyecto sin filtrar.
    if (type === 'mods') {
      params.set('game_versions', JSON.stringify([instance.mcVersion]))
      if (loader) params.set('loaders', JSON.stringify([loader]))
    }
    const query = params.toString()
    const candidates = await getJson<ModrinthVersion[]>(
      `${API}/project/${current.project_id}/version${query ? `?${query}` : ''}`
    )
    if (!candidates?.length) continue
    // Prefiere una versión estable; si solo hay beta/alpha (habitual en versiones nuevas), usa la última.
    const latest =
      candidates.find((candidate) => candidate.version_type === 'release') || candidates[0]
    if (latest.id === current.id) continue
    const primary = latest.files.find((file) => file.primary) || latest.files[0]
    if (!primary) continue

    const project = await getJson<{ title: string; icon_url?: string }>(
      `${API}/project/${current.project_id}`
    )
    updates.push({
      fileName: byHash.get(hash) || `${latest.version_number}.jar`,
      title: project?.title || latest.name,
      iconUrl: project?.icon_url,
      currentVersion: current.version_number || current.name,
      latestVersion: latest.version_number || latest.name,
      projectId: current.project_id,
      versionId: latest.id,
      downloadUrl: primary.url,
      downloadName: primary.filename,
      sha1: primary.hashes?.sha1,
      size: primary.size,
      dependencies:
        type === 'mods'
          ? (latest.dependencies || [])
              .filter((dependency) => dependency.dependency_type === 'required')
              .map((dependency) => ({
                projectId: dependency.project_id,
                versionId: dependency.version_id
              }))
          : []
    })
  }

  return updates
}

/** Compatibilidad: solo mods. */
export async function checkModUpdates(instanceId: string): Promise<ModUpdate[]> {
  return checkContentUpdates(instanceId, 'mods')
}

/** Descarga la versión nueva, sus dependencias requeridas y elimina el archivo anterior. */
export async function applyContentUpdate(
  instanceId: string,
  type: InstanceContentType,
  update: ModUpdate,
  signal?: AbortSignal
): Promise<void> {
  const targetDir = join(instanceDir(instanceId), type)
  await fs.mkdir(targetDir, { recursive: true })

  await downloadFile(update.downloadUrl, join(targetDir, update.downloadName), {
    sha1: update.sha1,
    size: update.size,
    signal
  })
  if (update.fileName && update.fileName !== update.downloadName) {
    await fs.rm(join(targetDir, update.fileName), { force: true })
  }

  if (type !== 'mods') return
  for (const dependency of update.dependencies) {
    if (!dependency.versionId) continue
    const version = await getJson<ModrinthVersion>(`${API}/version/${dependency.versionId}`)
    if (!version) continue
    const primary = version.files.find((file) => file.primary) || version.files[0]
    if (!primary) continue
    if (await exists(join(targetDir, primary.filename))) continue
    await downloadFile(primary.url, join(targetDir, primary.filename), {
      sha1: primary.hashes?.sha1,
      size: primary.size,
      signal
    })
  }
}

/** Compatibilidad: solo mods. */
export async function applyModUpdate(instanceId: string, update: ModUpdate): Promise<void> {
  return applyContentUpdate(instanceId, 'mods', update)
}
