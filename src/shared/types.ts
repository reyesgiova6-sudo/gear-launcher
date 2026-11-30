export type LoaderType = 'vanilla' | 'fabric' | 'quilt' | 'forge' | 'neoforge'

export const LOADER_LABEL: Record<LoaderType, string> = {
  vanilla: 'Vanilla',
  fabric: 'Fabric',
  quilt: 'Quilt',
  forge: 'Forge',
  neoforge: 'NeoForge'
}

export const LOADER_COLOR: Record<LoaderType, string> = {
  vanilla: '#6ee7b7',
  fabric: '#e8c170',
  quilt: '#c084fc',
  forge: '#f97316',
  neoforge: '#fb7185'
}

export interface LoaderSpec {
  type: LoaderType
  version?: string
}

export interface CreateInstanceInput {
  name: string
  mcVersion: string
  loader: LoaderType
  loaderVersion?: string
  ramMb?: number
  emoji?: string
  color?: string
  jvmArgs?: string
  group?: string
  icon?: string
}

export interface Instance {
  id: string
  name: string
  mcVersion: string
  loader: LoaderSpec
  color: string
  emoji: string
  ramMb: number
  jvmArgs: string
  createdAt: number
  lastPlayedAt?: number
  playtimeMs: number
  javaPath?: string
  installedVersionId?: string
  notes?: string
  group?: string
  icon?: string
}

export type AccountType = 'offline' | 'microsoft'

export interface Account {
  id: string
  name: string
  uuid: string
  type: AccountType
  accessToken?: string
  refreshToken?: string
  expiresAt?: number
  addedAt: number
  xuid?: string
  msaClientId?: string
  msaFlow?: 'legacy' | 'v2'
}

export type PlayBehavior = 'tray' | 'minimize' | 'keep' | 'quit'

export interface Settings {
  accent: string
  background: string
  backgroundDim: number
  glass: boolean
  animations: boolean
  javaPath: string
  defaultRamMb: number
  jvmArgs: string
  aikarFlags: boolean
  showSnapshots: boolean
  closeOnPlay: boolean
  playBehavior: PlayBehavior
  microsoftClientId: string
  dataDir: string
  customCss: string
  discordRpc: boolean
  discordClientId: string
  autoUpdateMods: boolean
}

export interface StorageInfo {
  root: string
  defaultRoot: string
  freeBytes: number
  totalBytes: number
}

export interface StorageProbe {
  path: string
  freeBytes: number
  totalBytes: number
}

export interface SkinData {
  accountId?: string
  skin: string
  cape: string | null
  slim: boolean
  source: 'mojang' | 'default' | 'local'
  name?: string
}

export interface LocalSkin {
  id: string
  name: string
  slim: boolean
  createdAt: number
  dataUrl: string
}

export interface BackupInfo {
  name: string
  size: number
  createdAt: number
}

export type InstanceContentType = 'mods' | 'resourcepacks' | 'shaderpacks'

export interface InstanceFile {
  name: string
  size: number
  enabled: boolean
  modified: number
  icon?: string
}

export interface ScreenshotInfo {
  name: string
  dataUrl: string
  size: number
  modified: number
}

export interface InstanceLog {
  name: string
  content: string
  size: number
  modified: number
}

export interface ModIconInfo {
  title?: string
  iconUrl?: string
}

export interface CrashFinding {
  severity: 'error' | 'warning' | 'info'
  title: string
  detail: string
  action: string
}

export interface CrashAnalysis {
  file: string
  createdAt: number
  size: number
  findings: CrashFinding[]
  excerpt: string
}

export interface ModUpdate {
  fileName: string
  title: string
  iconUrl?: string
  currentVersion: string
  latestVersion: string
  projectId: string
  versionId: string
  downloadUrl: string
  downloadName: string
  sha1?: string
  size?: number
  dependencies: { projectId?: string; versionId?: string; name?: string }[]
}

export interface ServerInfo {
  name: string
  ip: string
  icon?: string
}

export interface ServerStatus extends ServerInfo {
  online?: boolean
  motd?: string
  players?: { online: number; max: number }
  version?: string
  ping?: number
  error?: string
}

export interface InstalledContent {
  fileName: string
  projectId: string
  versionId: string
  versionNumber: string
}

export interface PackState {
  order: string[]
  incompatible: string[]
  shader: string | null
}

export interface UpdateInfo {
  version: string
  notes: string
  size: number
  sha256: string
  url: string
  publishedAt?: string
}

export interface AppConfig {
  configVersion: number
  accounts: Account[]
  activeAccountId?: string
  instances: Instance[]
  settings: Settings
}

export interface VersionSummary {
  id: string
  type: 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
  releaseTime: string
}

export interface LoaderVersion {
  version: string
  stable: boolean
}

export interface ProgressEvent {
  id: string
  label: string
  detail?: string
  current: number
  total: number
  unit?: 'bytes'
  done?: boolean
  error?: string
}

export type GameState = 'idle' | 'preparing' | 'launching' | 'running' | 'exited'

export interface GameStatus {
  state: GameState
  instanceId?: string
  pid?: number
  exitCode?: number | null
}

export interface JavaInfo {
  path: string
  major: number
  vendor: string
  version: string
}

export interface ModFile {
  name: string
  path: string
  size: number
  enabled: boolean
  modified: number
}

export interface WorldInfo {
  name: string
  path: string
  icon?: string
}

export type ContentType = 'mod' | 'resourcepack' | 'shader' | 'datapack' | 'modpack'

export const CONTENT_LABEL: Record<ContentType, string> = {
  mod: 'Mods',
  resourcepack: 'Texturas',
  shader: 'Shaders',
  datapack: 'Datapacks',
  modpack: 'Modpacks'
}

/** Modrinth project_type values used by the API */
export const CONTENT_PROJECT_TYPE: Record<Exclude<ContentType, 'modpack'>, string> = {
  mod: 'mod',
  resourcepack: 'resourcepack',
  shader: 'shader',
  datapack: 'datapack'
}

export interface MrProject {
  project_id: string
  slug: string
  title: string
  description: string
  categories: string[]
  client_side: string
  server_side: string
  project_type: string
  downloads: number
  follows: number
  icon_url: string | null
  author: string
  versions: string[]
  date_modified: string
  gallery?: { url: string; title?: string; featured?: boolean }[]
  color?: number | null
}

export interface MrFile {
  url: string
  filename: string
  primary: boolean
  size: number
  hashes: { sha1?: string; sha512?: string }
}

export interface MrVersion {
  id: string
  project_id: string
  name: string
  version_number: string
  version_type: 'release' | 'beta' | 'alpha'
  game_versions: string[]
  loaders: string[]
  date_published: string
  downloads: number
  files: MrFile[]
  dependencies: { project_id?: string; version_id?: string; dependency_type: string; file_name?: string }[]
}

export interface MrProjectDetail extends MrProject {
  body: string
  issues_url: string | null
  source_url: string | null
  wiki_url: string | null
  discord_url: string | null
  donation_urls: { id: string; platform: string; url: string }[] | null
}

export interface MrSearchResponse {
  hits: MrProject[]
  offset: number
  limit: number
  total_hits: number
}

export interface InstallResult {
  installed: number
  skipped: number
  instanceId?: string
}
export interface LaunchLogLine {
  time: number
  source: 'launcher' | 'game'
  text: string
}
