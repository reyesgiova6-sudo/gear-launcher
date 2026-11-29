import { app } from 'electron'
import { join, resolve } from 'node:path'

const USER_DATA = app.getPath('userData')
let contentRoot = USER_DATA

/** Carpeta por defecto (config, logs y datos si no se elige otra). */
export function defaultContentRoot(): string {
  return USER_DATA
}

export function getContentRoot(): string {
  return contentRoot
}

/** Cambia la raíz donde viven instancias, versiones, assets y runtimes. */
export function setContentRoot(root: string): void {
  contentRoot = root && root.trim() ? resolve(root) : USER_DATA
}

export const userDataDir = USER_DATA

/**
 * Rutas dinámicas: se recalculan según la carpeta de datos elegida.
 * El config.json, logs y metadatos pequeños se quedan en userData.
 */
export const paths = {
  get root(): string {
    return contentRoot
  },
  get data(): string {
    return join(contentRoot, 'data')
  },
  get versions(): string {
    return join(contentRoot, 'data', 'versions')
  },
  get libraries(): string {
    return join(contentRoot, 'data', 'libraries')
  },
  get assets(): string {
    return join(contentRoot, 'data', 'assets')
  },
  get instances(): string {
    return join(contentRoot, 'instances')
  },
  get runtimes(): string {
    return join(contentRoot, 'runtimes')
  },
  get backups(): string {
    return join(contentRoot, 'backups')
  }
}

export const META = join(USER_DATA, 'meta')
export const LOGS = join(USER_DATA, 'logs')
export const CONFIG_FILE = join(USER_DATA, 'config.json')
export const BACKGROUND_FILE = join(USER_DATA, 'background.img')

export const instanceDir = (id: string): string => join(paths.instances, id)

export const mavenPath = (coordinate: string): string => {
  // group:artifact:version[:classifier][@ext]
  const [coords, extRaw] = coordinate.split('@')
  const parts = coords.split(':')
  const [group, artifact, version, classifier] = parts
  const ext = extRaw || 'jar'
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`
  return join(...group.split('.'), artifact, version, file)
}

export const mavenUrl = (coordinate: string, base = 'https://libraries.minecraft.net/'): string => {
  const [coords, extRaw] = coordinate.split('@')
  const parts = coords.split(':')
  const [group, artifact, version, classifier] = parts
  const ext = extRaw || 'jar'
  const file = `${artifact}-${version}${classifier ? `-${classifier}` : ''}.${ext}`
  return `${base}${group.split('.').join('/')}/${artifact}/${version}/${file}`
}
