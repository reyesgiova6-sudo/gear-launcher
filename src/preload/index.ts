import { contextBridge, ipcRenderer } from 'electron'
import type { GearApi } from '../shared/api'
import type { GameStatus, LaunchLogLine, ProgressEvent, Settings } from '../shared/types'
import type { DeviceCodePayload } from '../shared/api'

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: GearApi = {
  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openPath: (path) => ipcRenderer.invoke('app:openPath', path),
    openData: () => ipcRenderer.invoke('app:openData'),
    openLogs: () => ipcRenderer.invoke('app:openLogs'),
    background: () => ipcRenderer.invoke('app:background'),
    pickBackground: () => ipcRenderer.invoke('app:pickBackground'),
    clearBackground: () => ipcRenderer.invoke('app:clearBackground'),
    pickJava: () => ipcRenderer.invoke('app:pickJava'),
    metrics: () => ipcRenderer.invoke('app:metrics'),
    diagnostics: () => ipcRenderer.invoke('app:diagnostics'),
    minimize: () => ipcRenderer.send('window:minimize'),
    maximize: () => ipcRenderer.send('window:maximize'),
    close: () => ipcRenderer.send('window:close'),
    openExternal: (url) => ipcRenderer.invoke('app:openExternal', url)
  },
  config: {
    get: () => ipcRenderer.invoke('config:get'),
    settings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:update', patch)
  },
  accounts: {
    offline: (name) => ipcRenderer.invoke('accounts:offline', name),
    microsoft: (clientId) => ipcRenderer.invoke('accounts:microsoft', clientId),
    cancel: () => ipcRenderer.invoke('accounts:cancel'),
    setActive: (id) => ipcRenderer.invoke('accounts:setActive', id),
    remove: (id) => ipcRenderer.invoke('accounts:remove', id)
  },
  versions: {
    list: (includeSnapshots) => ipcRenderer.invoke('versions:list', includeSnapshots),
    loaders: (type, mcVersion) => ipcRenderer.invoke('versions:loaders', type, mcVersion)
  },
  instances: {
    list: () => ipcRenderer.invoke('instances:list'),
    create: (input) => ipcRenderer.invoke('instances:create', input),
    update: (id, patch) => ipcRenderer.invoke('instances:update', id, patch),
    remove: (id) => ipcRenderer.invoke('instances:remove', id),
    duplicate: (id) => ipcRenderer.invoke('instances:duplicate', id),
    export: (id) => ipcRenderer.invoke('instances:export', id),
    import: () => ipcRenderer.invoke('instances:import'),
    files: (id, type) => ipcRenderer.invoke('instances:files', id, type),
    toggleFile: (id, type, fileName) =>
      ipcRenderer.invoke('instances:toggleFile', id, type, fileName),
    removeFile: (id, type, fileName) =>
      ipcRenderer.invoke('instances:removeFile', id, type, fileName),
    log: (id) => ipcRenderer.invoke('instances:log', id),
    screenshots: (id) => ipcRenderer.invoke('instances:screenshots', id),
    modIcons: (id) => ipcRenderer.invoke('instances:modIcons', id),
    analyzeCrash: (id) => ipcRenderer.invoke('instances:analyzeCrash', id),
    servers: (id) => ipcRenderer.invoke('instances:servers', id),
    checkModUpdates: (id) => ipcRenderer.invoke('mods:checkUpdates', id),
    applyModUpdate: (id, update) => ipcRenderer.invoke('mods:applyUpdate', id, update),
    checkUpdates: (id, type) => ipcRenderer.invoke('content:checkUpdates', id, type),
    applyUpdate: (id, type, update) =>
      ipcRenderer.invoke('content:applyUpdate', id, type, update),
    installed: (id, type) => ipcRenderer.invoke('content:installed', id, type),
    packState: (id) => ipcRenderer.invoke('packs:get', id),
    setPackOrder: (id, order) => ipcRenderer.invoke('packs:order', id, order),
    setShader: (id, name) => ipcRenderer.invoke('packs:shader', id, name),
    mods: (id) => ipcRenderer.invoke('instances:mods', id),
    toggleMod: (id, fileName) => ipcRenderer.invoke('instances:toggleMod', id, fileName),
    removeMod: (id, fileName) => ipcRenderer.invoke('instances:removeMod', id, fileName),
    worlds: (id) => ipcRenderer.invoke('instances:worlds', id),
    open: (id, sub) => ipcRenderer.invoke('instances:open', id, sub),
    size: (id) => ipcRenderer.invoke('instances:size', id)
  },
  backups: {
    list: (id) => ipcRenderer.invoke('backups:list', id),
    create: (id, label) => ipcRenderer.invoke('backups:create', id, label),
    restore: (id, name) => ipcRenderer.invoke('backups:restore', id, name),
    remove: (id, name) => ipcRenderer.invoke('backups:delete', id, name)
  },
  worlds: {
    rename: (id, oldName, newName) => ipcRenderer.invoke('worlds:rename', id, oldName, newName),
    duplicate: (id, name) => ipcRenderer.invoke('worlds:duplicate', id, name),
    remove: (id, name) => ipcRenderer.invoke('worlds:delete', id, name),
    export: (id, name) => ipcRenderer.invoke('worlds:export', id, name)
  },
  game: {
    launch: (id) => ipcRenderer.invoke('game:launch', id),
    quickJoin: (id, address) => ipcRenderer.invoke('game:quickJoin', id, address),
    stop: () => ipcRenderer.invoke('game:stop'),
    status: () => ipcRenderer.invoke('game:status')
  },
  java: {
    detect: () => ipcRenderer.invoke('java:detect'),
    download: (major) => ipcRenderer.invoke('java:download', major)
  },
  storage: {
    info: () => ipcRenderer.invoke('storage:info'),
    choose: () => ipcRenderer.invoke('storage:choose'),
    migrate: (path) => ipcRenderer.invoke('storage:migrate', path)
  },
  skin: {
    load: (accountId) => ipcRenderer.invoke('skin:load', accountId),
    upload: (accountId, bytes, variant) => ipcRenderer.invoke('skin:upload', accountId, bytes, variant),
    reset: (accountId) => ipcRenderer.invoke('skin:reset', accountId),
    save: (accountId) => ipcRenderer.invoke('skin:save', accountId),
    library: () => ipcRenderer.invoke('skin:library'),
    saveToLibrary: (name, bytes, slim) =>
      ipcRenderer.invoke('skin:librarySave', name, bytes, slim),
    deleteFromLibrary: (id) => ipcRenderer.invoke('skin:libraryDelete', id),
    applyFromLibrary: (accountId, id) => ipcRenderer.invoke('skin:libraryApply', accountId, id),
    saveCurrentToLibrary: (accountId, name) =>
      ipcRenderer.invoke('skin:libraryFromCurrent', accountId, name)
  },
  update: {
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    openRelease: (version) => ipcRenderer.invoke('update:openRelease', version)
  },
  store: {
    search: (options) => ipcRenderer.invoke('modrinth:search', options),
    project: (id) => ipcRenderer.invoke('modrinth:project', id),
    versions: (id, filters) => ipcRenderer.invoke('modrinth:versions', id, filters),
    install: (payload) => ipcRenderer.invoke('modrinth:install', payload),
    installPerformance: (instanceId) =>
      ipcRenderer.invoke('modrinth:installPerformance', instanceId),
    installModpack: (versionId, instanceName) =>
      ipcRenderer.invoke('modrinth:installModpack', versionId, instanceName)
  },
  logs: {
    get: () => ipcRenderer.invoke('logs:get'),
    clear: () => ipcRenderer.invoke('logs:clear')
  },
  progress: {
    cancel: (id) => ipcRenderer.send('progress:cancel', id)
  },
  window: {
    isMaximized: () => ipcRenderer.invoke('window:isMaximized')
  },
  on: {
    progress: (callback) => subscribe<ProgressEvent>('progress', callback),
    log: (callback) => subscribe<LaunchLogLine>('log', callback),
    gameStatus: (callback) => subscribe<GameStatus>('game:status', callback),
    authDevice: (callback) => subscribe<DeviceCodePayload>('auth:device', callback),
    authError: (callback) => subscribe<string>('auth:error', callback)
  }
}

contextBridge.exposeInMainWorld('gear', api)
