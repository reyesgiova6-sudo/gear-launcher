import type {
  Account,
  AppConfig,
  BackupInfo,
  ContentType,
  CrashAnalysis,
  CreateInstanceInput,
  GameStatus,
  InstallResult,
  Instance,
  InstanceContentType,
  InstanceFile,
  InstanceLog,
  InstalledContent,
  ModIconInfo,
  ModUpdate,
  JavaInfo,
  LaunchLogLine,
  LoaderType,
  LoaderVersion,
  LocalSkin,
  ModFile,
  MrProjectDetail,
  MrSearchResponse,
  MrVersion,
  PackState,
  ProgressEvent,
  ScreenshotInfo,
  ServerStatus,
  Settings,
  SkinData,
  StorageInfo,
  StorageProbe,
  UpdateInfo,
  VersionSummary,
  WorldInfo
} from './types'

export interface AppInfo {
  version: string
  platform: string
  arch: string
  dataRoot: string
  contentRoot: string
  electron: string
  userData: string
}

export interface AppMetrics {
  workingSetMb: number
  privateMb: number
  processes: number
  uptimeSec: number
}

export interface SearchOptions {
  query: string
  type: ContentType
  mcVersion?: string
  loader?: string
  offset?: number
  limit?: number
  sort?: 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'
}

export interface DeviceCodePayload {
  user_code: string
  verification_uri: string
  expires_in: number
  message: string
}

export interface InstallPayload {
  instanceId: string
  versionId: string
  type: ContentType
  worldName?: string
}

export interface GearApi {
  app: {
    info(): Promise<AppInfo>
    openPath(path: string): Promise<void>
    openData(): Promise<void>
    openLogs(): Promise<void>
    background(): Promise<string>
    pickBackground(): Promise<Settings>
    clearBackground(): Promise<Settings>
    pickJava(): Promise<JavaInfo | null>
    metrics(): Promise<AppMetrics>
    diagnostics(): Promise<string | null>
    minimize(): void
    maximize(): void
    close(): void
    openExternal(url: string): Promise<void>
  }
  config: {
    get(): Promise<AppConfig>
    settings(patch: Partial<Settings>): Promise<Settings>
  }
  accounts: {
    offline(name: string): Promise<Account>
    microsoft(clientId?: string): Promise<Account>
    cancel(): Promise<void>
    setActive(id: string): Promise<Account[]>
    remove(id: string): Promise<Account[]>
  }
  versions: {
    list(includeSnapshots: boolean): Promise<VersionSummary[]>
    loaders(type: LoaderType, mcVersion: string): Promise<LoaderVersion[]>
  }
  instances: {
    list(): Promise<Instance[]>
    create(input: CreateInstanceInput): Promise<Instance>
    update(id: string, patch: Partial<Instance>): Promise<Instance>
    remove(id: string): Promise<void>
    duplicate(id: string): Promise<Instance>
    export(id: string): Promise<string | null>
    import(): Promise<Instance | null>
    files(id: string, type: InstanceContentType): Promise<InstanceFile[]>
    toggleFile(id: string, type: InstanceContentType, fileName: string): Promise<void>
    removeFile(id: string, type: InstanceContentType, fileName: string): Promise<void>
    log(id: string): Promise<InstanceLog | null>
    screenshots(id: string): Promise<ScreenshotInfo[]>
    modIcons(id: string): Promise<Record<string, ModIconInfo>>
    analyzeCrash(id: string): Promise<CrashAnalysis | null>
    servers(id: string): Promise<ServerStatus[]>
    checkModUpdates(id: string): Promise<ModUpdate[]>
    applyModUpdate(id: string, update: ModUpdate): Promise<void>
    checkUpdates(id: string, type: InstanceContentType): Promise<ModUpdate[]>
    applyUpdate(id: string, type: InstanceContentType, update: ModUpdate): Promise<void>
    installed(id: string, type: InstanceContentType): Promise<InstalledContent[]>
    packState(id: string): Promise<PackState>
    setPackOrder(id: string, order: string[]): Promise<void>
    setShader(id: string, name: string | null): Promise<void>
    mods(id: string): Promise<ModFile[]>
    toggleMod(id: string, fileName: string): Promise<void>
    removeMod(id: string, fileName: string): Promise<void>
    worlds(id: string): Promise<WorldInfo[]>
    open(id: string, sub?: string): Promise<void>
    size(id: string): Promise<number>
  }
  backups: {
    list(id: string): Promise<BackupInfo[]>
    create(id: string, label?: string): Promise<BackupInfo>
    restore(id: string, name: string): Promise<void>
    remove(id: string, name: string): Promise<void>
  }
  worlds: {
    rename(id: string, oldName: string, newName: string): Promise<string>
    duplicate(id: string, name: string): Promise<string>
    remove(id: string, name: string): Promise<void>
    export(id: string, name: string): Promise<string | null>
  }
  game: {
    launch(id: string): Promise<void>
    quickJoin(id: string, address: string): Promise<void>
    stop(): Promise<void>
    status(): Promise<GameStatus>
  }
  java: {
    detect(): Promise<JavaInfo[]>
    download(major: number): Promise<JavaInfo | null>
  }
  storage: {
    info(): Promise<StorageInfo>
    choose(): Promise<StorageProbe | null>
    migrate(path: string): Promise<StorageInfo>
  }
  skin: {
    load(accountId?: string): Promise<SkinData>
    upload(accountId: string, bytes: Uint8Array, variant: 'classic' | 'slim'): Promise<SkinData>
    reset(accountId: string): Promise<SkinData>
    save(accountId: string): Promise<string | null>
    library(): Promise<LocalSkin[]>
    saveToLibrary(name: string, bytes: Uint8Array, slim: boolean): Promise<LocalSkin>
    deleteFromLibrary(id: string): Promise<void>
    applyFromLibrary(accountId: string, id: string): Promise<SkinData>
    saveCurrentToLibrary(accountId: string, name: string): Promise<LocalSkin>
  }
  update: {
    check(): Promise<UpdateInfo | null>
    install(): Promise<void>
    openRelease(version?: string): Promise<void>
  }
  store: {
    search(options: SearchOptions): Promise<MrSearchResponse>
    project(id: string): Promise<MrProjectDetail>
    versions(id: string, filters: { mcVersion?: string; loader?: string }): Promise<MrVersion[]>
    install(payload: InstallPayload): Promise<string[]>
    installPerformance(instanceId: string): Promise<{ installed: string[]; skipped: string[] }>
    installModpack(versionId: string, instanceName?: string): Promise<InstallResult>
  }
  logs: {
    get(): Promise<LaunchLogLine[]>
    clear(): Promise<void>
  }
  progress: {
    cancel(id: string): void
  }
  window: {
    isMaximized(): Promise<boolean>
  }
  on: {
    progress(callback: (event: ProgressEvent) => void): () => void
    log(callback: (line: LaunchLogLine) => void): () => void
    gameStatus(callback: (status: GameStatus) => void): () => void
    authDevice(callback: (payload: DeviceCodePayload) => void): () => void
    authError(callback: (message: string) => void): () => void
  }
}
