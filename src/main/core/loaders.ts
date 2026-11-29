import AdmZip from 'adm-zip'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { mavenPath, paths } from './paths'
import { downloadFile, exists, httpJson } from './download'
import { fetchVanillaVersionJson } from './mojang'
import { ensureJava } from './java'
import { log } from './logbus'
import { loaderVersionId } from './meta'
import type { LoaderType } from '../../shared/types'

interface FabricProfile {
  id: string
  inheritsFrom: string
  mainClass: string
  libraries?: unknown[]
  arguments?: unknown
}

async function saveVersionJson(id: string, data: unknown): Promise<string> {
  const dir = join(paths.versions, id)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(join(dir, `${id}.json`), JSON.stringify(data, null, 2), 'utf8')
  return id
}

export async function installFabricLike(
  type: 'fabric' | 'quilt',
  mcVersion: string,
  loaderVersion: string
): Promise<string> {
  const id = loaderVersionId(type, mcVersion, loaderVersion)
  const url =
    type === 'fabric'
      ? `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}/${loaderVersion}/profile/json`
      : `https://meta.quiltmc.org/v3/versions/loader/${mcVersion}/${loaderVersion}/profile/json`

  log.info(`Instalando ${type === 'fabric' ? 'Fabric' : 'Quilt'} ${loaderVersion} para ${mcVersion}…`)
  const profile = await httpJson<FabricProfile>(url)
  await fetchVanillaVersionJson(mcVersion)
  profile.id = id
  profile.inheritsFrom = profile.inheritsFrom || mcVersion
  await saveVersionJson(id, profile)
  log.info(`Perfil ${id} listo`)
  return id
}

// ---------------------------------------------------------------- Forge / NeoForge

interface Processor {
  sides?: string[]
  jar: string
  classpath?: string[]
  args: string[]
  outputs?: Record<string, string>
}

interface InstallProfile {
  spec?: number
  version?: string
  minecraft?: string
  json?: string
  path?: string
  data?: Record<string, string | { client?: string; server?: string }>
  processors?: Processor[]
  libraries?: { name: string; downloads?: { artifact?: { path?: string; url?: string; sha1?: string; size?: number } } }[]
  install?: { filePath: string; path: string }
  versionInfo?: Record<string, unknown>
}

