import { app } from 'electron'
import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { getConfig, saveConfig } from './store'
import { downloadFile } from './download'
import { refreshMicrosoft } from './auth'
import { userDataDir } from './paths'
import { log } from './logbus'
import type { Account, LocalSkin, SkinData } from '../../shared/types'

interface ProfileTexture {
  url: string
  metadata?: { model?: string }
}

interface ProfileTextures {
  SKIN?: ProfileTexture
  CAPE?: ProfileTexture
}

interface MojangProfile {
  id: string
  name: string
  properties: { name: string; value: string }[]
}

const profileCache = new Map<string, { at: number; skinUrl?: string; capeUrl?: string; slim: boolean }>()
const PROFILE_TTL = 1000 * 60 * 3

function resourcePath(...parts: string[]): string {
  const base = app.isPackaged
    ? join(process.resourcesPath, 'skins')
    : join(app.getAppPath(), 'resources', 'skins')
  return join(base, ...parts)
}

function skinCacheDir(): string {
  return join(userDataDir, 'skins')
}

function localSkinPath(account: Account): string {
  return join(skinCacheDir(), `local-${account.uuid}.png`)
}

async function toDataUrl(buffer: Buffer): Promise<string> {
  return `data:image/png;base64,${buffer.toString('base64')}`
}

async function cachedTexture(url: string): Promise<string> {
  const normalized = url.replace(/^http:\/\//i, 'https://')
  const hash = createHash('sha1').update(normalized).digest('hex')
  const dir = skinCacheDir()
  await fs.mkdir(dir, { recursive: true })
  const file = join(dir, `${hash}.png`)
  await downloadFile(normalized, file, {})
  return toDataUrl(await fs.readFile(file))
}

export async function defaultSkin(slim = false): Promise<SkinData> {
  try {
    const buffer = await fs.readFile(resourcePath(slim ? 'alex.png' : 'steve.png'))
    return { skin: await toDataUrl(buffer), cape: null, slim, source: 'default' }
  } catch {
    return { skin: '', cape: null, slim, source: 'default' }
  }
}

async function fetchProfileSkin(account: Account): Promise<SkinData | null> {
  const cached = profileCache.get(account.uuid)
  if (cached && Date.now() - cached.at < PROFILE_TTL) {
    if (!cached.skinUrl) return null
    return {
      accountId: account.id,
      skin: await cachedTexture(cached.skinUrl),
      cape: cached.capeUrl ? await cachedTexture(cached.capeUrl) : null,
      slim: cached.slim,
      source: 'mojang',
      name: account.name
    }
  }

  const response = await fetch(
    `https://sessionserver.mojang.com/session/minecraft/profile/${account.uuid.replace(/-/g, '')}`,
    { headers: { 'User-Agent': 'GearLauncher/0.2.0' } }
  )
  if (response.status === 204 || response.status === 404) {
    profileCache.set(account.uuid, { at: Date.now(), slim: false })
    return null
  }
  if (!response.ok) throw new Error(`Mojang respondió ${response.status} al pedir el perfil`)

  const profile = (await response.json()) as MojangProfile
  const property = profile.properties?.find((item) => item.name === 'textures')
  if (!property) return null

  let textures: ProfileTextures = {}
  try {
    const decoded = JSON.parse(Buffer.from(property.value, 'base64').toString('utf8')) as {
      textures?: ProfileTextures
    }
    textures = decoded.textures || {}
  } catch {
    return null
  }

  const skinUrl = textures.SKIN?.url
  const capeUrl = textures.CAPE?.url
  const slim = textures.SKIN?.metadata?.model === 'slim'
  profileCache.set(account.uuid, { at: Date.now(), skinUrl, capeUrl, slim })
  if (!skinUrl) return null

  return {
    accountId: account.id,
    skin: await cachedTexture(skinUrl),
    cape: capeUrl ? await cachedTexture(capeUrl) : null,
    slim,
    source: 'mojang',
    name: account.name
  }
}

async function resolveAccount(accountId?: string): Promise<Account | undefined> {
  const config = await getConfig()
  return accountId
    ? config.accounts.find((account) => account.id === accountId)
    : config.accounts.find((account) => account.id === config.activeAccountId)
}

export async function loadSkin(accountId?: string): Promise<SkinData> {
  const account = await resolveAccount(accountId)
  if (!account) return defaultSkin()

  if (account.type === 'offline') {
    try {
      const local = await fs.readFile(localSkinPath(account))
      return {
        accountId: account.id,
        skin: await toDataUrl(local),
        cape: null,
        slim: false,
        source: 'local',
        name: account.name
      }
    } catch {
      return { ...(await defaultSkin()), accountId: account.id, name: account.name }
    }
  }

  try {
    const profile = await fetchProfileSkin(account)
    if (profile) return profile
  } catch (error) {
    log.warn(`No se pudo cargar la skin de ${account.name}: ${(error as Error).message}`)
  }
  return { ...(await defaultSkin()), accountId: account.id, name: account.name }
}

function pngSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24) return null
  const signature = buffer.subarray(0, 8).toString('hex')
  if (signature !== '89504e470d0a1a0a') return null
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

