import AdmZip from 'adm-zip'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { paths } from './paths'
import { downloadFile, exists, mapPool } from './download'
import { isAllowed, osArch, osName, type Rule } from './rules'
import { log } from './logbus'
import { getVersionEntry } from './meta'

export interface Artifact {
  path?: string
  sha1?: string
  size?: number
  url?: string
}

export interface Library {
  name: string
  downloads?: { artifact?: Artifact; classifiers?: Record<string, Artifact> }
  natives?: Record<string, string>
  rules?: Rule[]
  extract?: { exclude?: string[] }
  url?: string
}

export type ArgValue = string | string[]

export type ArgEntry = string | { rules?: Rule[]; value: ArgValue }

export interface AssetIndexRef {
  id: string
  sha1: string
  size: number
  totalSize: number
  url: string
}

export interface VersionJson {
  id: string
  type: string
  inheritsFrom?: string
  mainClass: string
  assets?: string
  assetIndex?: AssetIndexRef
  downloads?: {
    client?: Artifact
    server?: Artifact
  }
  libraries?: Library[]
  arguments?: { game?: ArgEntry[]; jvm?: ArgEntry[] }
  minecraftArguments?: string
  javaVersion?: { component: string; majorVersion: number }
  releaseTime?: string
  complianceLevel?: number
}

export interface ResolvedVersion {
  version: VersionJson
  rootId: string
  versionDir: string
  clientJar: string
  nativesDir: string
  classpath: string[]
  assetIndexId: string
  assetsDir: string
  libraryDir: string
  javaMajor: number
}

export interface InstallReport {
  phase: string
  current: number
  total: number
  detail?: string
}

export type Reporter = (report: InstallReport) => void

export async function readVersionJson(id: string): Promise<VersionJson> {
  const file = join(paths.versions, id, `${id}.json`)
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as VersionJson
  } catch {
    throw new Error(`Falta el archivo de versión ${id}. Vuelve a instanciar el perfil.`)
  }
}

function dedupeLibraries(libraries: Library[]): Library[] {
  const seen = new Set<string>()
  const out: Library[] = []
  for (const lib of libraries) {
    if (seen.has(lib.name)) continue
    seen.add(lib.name)
    out.push(lib)
  }
  return out
}

/** Loads a version and merges it with its inheritsFrom parents (Forge/Fabric). */
export async function resolveVersionChain(id: string): Promise<VersionJson> {
  const chain: VersionJson[] = []
  let cursor: string | undefined = id
  let guard = 0
  while (cursor && guard++ < 10) {
    const json: VersionJson = await readVersionJson(cursor)
    chain.push(json)
    cursor = json.inheritsFrom
  }
  if (chain.length === 0) throw new Error(`No se encontró la versión ${id}`)
  if (chain.length === 1) return chain[0]

  // chain[0] = child ... chain[n] = root
  let merged: VersionJson = { ...chain[chain.length - 1], libraries: [...(chain[chain.length - 1].libraries || [])] }
  for (let i = chain.length - 2; i >= 0; i--) {
    const child = chain[i]
    merged = {
      ...merged,
      id: child.id,
      type: child.type || merged.type,
      mainClass: child.mainClass || merged.mainClass,
      assets: child.assets ?? merged.assets,
      assetIndex: child.assetIndex || merged.assetIndex,
      downloads: { ...merged.downloads, ...child.downloads },
      javaVersion: child.javaVersion || merged.javaVersion,
      complianceLevel: child.complianceLevel ?? merged.complianceLevel,
      libraries: dedupeLibraries([...(child.libraries || []), ...(merged.libraries || [])]),
      minecraftArguments: child.minecraftArguments || merged.minecraftArguments,
      arguments: {
        game: [...(merged.arguments?.game || []), ...(child.arguments?.game || [])],
        jvm: [...(merged.arguments?.jvm || []), ...(child.arguments?.jvm || [])]
      }
    }
  }
  return merged
}

interface NativeJob {
  artifact: Artifact
  name: string
  exclude: string[]
}