function mavenUrlFor(coordinate: string, base: string): string {
  const [coords, extRaw] = coordinate.split('@')
  const [group, artifact, version, classifier] = coords.split(':')
  const ext = extRaw || 'jar'
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`
  return `${base}${group.split('.').join('/')}/${artifact}/${version}/${file}`
}

async function ensureMaven(coordinate: string, base: string): Promise<string> {
  const relative = mavenPath(coordinate)
  const dest = join(paths.libraries, relative)
  if (await exists(dest)) return dest
  await downloadFile(mavenUrlFor(coordinate, base), dest, {})
  return dest
}

/** Resolves a Maven coordinate, allowing artifacts that a processor will generate later. */
async function resolveMavenArtifact(coordinate: string, base: string): Promise<string> {
  const relative = mavenPath(coordinate)
  const dest = join(paths.libraries, relative)
  if (await exists(dest)) return dest
  try {
    await downloadFile(mavenUrlFor(coordinate, base), dest, {})
  } catch {
    log.info(`Se generará durante la instalación: ${relative}`)
  }
  return dest
}

async function readMainClass(jarPath: string): Promise<string> {
  try {
    const zip = new AdmZip(jarPath)
    const manifest = zip.getEntry('META-INF/MANIFEST.MF')
    if (!manifest) throw new Error('sin MANIFEST')
    const text = manifest.getData().toString('utf8')
    const match = /^Main-Class:\s*(\S+)/im.exec(text)
    if (!match) throw new Error('sin Main-Class')
    return match[1].trim()
  } catch (error) {
    throw new Error(`No se pudo leer la clase principal de ${jarPath}: ${(error as Error).message}`)
  }
}

function runJava(
  javaPath: string,
  mainClass: string,
  classpath: string[],
  args: string[],
  cwd: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    log.info(`Procesador: ${mainClass}`)
    const verbose =
      process.argv.includes('--selftest') || process.argv.includes('--selftest-forge')
    if (verbose) console.log(`[proc] ${mainClass} ${args.join(' ')}`)
    const child = spawn(
      javaPath,
      ['-Xmx2G', '-cp', classpath.join(process.platform === 'win32' ? ';' : ':'), mainClass, ...args],
      { cwd, windowsHide: true }
    )
    const emit = (data: Buffer): void => {
      for (const line of data.toString().split(/\r?\n/)) {
        if (!line.trim()) continue
        log.game(line)
        if (verbose) console.log(`[proc] ${line}`)
      }
    }
    child.stdout?.on('data', emit)
    child.stderr?.on('data', emit)
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`El procesador ${mainClass} terminó con código ${code}`))
    })
  })
}

async function installModernForge(
  type: 'forge' | 'neoforge',
  mcVersion: string,
  loaderVersion: string
): Promise<string> {
  const id = loaderVersionId(type, mcVersion, loaderVersion)
  const installerName =
    type === 'forge'
      ? `forge-${mcVersion}-${loaderVersion}-installer.jar`
      : `neoforge-${loaderVersion}-installer.jar`
  const installerUrl =
    type === 'forge'
      ? `https://maven.minecraftforge.net/net/minecraftforge/forge/${mcVersion}-${loaderVersion}/${installerName}`
      : `https://maven.neoforged.net/releases/net/neoforged/neoforge/${loaderVersion}/${installerName}`

  const installerDir = join(paths.runtimes, 'installers')
  await fs.mkdir(installerDir, { recursive: true })
  const installerPath = join(installerDir, installerName)
  log.info(`Descargando instalador de ${type === 'forge' ? 'Forge' : 'NeoForge'} ${loaderVersion}…`)
  await downloadFile(installerUrl, installerPath, {})

  const zip = new AdmZip(installerPath)
  const profileEntry = zip.getEntry('install_profile.json')
  if (!profileEntry) throw new Error('El instalador no contiene install_profile.json')
  const profile = JSON.parse(profileEntry.getData().toString('utf8')) as InstallProfile

  if (!profile.processors || profile.spec === undefined) {
    throw new Error(
      `${type === 'forge' ? 'Forge' : 'NeoForge'} ${loaderVersion} usa el instalador antiguo y aún no está soportado. Prueba 1.13 o superior.`
    )
  }

  // 1. Versión base de Mojang + cliente
  const vanilla = await fetchVanillaVersionJson(mcVersion)
  const clientJar = join(paths.versions, mcVersion, `${mcVersion}.jar`)
  const clientDownload = vanilla.downloads?.client
  if (clientDownload?.url) {
    await downloadFile(clientDownload.url, clientJar, {
      sha1: clientDownload.sha1,
      size: clientDownload.size
    })
  }

  // 2. JSON de versión parcheada
  const versionJsonEntryName = (profile.json || '/version.json').replace(/^\//, '')
  const versionEntry = zip.getEntry(versionJsonEntryName)
  if (!versionEntry) throw new Error('El instalador no contiene version.json')
  const versionJson = JSON.parse(versionEntry.getData().toString('utf8')) as Record<string, unknown>
  versionJson.id = id
  versionJson.inheritsFrom = mcVersion
  await saveVersionJson(id, versionJson)

  // 3. Librerías del instalador
  const base = type === 'forge' ? 'https://maven.minecraftforge.net/' : 'https://maven.neoforged.net/releases/'
  const libs = profile.libraries || []
  log.info(`Descargando ${libs.length} librerías del instalador…`)
  for (const lib of libs) {
    const artifact = lib.downloads?.artifact
    if (artifact?.url && artifact.path) {
      await downloadFile(artifact.url, join(paths.libraries, artifact.path), {
        sha1: artifact.sha1,
        size: artifact.size
      })
    } else if (lib.name) {
      await ensureMaven(lib.name, base)
    }
  }

  // 4. Datos del instalador (rutas y artefactos)
  const data: Record<string, string> = {
    SIDE: 'client',
    MINECRAFT_JAR: clientJar,
    MINECRAFT_VERSION: mcVersion,
    ROOT: join(paths.libraries, '..'),
    INSTALLER: installerPath,
    LIBRARY_DIR: paths.libraries
  }

  const installerDataDir = join(installerDir, `${installerName}-data`)

  const mavenCache = new Map<string, string>()
  const resolveCoord = async (coordinate: string): Promise<string> => {
    const cached = mavenCache.get(coordinate)
    if (cached) return cached
    const resolved = await resolveMavenArtifact(coordinate, base)
    mavenCache.set(coordinate, resolved)
    return resolved
  }

  const coordinates = new Set<string>()
  for (const value of Object.values(profile.data || {})) {
    const raw = typeof value === 'string' ? value : value.client
    if (raw?.startsWith('[') && raw.endsWith(']')) coordinates.add(raw.slice(1, -1))
  }
  for (const processor of profile.processors || []) {
    for (const arg of processor.args) {
      for (const match of arg.matchAll(/\[([^\]]+)\]/g)) coordinates.add(match[1])
    }
  }
  for (const coordinate of coordinates) await resolveCoord(coordinate)

  for (const [key, value] of Object.entries(profile.data || {})) {
    const raw = typeof value === 'string' ? value : value.client
    if (!raw) continue

    if (raw.startsWith('[') && raw.endsWith(']')) {
      data[key] = await resolveCoord(raw.slice(1, -1))
    } else if (raw.startsWith("'") && raw.endsWith("'")) {
      data[key] = raw.slice(1, -1)
    } else if (raw.startsWith('/')) {
      // Archivo dentro del instalador (p. ej. /data/client.lzma)
      const entryName = raw.slice(1)
      const entry = zip.getEntry(entryName)
      if (entry) {
        const dest = join(installerDataDir, entryName)
        await fs.mkdir(join(dest, '..'), { recursive: true })
        await fs.writeFile(dest, entry.getData())
        data[key] = dest
      } else {
        data[key] = raw
      }
    } else {
      data[key] = raw
    }
  }

  const replaceTokens = (input: string): string =>
    input
      .replace(/\[([^\]]+)\]/g, (full, coordinate: string) => mavenCache.get(coordinate) || full)
      .replace(/\{([^}]+)\}/g, (full, token: string) => {
        if (data[token] !== undefined) return data[token]
        if (token === 'ROOT') return join(paths.libraries, '..')
        return full
      })

  // 5. Ejecutar procesadores
  const requiredJava = type === 'forge' && /^1\.(1[3-6])/.test(mcVersion) ? 8 : 17
  const javaInfo = await ensureJava(requiredJava)
  const cwd = join(paths.libraries, '..')

  try {
    for (const processor of profile.processors || []) {
      if (processor.sides && !processor.sides.includes('client')) continue
      const jar = await ensureMaven(processor.jar, base)
      const classpath = [jar]
      for (const entry of processor.classpath || []) {
        classpath.push(await ensureMaven(entry, base))
      }
      const mainClass = await readMainClass(jar)
      const args = processor.args.map(replaceTokens)
      await runJava(javaInfo.path, mainClass, classpath, args, cwd)

      for (const [coordinate, expected] of Object.entries(processor.outputs || {})) {
        const expanded = replaceTokens(coordinate)
        const outputPath = isAbsolute(expanded) ? expanded : join(paths.libraries, mavenPath(expanded))
        if (!(await exists(outputPath))) {
          throw new Error(
            `El procesador no generó ${expected || coordinate}. Revisa la consola para más detalles.`
          )
        }
      }
    }
  } catch (error) {
    // Permite reintentar la instalación desde cero en el próximo arranque
    await fs.rm(join(paths.versions, id), { recursive: true, force: true }).catch(() => undefined)
    throw error
  }

  log.info(`${type === 'forge' ? 'Forge' : 'NeoForge'} ${loaderVersion} instalado correctamente`)
  return id
}

export async function prepareModdedVersion(
  type: LoaderType,
  mcVersion: string,
  loaderVersion?: string
): Promise<string> {
  switch (type) {
    case 'vanilla': {
      await fetchVanillaVersionJson(mcVersion)
      return mcVersion
    }
    case 'fabric':
    case 'quilt': {
      if (!loaderVersion) throw new Error('Falta la versión del loader')
      return installFabricLike(type, mcVersion, loaderVersion)
    }
    case 'forge':
    case 'neoforge': {
      if (!loaderVersion) throw new Error('Falta la versión del loader')
      return installModernForge(type, mcVersion, loaderVersion)
    }
    default:
      throw new Error(`Loader no soportado: ${type}`)
  }
}

export async function loaderInstalled(versionId: string): Promise<boolean> {
  return exists(join(paths.versions, versionId, `${versionId}.json`))
}
