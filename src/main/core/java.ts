import AdmZip from 'adm-zip'
import { execFile } from 'node:child_process'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { paths } from './paths'
import { downloadFile, exists, httpJson } from './download'
import { log } from './logbus'
import type { JavaInfo } from '../../shared/types'

const exec = promisify(execFile)
const isWindows = process.platform === 'win32'
const javaFile = isWindows ? 'java.exe' : 'java'

let cache: JavaInfo[] | null = null

export function parseJavaMajor(version: string): number {
  if (!version) return 0
  if (version.startsWith('1.')) return Number(version.split('.')[1]) || 0
  return Number(version.split(/[.\-+_]/)[0]) || 0
}

export async function inspectJava(path: string): Promise<JavaInfo | null> {
  try {
    if (!(await exists(path))) return null
    const { stdout, stderr } = await exec(path, ['-XshowSettings:properties', '-version'], {
      timeout: 15000,
      windowsHide: true,
      maxBuffer: 1024 * 1024
    })
    const text = `${stdout}\n${stderr}`
    const version = /java\.version = (\S+)/.exec(text)?.[1] || ''
    const vendor = /java\.vendor = (.+)/.exec(text)?.[1]?.trim() || 'Desconocido'
    const major = parseJavaMajor(version)
    if (!major) return null
    return { path, major, vendor, version }
  } catch {
    return null
  }
}

async function scanDir(base: string, depth = 3): Promise<string[]> {
  const found: string[] = []
  async function walk(dir: string, level: number): Promise<void> {
    if (level > depth) return
    let entries: string[] = []
    try {
      entries = await fs.readdir(dir)
    } catch {
      return
    }
    const direct = join(dir, 'bin', javaFile)
    if (await exists(direct)) {
      found.push(direct)
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry)
      const stat = await fs.stat(full).catch(() => null)
      if (stat?.isDirectory()) await walk(full, level + 1)
    }
  }
  await walk(base, 0)
  return found
}

async function fromPathCommand(): Promise<string[]> {
  const cmd = isWindows ? 'where' : 'which'
  try {
    const { stdout } = await exec(cmd, ['java'], { windowsHide: true, timeout: 8000 })
    return stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  } catch {
    return []
  }
}

export async function detectJavas(extraPath?: string): Promise<JavaInfo[]> {
  if (cache && !extraPath) return cache
  const candidates = new Set<string>()

  if (extraPath) candidates.add(extraPath)
  const javaHome = process.env.JAVA_HOME
  if (javaHome) candidates.add(join(javaHome, 'bin', javaFile))
  for (const path of await fromPathCommand()) candidates.add(path)

  const bases = [
    paths.runtimes,
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, 'Programs', 'Eclipse Adoptium') : '',
    process.env.APPDATA ? join(process.env.APPDATA, '.minecraft', 'runtime') : '',
    process.env.ProgramFiles ? join(process.env.ProgramFiles, 'Java') : '',
    process.env.ProgramFiles ? join(process.env.ProgramFiles, 'Eclipse Adoptium') : '',
    process.env.ProgramFiles ? join(process.env.ProgramFiles, 'Microsoft') : ''
  ].filter(Boolean)

  for (const base of bases) {
    for (const path of await scanDir(base)) candidates.add(path)
  }

  const infos: JavaInfo[] = []
  const seen = new Set<string>()
  for (const path of candidates) {
    const key = path.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    const info = await inspectJava(path)
    if (info) infos.push(info)
  }
  infos.sort((a, b) => b.major - a.major)
  if (!extraPath) cache = infos
  return infos
}

export function clearJavaCache(): void {
  cache = null
}

export async function pickJava(requiredMajor: number, preferredPath?: string): Promise<JavaInfo | null> {
  const javas = await detectJavas(preferredPath)
  if (preferredPath) {
    const preferred = javas.find((j) => j.path.toLowerCase() === preferredPath.toLowerCase())
    // Solo se respeta la ruta elegida si puede ejecutar esta versión
    if (
      preferred &&
      (preferred.major === requiredMajor || (requiredMajor >= 16 && preferred.major > requiredMajor))
    ) {
      return preferred
    }
  }
  const exact = javas.find((j) => j.major === requiredMajor)
  if (exact) return exact
  if (requiredMajor >= 16) {
    const compatible = javas
      .filter((j) => j.major >= requiredMajor)
      .sort((a, b) => a.major - b.major)[0]
    if (compatible) return compatible
  }
  return null
}

interface AdoptiumAsset {
  binary: { package: { link: string; name: string; size: number } }
  version: { semver: string; major: number }
  release_name: string
}

export async function downloadJava(major: number): Promise<string> {
  const supportedMajor = major === 16 ? 17 : major
  const osParam = process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux'
  const archParam = process.arch === 'arm64' ? 'aarch64' : 'x64'
  const url = `https://api.adoptium.net/v3/assets/latest/${supportedMajor}/hotspot?os=${osParam}&architecture=${archParam}&image_type=jre&vendor=eclipse`
  log.info(`Buscando Java ${supportedMajor} en Adoptium…`)
  const assets = await httpJson<AdoptiumAsset[]>(url)
  if (!assets.length) throw new Error(`No hay un JRE ${supportedMajor} disponible para tu sistema`)

  const asset = assets[0]
  const archive = join(paths.runtimes, 'downloads', asset.binary.package.name)
  await fs.mkdir(join(paths.runtimes, 'downloads'), { recursive: true })
  log.info(`Descargando ${asset.binary.package.name} (${Math.round(asset.binary.package.size / 1024 / 1024)} MB)…`)
  await downloadFile(asset.binary.package.link, archive, { size: asset.binary.package.size })

  const target = join(paths.runtimes, `jre-${supportedMajor}`)
  await fs.rm(target, { recursive: true, force: true })
  await fs.mkdir(target, { recursive: true })
  if (!asset.binary.package.name.endsWith('.zip')) {
    throw new Error('Formato de archivo no soportado en esta plataforma (se esperaba .zip)')
  }
  const zip = new AdmZip(archive)
  zip.extractAllTo(target, true)

  const found = await scanDir(target, 4)
  if (!found.length) throw new Error('No se encontró java.exe dentro del JRE descargado')
  clearJavaCache()
  log.info(`Java ${major} instalado en ${found[0]}`)
  return found[0]
}

export async function ensureJava(requiredMajor: number, preferredPath?: string): Promise<JavaInfo> {
  const existing = await pickJava(requiredMajor, preferredPath)
  if (existing) return existing
  log.warn(`No se encontró Java ${requiredMajor}. Descargando automáticamente…`)
  const path = await downloadJava(requiredMajor)
  const info = await inspectJava(path)
  if (!info) throw new Error('El Java descargado no funciona correctamente')
  return info
}