function nativeArchMatches(name: string): boolean {
  const arch = process.arch
  if (/natives-(windows|macos|linux)-arm64$/.test(name)) return arch === 'arm64'
  if (/natives-(windows|linux)-x86$/.test(name)) return arch === 'ia32'
  if (/natives-(windows|macos|linux)$/.test(name)) return arch !== 'arm64' && arch !== 'ia32'
  return true
}

export function collectLibraries(version: VersionJson): { classpath: Artifact[]; natives: NativeJob[] } {
  const classpath: Artifact[] = []
  const natives: NativeJob[] = []

  for (const lib of version.libraries || []) {
    if (!isAllowed(lib.rules)) continue

    if (lib.natives) {
      const raw = lib.natives[osName()]
      if (raw) {
        const classifier = raw.replace('${arch}', osArch() === 'x86_64' ? '64' : '32')
        const artifact = lib.downloads?.classifiers?.[classifier]
        if (artifact) {
          natives.push({ artifact, name: lib.name, exclude: lib.extract?.exclude || [] })
          continue
        }
      }
    }

    const artifact = lib.downloads?.artifact
    if (artifact?.url) {
      const path = artifact.path || ''
      if (path.includes('natives-')) {
        // Formato moderno (1.19+ / 26.x): los nativos van al classpath y LWJGL los carga del JAR.
        // Extraerlos y quitarlos del classpath rompe `lwjgl.dll` en estas versiones.
        if (nativeArchMatches(lib.name)) classpath.push(artifact)
      } else {
        classpath.push(artifact)
      }
      continue
    }

    // Artefacto generado por un instalador (Forge/NeoForge) o sin URL directa
    if (artifact?.path) {
      classpath.push(artifact)
      continue
    }

    // Librerías declaradas solo con coordenadas Maven + repositorio (Fabric/Quilt)
    if (lib.url && lib.name) {
      const relative = mavenRelative(lib.name)
      const url = `${lib.url.replace(/\/+$/, '')}/${relative.split('\\').join('/')}`
      classpath.push({ path: relative, url })
    }
  }
  return { classpath, natives }
}

function artifactPath(artifact: Artifact, coordinate: string): string {
  const relative = artifact.path || mavenRelative(coordinate)
  return join(paths.libraries, relative)
}

function mavenRelative(coordinate: string): string {
  const [coords, extRaw] = coordinate.split('@')
  const [group, artifact, version, classifier] = coords.split(':')
  const ext = extRaw || 'jar'
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`
  return join(...group.split('.'), artifact, version, file)
}

async function extractNatives(jobs: NativeJob[], nativesDir: string): Promise<void> {
  await fs.rm(nativesDir, { recursive: true, force: true })
  await fs.mkdir(nativesDir, { recursive: true })
  // Las versiones modernas apuntan java.library.path y las rutas de LWJGL/JNA a subcarpetas.
  for (const sub of ['java', 'jna', 'lwjgl', 'netty']) {
    await fs.mkdir(join(nativesDir, sub), { recursive: true })
  }
  for (const job of jobs) {
    const file = artifactPath(job.artifact, job.name)
    if (!(await exists(file))) continue
    try {
      const zip = new AdmZip(file)
      for (const entry of zip.getEntries()) {
        if (entry.isDirectory) continue
        const name = entry.entryName
        if (name.startsWith('META-INF/') || name === 'META-INF' || name.includes('module-info.class')) continue
        const base = name.split('/').pop() || name
        if (base.startsWith('.')) continue
        if (job.exclude.some((pattern) => new RegExp(pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')).test(base))) {
          continue
        }
        await fs.writeFile(join(nativesDir, base), entry.getData())
      }
    } catch (error) {
      log.warn(`No se pudo extraer nativos de ${file}: ${(error as Error).message}`)
    }
  }
}

async function ensureAssets(version: VersionJson, report: Reporter): Promise<string> {
  const index = version.assetIndex
  if (!index) return ''
  const indexPath = join(paths.assets, 'indexes', `${index.id}.json`)
  await downloadFile(index.url, indexPath, { sha1: index.sha1, size: index.size })
  const parsed = JSON.parse(await fs.readFile(indexPath, 'utf8')) as {
    objects: Record<string, { hash: string; size: number }>
  }
  const objects = Object.values(parsed.objects)
  let done = 0
  await mapPool(
    objects,
    24,
    async (object) => {
      const url = `https://resources.download.minecraft.net/${object.hash.slice(0, 2)}/${object.hash}`
      const dest = join(paths.assets, 'objects', object.hash.slice(0, 2), object.hash)
      await downloadFile(url, dest, { size: object.size })
    },
    (current, total) => {
      done = current
      report({ phase: 'assets', current, total, detail: `${total} archivos` })
    }
  )
  if (done === 0 && objects.length > 0) report({ phase: 'assets', current: objects.length, total: objects.length })
  return index.id
}