async function ensureToken(account: Account): Promise<string> {
  let current = account
  if (current.type !== 'microsoft') {
    throw new Error('Solo las cuentas de Microsoft pueden subir skins a Minecraft')
  }
  if (!current.accessToken || (current.expiresAt && current.expiresAt < Date.now() + 60_000)) {
    const config = await getConfig()
    current = await refreshMicrosoft(config.settings.microsoftClientId, current)
    config.accounts = config.accounts.map((item) => (item.id === current.id ? current : item))
    await saveConfig(config)
    profileCache.delete(current.uuid)
  }
  if (!current.accessToken) throw new Error('La sesión no tiene token; vuelve a iniciar sesión')
  return current.accessToken
}

async function uploadToMojang(
  token: string,
  bytes: Buffer,
  variant: 'classic' | 'slim'
): Promise<{ ok: boolean; status: number; detail: string }> {
  const form = new FormData()
  form.append('variant', variant)
  form.append('file', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'skin.png')

  const response = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form
  })
  if (response.ok) return { ok: true, status: response.status, detail: '' }
  const detail = (await response.text().catch(() => '')).slice(0, 300)
  return { ok: false, status: response.status, detail }
}

export async function uploadSkin(
  accountId: string,
  rawBytes: Uint8Array,
  variant: 'classic' | 'slim'
): Promise<SkinData> {
  const bytes = Buffer.from(rawBytes)
  if (bytes.length > 2 * 1024 * 1024) throw new Error('La skin pesa demasiado (máximo 2 MB)')
  const size = pngSize(bytes)
  if (!size) throw new Error('El archivo no es un PNG válido')
  if (size.width !== 64 || size.height !== 64) {
    throw new Error(`La skin debe ser 64x64 px (recibido ${size.width}x${size.height})`)
  }

  const account = await resolveAccount(accountId)
  if (!account) throw new Error('Cuenta no encontrada')

  await fs.mkdir(skinCacheDir(), { recursive: true })
  await fs.writeFile(localSkinPath(account), bytes)

  if (account.type === 'offline') {
    log.info(`Skin local guardada para ${account.name} (cuenta offline)`)
    return {
      accountId: account.id,
      skin: await toDataUrl(bytes),
      cape: null,
      slim: variant === 'slim',
      source: 'local',
      name: account.name
    }
  }

  let token = await ensureToken(account)
  let result = await uploadToMojang(token, bytes, variant)

  if (!result.ok && (result.status === 401 || result.status === 403)) {
    const config = await getConfig()
    const refreshed = await refreshMicrosoft(config.settings.microsoftClientId, account)
    config.accounts = config.accounts.map((item) => (item.id === refreshed.id ? refreshed : item))
    await saveConfig(config)
    token = refreshed.accessToken || ''
    if (token) result = await uploadToMojang(token, bytes, variant)
  }

  if (!result.ok) {
    throw new Error(
      `Mojang rechazó la skin (${result.status})${result.detail ? `: ${result.detail}` : ''}`
    )
  }

  profileCache.delete(account.uuid)
  log.info(`Skin subida para ${account.name} (${variant})`)
  return {
    accountId: account.id,
    skin: await toDataUrl(bytes),
    cape: null,
    slim: variant === 'slim',
    source: 'local',
    name: account.name
  }
}

export async function resetSkin(accountId: string): Promise<SkinData> {
  const account = await resolveAccount(accountId)
  if (!account) throw new Error('Cuenta no encontrada')

  await fs.rm(localSkinPath(account), { force: true }).catch(() => undefined)
  if (account.type === 'microsoft') {
    const token = await ensureToken(account)
    const response = await fetch('https://api.minecraftservices.com/minecraft/profile/skins/active', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    })
    if (!response.ok && response.status !== 204) {
      throw new Error(`Mojang no pudo restablecer la skin (${response.status})`)
    }
    profileCache.delete(account.uuid)
    log.info(`Skin restablecida para ${account.name}`)
  }

  return { ...(await defaultSkin()), accountId: account.id, name: account.name }
}

