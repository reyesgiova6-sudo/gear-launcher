import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { META } from './paths'
import { httpJson, httpText } from './download'
import type { LoaderVersion, LoaderType, VersionSummary } from '../../shared/types'

const MANIFEST_URL = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json'
const MANIFEST_FILE = join(META, 'version_manifest_v2.json')
const MANIFEST_TTL = 1000 * 60 * 60 * 6

interface Manifest {
  latest: { release: string; snapshot: string }
  versions: VersionSummary[]
}

let manifestCache: Manifest | null = null

export async function getVersionManifest(force = false): Promise<Manifest> {
  if (manifestCache && !force) return manifestCache
  try {
    const stat = await fs.stat(MANIFEST_FILE)
    if (!force && Date.now() - stat.mtimeMs < MANIFEST_TTL) {
      manifestCache = JSON.parse(await fs.readFile(MANIFEST_FILE, 'utf8')) as Manifest
      return manifestCache
    }
  } catch {
    /* no cache */
  }
  const manifest = await httpJson<Manifest>(MANIFEST_URL)
  await fs.mkdir(META, { recursive: true })
  await fs.writeFile(MANIFEST_FILE, JSON.stringify(manifest), 'utf8')
  manifestCache = manifest
  return manifest
}

export async function getVersionEntry(versionId: string): Promise<VersionSummary & { url: string }> {
  const manifest = await getVersionManifest()
  const entry = (manifest.versions as (VersionSummary & { url: string })[]).find((v) => v.id === versionId)
  if (!entry) throw new Error(`La versión ${versionId} no existe en el manifiesto de Mojang`)
  return entry
}

export async function getFabricVersions(mcVersion: string): Promise<LoaderVersion[]> {
  const data = await httpJson<{ loader: { version: string; stable: boolean } }[]>(
    `https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`
  )
  return data.map((v) => ({ version: v.loader.version, stable: v.loader.stable }))
}

export async function getQuiltVersions(mcVersion: string): Promise<LoaderVersion[]> {
  const data = await httpJson<{ loader: { version: string; stable?: boolean } }[]>(
    `https://meta.quiltmc.org/v3/versions/loader/${mcVersion}`
  )
  return data.map((v) => ({ version: v.loader.version, stable: v.loader.stable !== false }))
}

interface ForgePromos {
  promos: Record<string, string>
}

export async function getForgeVersions(mcVersion: string): Promise<LoaderVersion[]> {
  const data = await httpJson<ForgePromos>(
    'https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json'
  )
  const set = new Map<string, boolean>()
  for (const [key, version] of Object.entries(data.promos)) {
    if (!key.startsWith(`${mcVersion}-`)) continue
    const stable = key.endsWith('-recommended')
    set.set(version, (set.get(version) || false) || stable)
  }
  return [...set.entries()]
    .map(([version, stable]) => ({ version, stable }))
    .sort((a, b) => compareVersions(b.version, a.version))
}

export async function getNeoForgeVersions(mcVersion: string): Promise<LoaderVersion[]> {
  const [major, minor, patch] = mcVersion.split('.').map((n) => Number(n))
  if (major !== 1) return []
  const prefix = patch !== undefined ? `${minor}.${patch}.` : `${minor}.0.`
  if (minor < 20 || (minor === 20 && (patch ?? 0) < 2)) return []
  const xml = await httpText('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml')
  const versions = [...xml.matchAll(/<version>([^<]+)<\/version>/g)].map((m) => m[1])
  return versions
    .filter((v) => v.startsWith(prefix))
    .sort((a, b) => compareVersions(b, a))
    .map((version) => ({ version, stable: !/-(beta|alpha)/i.test(version) }))
}

function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.\-+]/).map((n) => Number(n) || 0)
  const pb = b.split(/[.\-+]/).map((n) => Number(n) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

export async function getLoaderVersions(type: LoaderType, mcVersion: string): Promise<LoaderVersion[]> {
  switch (type) {
    case 'fabric':
      return getFabricVersions(mcVersion)
    case 'quilt':
      return getQuiltVersions(mcVersion)
    case 'forge':
      return getForgeVersions(mcVersion)
    case 'neoforge':
      return getNeoForgeVersions(mcVersion)
    default:
      return []
  }
}

export function loaderVersionId(type: LoaderType, mcVersion: string, loaderVersion?: string): string {
  switch (type) {
    case 'fabric':
      return `fabric-loader-${loaderVersion}-${mcVersion}`
    case 'quilt':
      return `quilt-loader-${loaderVersion}-${mcVersion}`
    case 'forge':
      return `${mcVersion}-forge-${loaderVersion}`
    case 'neoforge':
      return `neoforge-${loaderVersion}`
    default:
      return mcVersion
  }
}

export { compareVersions }