export async function ensureVersion(
  id: string,
  options: { skipAssets?: boolean; report?: Reporter } = {}
): Promise<ResolvedVersion> {
  const report = options.report || (() => undefined)
  report({ phase: 'resolve', current: 0, total: 1 })

  const version = await resolveVersionChain(id)
  const rootId = await findRootId(id)
  const versionDir = join(paths.versions, rootId)
  await fs.mkdir(versionDir, { recursive: true })

  // 1. Client jar de la versión base
  const client = version.downloads?.client
  if (!client?.url) throw new Error(`La versión ${rootId} no incluye cliente descargable`)
  const clientJar = join(versionDir, `${rootId}.jar`)
  report({ phase: 'client', current: 0, total: 1 })
  await downloadFile(client.url, clientJar, { sha1: client.sha1, size: client.size })
  report({ phase: 'client', current: 1, total: 1 })

  // 2. Librerías y nativos
  const { classpath, natives } = collectLibraries(version)
  // Los artefactos nativos también deben descargarse antes de extraerlos
  const downloadJobs = [...classpath, ...natives.map((job) => job.artifact)]
  const jobs = downloadJobs.filter((artifact) => Boolean(artifact.path || artifact.url))
  let libDone = 0
  await mapPool(
    jobs,
    16,
    async (artifact) => {
      const relative = artifact.path || 'unknown.jar'
      const dest = join(paths.libraries, relative)
      if (artifact.url) {
        await downloadFile(artifact.url, dest, { sha1: artifact.sha1, size: artifact.size })
      } else if (!(await exists(dest))) {
        log.warn(`Librería sin URL y no instalada: ${relative}`)
      }
    },
    (current, total) => {
      libDone = current
      report({ phase: 'libraries', current, total, detail: `${total} librerías` })
    }
  )
  if (libDone === 0) report({ phase: 'libraries', current: jobs.length, total: jobs.length })

  const nativesDir = join(versionDir, 'natives')
  await extractNatives(natives, nativesDir)
  report({ phase: 'natives', current: 1, total: 1 })

  // 3. Assets
  if (!options.skipAssets) await ensureAssets(version, report)
  else report({ phase: 'assets', current: 1, total: 1, detail: 'omitido' })

  // 4. Classpath final (mantener el orden de las librerías)
  const classpathFiles: string[] = []
  for (const artifact of classpath) {
    if (!artifact.path) continue
    classpathFiles.push(join(paths.libraries, artifact.path))
  }
  classpathFiles.push(clientJar)

  return {
    version,
    rootId,
    versionDir,
    clientJar,
    nativesDir,
    classpath: classpathFiles,
    assetIndexId: version.assetIndex?.id || 'legacy',
    assetsDir: paths.assets,
    libraryDir: paths.libraries,
    javaMajor: version.javaVersion?.majorVersion || 8
  }
}

export async function findRootId(id: string): Promise<string> {
  let cursor = id
  let guard = 0
  while (guard++ < 10) {
    const json = await readVersionJson(cursor)
    if (!json.inheritsFrom) return cursor
    cursor = json.inheritsFrom
  }
  return id
}

/** Downloads the raw version json for a vanilla Mojang version (without assets/libraries). */
export async function fetchVanillaVersionJson(versionId: string): Promise<VersionJson> {
  const entry = await getVersionEntry(versionId)
  const json = await (await fetch(entry.url, { headers: { 'User-Agent': 'GearLauncher/0.1.0' } })).json() as VersionJson
  const dir = join(paths.versions, versionId)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(join(dir, `${versionId}.json`), JSON.stringify(json, null, 2), 'utf8')
  return json
}