export async function saveSkinData(accountId: string): Promise<{ name: string; buffer: Buffer } | null> {
  const account = await resolveAccount(accountId)
  if (account) {
    try {
      const local = await fs.readFile(localSkinPath(account))
      return { name: `${account.name}-skin.png`, buffer: local }
    } catch {
      /* sin copia local */
    }
  }
  const data = await loadSkin(accountId)
  if (!data.skin.startsWith('data:image/png;base64,')) return null
  const buffer = Buffer.from(data.skin.split(',')[1], 'base64')
  return { name: `${data.name || 'skin'}-skin.png`, buffer }
}

export function clearSkinCache(): void {
  profileCache.clear()
}

// ---------------------------------------------------------------------------
// Biblioteca de skins locales
// ---------------------------------------------------------------------------

interface LibraryEntry {
  id: string
  name: string
  slim: boolean
  createdAt: number
}

function libraryDir(): string {
  return join(skinCacheDir(), 'library')
}

function libraryIndex(): string {
  return join(libraryDir(), 'index.json')
}

async function readLibraryIndex(): Promise<LibraryEntry[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(libraryIndex(), 'utf8')) as {
      skins?: LibraryEntry[]
    }
    if (!Array.isArray(parsed.skins)) return []
    return parsed.skins.filter(
      (entry) =>
        entry &&
        typeof entry.id === 'string' &&
        typeof entry.name === 'string' &&
        typeof entry.slim === 'boolean' &&
        typeof entry.createdAt === 'number'
    )
  } catch {
    return []
  }
}

async function writeLibraryIndex(entries: LibraryEntry[]): Promise<void> {
  await fs.mkdir(libraryDir(), { recursive: true })
  const tmp = `${libraryIndex()}.tmp`
  await fs.writeFile(tmp, JSON.stringify({ skins: entries }, null, 2), 'utf8')
  await fs.rename(tmp, libraryIndex())
}

function validateSkinBytes(bytes: Buffer): void {
  if (bytes.length > 2 * 1024 * 1024) throw new Error('La skin pesa demasiado (máximo 2 MB)')
  const size = pngSize(bytes)
  if (!size) throw new Error('El archivo no es un PNG válido')
  if (size.width !== 64 || size.height !== 64) {
    throw new Error(`La skin debe ser 64x64 px (recibido ${size.width}x${size.height})`)
  }
}

export async function listLocalSkins(): Promise<LocalSkin[]> {
  const entries = await readLibraryIndex()
  const skins: LocalSkin[] = []
  for (const entry of entries) {
    try {
      const buffer = await fs.readFile(join(libraryDir(), `${entry.id}.png`))
      skins.push({ ...entry, dataUrl: await toDataUrl(buffer) })
    } catch {
      /* archivo borrado a mano: se ignora */
    }
  }
  return skins.sort((a, b) => b.createdAt - a.createdAt)
}

export async function saveLocalSkin(
  name: string,
  rawBytes: Uint8Array,
  slim: boolean
): Promise<LocalSkin> {
  const bytes = Buffer.from(rawBytes)
  validateSkinBytes(bytes)
  const cleanName = name.trim().slice(0, 40) || 'Mi skin'
  const id = randomUUID()
  await fs.mkdir(libraryDir(), { recursive: true })
  await fs.writeFile(join(libraryDir(), `${id}.png`), bytes)

  const entries = await readLibraryIndex()
  const entry: LibraryEntry = { id, name: cleanName, slim, createdAt: Date.now() }
  entries.push(entry)
  await writeLibraryIndex(entries)
  log.info(`Skin guardada en la biblioteca: ${cleanName}`)
  return { ...entry, dataUrl: await toDataUrl(bytes) }
}

export async function deleteLocalSkin(id: string): Promise<void> {
  const entries = await readLibraryIndex()
  await writeLibraryIndex(entries.filter((entry) => entry.id !== id))
  await fs.rm(join(libraryDir(), `${id}.png`), { force: true }).catch(() => undefined)
}

export async function applyLocalSkin(accountId: string, id: string): Promise<SkinData> {
  const entries = await readLibraryIndex()
  const entry = entries.find((item) => item.id === id)
  if (!entry) throw new Error('Esa skin ya no está en la biblioteca')
  const bytes = await fs.readFile(join(libraryDir(), `${entry.id}.png`))
  return uploadSkin(accountId, bytes, entry.slim ? 'slim' : 'classic')
}

export async function saveCurrentSkinToLibrary(
  accountId: string,
  name: string
): Promise<LocalSkin> {
  const current = await saveSkinData(accountId)
  if (!current) throw new Error('No se pudo leer la skin actual')
  const data = await loadSkin(accountId)
  return saveLocalSkin(name || data.name || 'Mi skin', current.buffer, data.slim)
}
