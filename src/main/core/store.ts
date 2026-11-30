import { app, safeStorage } from 'electron'
import { promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import { CONFIG_FILE } from './paths'
import type { Account, AppConfig, Settings } from '../../shared/types'
const DEFAULT_SETTINGS: Settings = {
  accent: '#8b5cf6',
  background: '',
  backgroundDim: 0.55,
  glass: true,
  animations: true,
  javaPath: '',
  defaultRamMb: 4096,
  jvmArgs: '',
  aikarFlags: true,
  showSnapshots: false,
  closeOnPlay: false,
  playBehavior: 'tray',
  microsoftClientId: '',
  dataDir: '',
  customCss: '',
  discordRpc: false,
  discordClientId: '',
  autoUpdateMods: false
}

const DEFAULT_CONFIG: AppConfig = {
  configVersion: 1,
  accounts: [],
  instances: [],
  settings: DEFAULT_SETTINGS
}

let cached: AppConfig | null = null

function encodeSecret(value?: string): string | undefined {
  if (!value) return undefined
  try {
    if (safeStorage.isEncryptionAvailable()) {
      return `enc:${safeStorage.encryptString(value).toString('base64')}`
    }
  } catch {
    /* fall through */
  }
  return `plain:${value}`
}

function decodeSecret(value?: string): string | undefined {
  if (!value) return undefined
  if (value.startsWith('enc:')) {
    try {
      return safeStorage.decryptString(Buffer.from(value.slice(4), 'base64'))
    } catch {
      return undefined
    }
  }
  if (value.startsWith('plain:')) return value.slice(6)
  return value
}

export function sanitizeAccountForDisk(account: Account): Account {
  return {
    ...account,
    accessToken: encodeSecret(account.accessToken),
    refreshToken: encodeSecret(account.refreshToken)
  }
}

export function hydrateAccount(account: Account): Account {
  return {
    ...account,
    accessToken: decodeSecret(account.accessToken),
    refreshToken: decodeSecret(account.refreshToken)
  }
}

export async function getConfig(): Promise<AppConfig> {
  if (cached) return cached
  let raw: Partial<AppConfig> = {}
  try {
    raw = JSON.parse(await fs.readFile(CONFIG_FILE, 'utf8')) as Partial<AppConfig>
  } catch {
    raw = {}
  }
  cached = {
    configVersion: 1,
    accounts: (raw.accounts || []).map(hydrateAccount),
    activeAccountId: raw.activeAccountId,
    instances: raw.instances || [],
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings || {}) }
  }
  if (raw.settings && (raw.settings as Partial<Settings>).playBehavior === undefined) {
    cached.settings.playBehavior = raw.settings.closeOnPlay ? 'minimize' : 'tray'
  }
  return cached
}

export async function saveConfig(config: AppConfig): Promise<AppConfig> {
  cached = config
  const disk: AppConfig = {
    ...config,
    accounts: config.accounts.map(sanitizeAccountForDisk)
  }
  await fs.mkdir(dirname(CONFIG_FILE), { recursive: true })
  const tmp = `${CONFIG_FILE}.tmp`
  await fs.writeFile(tmp, JSON.stringify(disk, null, 2), 'utf8')
  await fs.rename(tmp, CONFIG_FILE)
  return config
}

export async function mutateConfig<T>(mutator: (config: AppConfig) => T | Promise<T>): Promise<T> {
  const config = await getConfig()
  const result = await mutator(config)
  await saveConfig(config)
  return result
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  return mutateConfig((config) => {
    config.settings = { ...config.settings, ...patch }
    return config.settings
  })
}

export function getAppVersion(): string {
  return app.getVersion()
}
