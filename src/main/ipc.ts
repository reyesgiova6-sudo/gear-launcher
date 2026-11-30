import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import { LOGS, getContentRoot, instanceDir } from './core/paths'
import { getConfig, saveConfig, updateSettings, getAppVersion } from './core/store'
import { getVersionManifest, getLoaderVersions } from './core/meta'
import {
  createInstance,
  createWorldBackup,
  deleteInstance,
  deleteWorld,
  deleteWorldBackup,
  directorySize,
  duplicateInstance,
  duplicateWorld,
  exportInstance,
  exportWorld,
  getModIcons,
  importInstance,
  listBackups,
  listInstanceFiles,
  listInstances,
  listMods,
  listScreenshots,
  listWorlds,
  readInstanceLog,
  removeInstanceFile,
  renameWorld,
  restoreWorldBackup,
  toggleInstanceFile,
  toggleMod,
  updateInstance
} from './core/instances'
import {
  getGameStatus,
  isGameRunning,
  launchInstance,
  prepareInstance,
  stopGame
} from './core/launch'
import { detectJavas, downloadJava, inspectJava } from './core/java'
import { storageInfo, probeStorage, migrateContent } from './core/storage'
import { loadSkin, resetSkin, saveSkinData, uploadSkin } from './core/skins'
import {
  applyLocalSkin,
  deleteLocalSkin,
  listLocalSkins,
  saveCurrentSkinToLibrary,
  saveLocalSkin
} from './core/skins'
import { checkForUpdates, installUpdate, releaseUrl } from './core/updater'
import {
  createOfflineAccount,
  DEFAULT_MSA_CLIENT_ID,
  exchangeMsaCode,
  loginWithMicrosoft
} from './core/auth'
import { cancelMicrosoftLogin, openMicrosoftLogin } from './core/microsoft-window'
import { installContent, installModpack, installPerformance, searchProjects, getProject, getProjectVersions } from './core/modrinth'
import { logBus } from './core/logbus'
import { createDiagnosticZip } from './core/diagnostics'
import { isAllowedExternalUrl } from './core/links'
import { analyzeCrash } from './core/crash'
import { applyContentUpdate, checkContentUpdates, identifyInstalled } from './core/modupdates'
import { getPackState, setPackOrder, setShaderPack } from './core/packs'
import { syncDiscord } from './core/discord'
import { listServers, pingServers } from './core/servers'
import {
  createInstanceSchema,
  folderSchema,
  idSchema,
  installPayloadSchema,
  instancePatchSchema,
  instanceContentSchema,
  localSkinSchema,
  modUpdateSchema,
  offlineNameSchema,
  optionalNameSchema,
  packOrderSchema,
  parseInput,
  safeFileNameSchema,
  searchSchema,
  serverAddressSchema,
  settingsPatchSchema,
  shaderNameSchema,
  skinUploadSchema,
  storagePathSchema,
  versionFiltersSchema,
  versionTagSchema,
  worldNameSchema
} from './core/validate'
import type { Account, AppConfig } from '../shared/types'

const PHASE_LABEL: Record<string, string> = {
  resolve: 'Resolviendo versión',
  loader: 'Preparando loader',
  client: 'Descargando cliente',
  libraries: 'Descargando librerías',
  natives: 'Extrayendo nativos',
  assets: 'Descargando recursos',
  auth: 'Renovando sesión'
}

let mainWindow: BrowserWindow | null = null

export function setMainWindow(win: BrowserWindow): void {
  mainWindow = win
}

export function clearMainWindow(): void {
  mainWindow = null
}

function windowRef(): BrowserWindow | null {
  return mainWindow && !mainWindow.isDestroyed() ? mainWindow : null
}

function send(channel: string, payload: unknown): void {
  windowRef()?.webContents.send(channel, payload)
}

function sanitize(config: AppConfig): AppConfig {
  return {
    ...config,
    accounts: config.accounts.map((account) => ({
      ...account,
      accessToken: undefined,
      refreshToken: undefined
    }))
  }
}

function reporter(id: string) {
  return (report: {
    phase: string
    current: number
    total: number
    detail?: string
  }): void => {
    send('progress', {
      id,
      label: PHASE_LABEL[report.phase] || report.phase,
      detail: report.detail,
      current: report.current,
      total: report.total
    })
  }
}

function done(id: string, error?: string): void {
  send('progress', { id, label: error ? 'Error' : 'Listo', current: 1, total: 1, done: true, error })
}

async function addAccount(account: Account): Promise<Account[]> {
  const config = await getConfig()
  const index = config.accounts.findIndex((a) => a.id === account.id)
  if (index >= 0) config.accounts[index] = account
  else config.accounts.push(account)
  config.activeAccountId = account.id
  await saveConfig(config)
  return config.accounts
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

export function registerIpc(): void {
  const taskControllers = new Map<string, AbortController>()
  ipcMain.on('progress:cancel', (_event, id: string) => {
    taskControllers.get(String(id))?.abort()
  })
  ipcMain.handle('app:info', () => ({
    version: getAppVersion(),
    platform: process.platform,
    arch: process.arch,
    dataRoot: getContentRoot(),
    contentRoot: getContentRoot(),
    userData: app.getPath('userData'),
    electron: process.versions.electron
  }))

  ipcMain.handle('app:metrics', () => {
    const metrics = app.getAppMetrics()
    const workingSetKb = metrics.reduce((sum, metric) => sum + (metric.memory?.workingSetSize || 0), 0)
    const privateKb = metrics.reduce((sum, metric) => sum + (metric.memory?.privateBytes || 0), 0)
    return {
      workingSetMb: Math.round(workingSetKb / 1024),
      privateMb: Math.round(privateKb / 1024),
      processes: metrics.length,
      uptimeSec: Math.round(process.uptime())
    }
  })

  ipcMain.handle('app:diagnostics', async () => {
    const win = windowRef()
    const options: Electron.SaveDialogOptions = {
      title: 'Guardar diagnóstico de GEAR',
      defaultPath: join(app.getPath('desktop'), `gear-diagnostics-${Date.now()}.zip`),
      filters: [{ name: 'ZIP', extensions: ['zip'] }]
    }
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    return createDiagnosticZip(result.filePath)
  })

  ipcMain.handle('app:openPath', async (_event, path: string) => {
    await shell.openPath(path)
  })

  ipcMain.handle('app:openData', async () => {
    const root = getContentRoot()
    await fs.mkdir(root, { recursive: true })
    await shell.openPath(root)
  })

  ipcMain.handle('app:openLogs', async () => {
    await fs.mkdir(LOGS, { recursive: true })
    await shell.openPath(LOGS)
  })

  ipcMain.handle('app:openExternal', async (_event, url: string) => {
    if (!isAllowedExternalUrl(url)) throw new Error('Ese enlace no está permitido por seguridad')
    await shell.openExternal(url)
  })

  ipcMain.handle('app:background', async () => {
    const config = await getConfig()
    const path = config.settings.background
    if (!path) return ''
    if (/^https?:\/\//i.test(path)) return path
    try {
      const buffer = await fs.readFile(path)
      const ext = extname(path).toLowerCase().replace('.', '') || 'png'
      const mime = ext === 'jpg' ? 'jpeg' : ext
      return `data:image/${mime};base64,${buffer.toString('base64')}`
    } catch {
      return ''
    }
  })

  ipcMain.handle('app:pickBackground', async () => {
    const win = windowRef()
    const result = win
      ? await dialog.showOpenDialog(win, {
          title: 'Elige una imagen de fondo',
          properties: ['openFile'],
          filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]
        })
      : await dialog.showOpenDialog({
          title: 'Elige una imagen de fondo',
          properties: ['openFile'],
          filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]
        })
    if (result.canceled || !result.filePaths[0]) return (await getConfig()).settings
    const source = result.filePaths[0]
    const ext = extname(source) || '.png'
    await fs.mkdir(join(app.getPath('userData')), { recursive: true })
    // Remove previous local backgrounds
    try {
      const entries = await fs.readdir(app.getPath('userData'))
      for (const entry of entries) {
        if (entry.startsWith('background-') && entry !== `background-${BACKGROUND_ID}${ext}`) {
          await fs.rm(join(app.getPath('userData'), entry), { force: true })
        }
      }
    } catch {
      /* ignore */
    }
    const dest = join(app.getPath('userData'), `background-${BACKGROUND_ID}${ext}`)
    await fs.copyFile(source, dest)
    return updateSettings({ background: dest })
  })

  ipcMain.handle('app:clearBackground', async () => updateSettings({ background: '' }))

  ipcMain.handle('app:pickJava', async () => {
    const win = windowRef()
    const options: Electron.OpenDialogOptions = {
      title: 'Selecciona java.exe',
      properties: ['openFile'],
      filters:
        process.platform === 'win32'
          ? [{ name: 'Java', extensions: ['exe'] }]
          : [{ name: 'Todos', extensions: ['*'] }]
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return null
    const info = await inspectJava(result.filePaths[0])
    if (!info) throw new Error('Ese archivo no parece ser un Java válido')
    await updateSettings({ javaPath: info.path })
    return info
  })

  ipcMain.on('window:minimize', () => windowRef()?.minimize())
  ipcMain.on('window:maximize', () => {
    const win = windowRef()
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.on('window:close', () => windowRef()?.close())
  ipcMain.handle('window:isMaximized', () => windowRef()?.isMaximized() ?? false)

  ipcMain.handle('config:get', async () => sanitize(await getConfig()))

  ipcMain.handle('settings:update', async (_event, patch) => {
    const parsed = parseInput(settingsPatchSchema, patch)
    const { dataDir: _ignoredDataDir, ...safePatch } = parsed
    const settings = await updateSettings(safePatch)
    void syncDiscord(settings)
    send('settings:changed', settings)
    return settings
  })

  ipcMain.handle('accounts:offline', async (_event, rawName) => {
    const name = parseInput(offlineNameSchema, rawName)
    const account = createOfflineAccount(name)
    await addAccount(account)
    return { ...account, accessToken: undefined, refreshToken: undefined }
  })

  ipcMain.handle('accounts:microsoft', async (_event, clientIdArg?: string) => {
    const config = await getConfig()
    const clientId = (clientIdArg || config.settings.microsoftClientId || DEFAULT_MSA_CLIENT_ID).trim()
    try {
      const code = await openMicrosoftLogin(windowRef(), clientId)
      const token = await exchangeMsaCode(code, clientId)
      const account = await loginWithMicrosoft(
        token.access_token,
        token.refresh_token || '',
        token.expires_in,
        { clientId, flow: 'legacy' }
      )
      await addAccount(account)
      return { ...account, accessToken: undefined, refreshToken: undefined }
    } catch (error) {
      send('auth:error', errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('accounts:cancel', () => {
    cancelMicrosoftLogin()
  })

  ipcMain.handle('accounts:setActive', async (_event, id: string) => {
    const config = await getConfig()
    if (!config.accounts.some((a) => a.id === id)) throw new Error('Cuenta no encontrada')
    config.activeAccountId = id
    await saveConfig(config)
    return sanitize(config).accounts
  })

  ipcMain.handle('accounts:remove', async (_event, id: string) => {
    const config = await getConfig()
    config.accounts = config.accounts.filter((a) => a.id !== id)
    if (config.activeAccountId === id) config.activeAccountId = config.accounts[0]?.id
    await saveConfig(config)
    return sanitize(config).accounts
  })

  ipcMain.handle('versions:list', async (_event, includeSnapshots: boolean) => {
    const manifest = await getVersionManifest()
    return manifest.versions.filter((v) =>
      includeSnapshots ? true : v.type === 'release'
    )
  })

  ipcMain.handle('versions:loaders', async (_event, type, mcVersion: string) => {
    try {
      return await getLoaderVersions(type, mcVersion)
    } catch (error) {
      throw new Error(`No se pudieron obtener los loaders: ${errorMessage(error)}`)
    }
  })

  ipcMain.handle('instances:list', () => listInstances())
  ipcMain.handle('instances:create', async (_event, input) =>
    createInstance(parseInput(createInstanceSchema, input))
  )
  ipcMain.handle('instances:update', async (_event, rawId, patch) =>
    updateInstance(parseInput(idSchema, rawId), parseInput(instancePatchSchema, patch))
  )
  ipcMain.handle('instances:remove', async (_event, rawId) =>
    deleteInstance(parseInput(idSchema, rawId))
  )
  ipcMain.handle('instances:mods', async (_event, rawId) => listMods(parseInput(idSchema, rawId)))
  ipcMain.handle('instances:toggleMod', async (_event, rawId, rawFile) => {
    await toggleMod(parseInput(idSchema, rawId), parseInput(safeFileNameSchema, rawFile))
  })
  ipcMain.handle('instances:removeMod', async (_event, rawId, rawFile) => {
    const id = parseInput(idSchema, rawId)
    const fileName = parseInput(safeFileNameSchema, rawFile)
    await fs.rm(join(instanceDir(id), 'mods', fileName), { force: true })
  })
  ipcMain.handle('instances:worlds', async (_event, rawId) =>
    listWorlds(parseInput(idSchema, rawId))
  )
  ipcMain.handle('instances:open', async (_event, rawId, rawSub) => {
    const id = parseInput(idSchema, rawId)
    const sub = rawSub === undefined ? undefined : parseInput(folderSchema, rawSub)
    const target = sub ? join(instanceDir(id), sub) : instanceDir(id)
    await fs.mkdir(target, { recursive: true })
    await shell.openPath(target)
  })
  ipcMain.handle('instances:size', async (_event, rawId) =>
    directorySize(instanceDir(parseInput(idSchema, rawId)))
  )

  ipcMain.handle('instances:duplicate', async (_event, rawId) =>
    duplicateInstance(parseInput(idSchema, rawId))
  )

  ipcMain.handle('instances:files', async (_event, rawId, rawType) =>
    listInstanceFiles(parseInput(idSchema, rawId), parseInput(instanceContentSchema, rawType))
  )

  ipcMain.handle('instances:toggleFile', async (_event, rawId, rawType, rawName) => {
    await toggleInstanceFile(
      parseInput(idSchema, rawId),
      parseInput(instanceContentSchema, rawType),
      parseInput(safeFileNameSchema, rawName)
    )
  })

  ipcMain.handle('instances:removeFile', async (_event, rawId, rawType, rawName) => {
    await removeInstanceFile(
      parseInput(idSchema, rawId),
      parseInput(instanceContentSchema, rawType),
      parseInput(safeFileNameSchema, rawName)
    )
  })

  ipcMain.handle('instances:log', async (_event, rawId) =>
    readInstanceLog(parseInput(idSchema, rawId))
  )

  ipcMain.handle('instances:screenshots', async (_event, rawId) =>
    listScreenshots(parseInput(idSchema, rawId))
  )

  ipcMain.handle('instances:modIcons', async (_event, rawId) =>
    getModIcons(parseInput(idSchema, rawId))
  )

  ipcMain.handle('instances:analyzeCrash', async (_event, rawId) =>
    analyzeCrash(parseInput(idSchema, rawId))
  )

  ipcMain.handle('instances:servers', async (_event, rawId) =>
    pingServers(await listServers(parseInput(idSchema, rawId)))
  )

  ipcMain.handle('mods:checkUpdates', async (_event, rawId) =>
    checkContentUpdates(parseInput(idSchema, rawId), 'mods')
  )

  ipcMain.handle('mods:applyUpdate', async (_event, rawId, rawUpdate) =>
    applyContentUpdate(
      parseInput(idSchema, rawId),
      'mods',
      parseInput(modUpdateSchema, rawUpdate)
    )
  )

  ipcMain.handle('content:checkUpdates', async (_event, rawId, rawType) =>
    checkContentUpdates(
      parseInput(idSchema, rawId),
      parseInput(instanceContentSchema, rawType)
    )
  )

  ipcMain.handle('content:applyUpdate', async (_event, rawId, rawType, rawUpdate) =>
    applyContentUpdate(
      parseInput(idSchema, rawId),
      parseInput(instanceContentSchema, rawType),
      parseInput(modUpdateSchema, rawUpdate)
    )
  )

  ipcMain.handle('content:installed', async (_event, rawId, rawType) =>
    identifyInstalled(parseInput(idSchema, rawId), parseInput(instanceContentSchema, rawType))
  )

  ipcMain.handle('packs:get', async (_event, rawId) =>
    getPackState(parseInput(idSchema, rawId))
  )

  ipcMain.handle('packs:order', async (_event, rawId, rawOrder) =>
    setPackOrder(parseInput(idSchema, rawId), parseInput(packOrderSchema, rawOrder))
  )

  ipcMain.handle('packs:shader', async (_event, rawId, rawName) =>
    setShaderPack(
      parseInput(idSchema, rawId),
      rawName === null ? null : parseInput(shaderNameSchema, rawName)
    )
  )

  ipcMain.handle('instances:export', async (_event, rawId) => {
    const id = parseInput(idSchema, rawId)
    const config = await getConfig()
    const instance = config.instances.find((item) => item.id === id)
    if (!instance) throw new Error('La instancia no existe')
    const options: Electron.SaveDialogOptions = {
      title: 'Exportar instancia',
      defaultPath: `${instance.name}.gear.zip`,
      filters: [{ name: 'Instancia GEAR', extensions: ['zip'] }]
    }
    const win = windowRef()
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    return exportInstance(id, result.filePath)
  })

  ipcMain.handle('instances:import', async () => {
    const options: Electron.OpenDialogOptions = {
      title: 'Importar instancia de GEAR',
      properties: ['openFile'],
      filters: [{ name: 'Instancia GEAR', extensions: ['zip'] }]
    }
    const win = windowRef()
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return null
    return importInstance(result.filePaths[0])
  })

  ipcMain.handle('backups:list', async (_event, rawId) => listBackups(parseInput(idSchema, rawId)))

  ipcMain.handle('backups:create', async (_event, rawId, rawLabel) =>
    createWorldBackup(
      parseInput(idSchema, rawId),
      parseInput(optionalNameSchema, rawLabel || 'manual')
    )
  )

  ipcMain.handle('backups:restore', async (_event, rawId, rawName) =>
    restoreWorldBackup(parseInput(idSchema, rawId), parseInput(safeFileNameSchema, rawName))
  )

  ipcMain.handle('backups:delete', async (_event, rawId, rawName) =>
    deleteWorldBackup(parseInput(idSchema, rawId), parseInput(safeFileNameSchema, rawName))
  )

  ipcMain.handle('worlds:rename', async (_event, rawId, rawOld, rawNew) =>
    renameWorld(
      parseInput(idSchema, rawId),
      parseInput(worldNameSchema, rawOld),
      parseInput(worldNameSchema, rawNew)
    )
  )

  ipcMain.handle('worlds:duplicate', async (_event, rawId, rawName) =>
    duplicateWorld(parseInput(idSchema, rawId), parseInput(worldNameSchema, rawName))
  )

  ipcMain.handle('worlds:delete', async (_event, rawId, rawName) =>
    deleteWorld(parseInput(idSchema, rawId), parseInput(worldNameSchema, rawName))
  )

  ipcMain.handle('worlds:export', async (_event, rawId, rawName) => {
    const id = parseInput(idSchema, rawId)
    const name = parseInput(worldNameSchema, rawName)
    const options: Electron.SaveDialogOptions = {
      title: 'Exportar mundo',
      defaultPath: `${name}.zip`,
      filters: [{ name: 'Mundo de Minecraft', extensions: ['zip'] }]
    }
    const win = windowRef()
    const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    return exportWorld(id, name, result.filePath)
  })

  ipcMain.handle('game:status', () => getGameStatus())
  ipcMain.handle('game:launch', async (_event, rawId) => {
    const id = parseInput(idSchema, rawId)
    const taskId = `launch-${Date.now()}`
    const report = reporter(taskId)
    try {
      await launchInstance(id, report)
      done(taskId)
      const settings = (await getConfig()).settings
      if (settings.playBehavior === 'minimize') setTimeout(() => windowRef()?.minimize(), 3500)
      if (settings.playBehavior === 'quit') setTimeout(() => app.quit(), 2000)
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })
  ipcMain.handle('game:stop', () => stopGame())

  ipcMain.handle('game:quickJoin', async (_event, rawId, rawAddress) => {
    const id = parseInput(idSchema, rawId)
    const address = parseInput(serverAddressSchema, rawAddress)
    const taskId = `quick-${Date.now()}`
    const report = reporter(taskId)
    try {
      await launchInstance(id, report, address)
      done(taskId)
      const settings = (await getConfig()).settings
      if (settings.playBehavior === 'minimize') setTimeout(() => windowRef()?.minimize(), 3500)
      if (settings.playBehavior === 'quit') setTimeout(() => app.quit(), 2000)
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('java:detect', async () => {
    const config = await getConfig()
    return detectJavas(config.settings.javaPath || undefined)
  })

  ipcMain.handle('java:download', async (_event, major: number) => {
    const path = await downloadJava(major)
    return inspectJava(path)
  })

  ipcMain.handle('storage:info', async () => storageInfo())

  ipcMain.handle('storage:choose', async () => {
    const win = windowRef()
    const options: Electron.OpenDialogOptions = {
      title: 'Elige la carpeta para instancias y datos de GEAR',
      buttonLabel: 'Usar esta carpeta',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getContentRoot()
    }
    const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (result.canceled || !result.filePaths[0]) return null
    return probeStorage(result.filePaths[0])
  })

  ipcMain.handle('storage:migrate', async (_event, rawPath) => {
    const newPath = parseInput(storagePathSchema, rawPath)
    if (isGameRunning()) throw new Error('Cierra Minecraft antes de mover los datos')
    const taskId = `storage-${Date.now()}`
    try {
      const info = await migrateContent(newPath, (progress) => {
        send('progress', {
          id: taskId,
          label:
            progress.phase === 'cleanup'
              ? 'Limpiando carpeta anterior'
              : progress.phase === 'done'
                ? 'Datos movidos'
                : 'Moviendo datos',
          detail: progress.detail,
          current: progress.current,
          total: progress.total,
          unit: 'bytes'
        })
      })
      done(taskId)
      return info
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('skin:load', async (_event, accountId?: string) =>
    loadSkin(accountId === undefined ? undefined : parseInput(idSchema, accountId))
  )

  ipcMain.handle('skin:upload', async (_event, accountId, bytes, variant) => {
    const input = parseInput(skinUploadSchema, { accountId, bytes, variant })
    return uploadSkin(input.accountId, input.bytes, input.variant)
  })

  ipcMain.handle('skin:reset', async (_event, rawId) => resetSkin(parseInput(idSchema, rawId)))

  ipcMain.handle('skin:save', async (_event, rawId) => {
    const data = await saveSkinData(parseInput(idSchema, rawId))
    if (!data) return null
    const win = windowRef()
    const options: Electron.SaveDialogOptions = {
      title: 'Guardar skin',
      defaultPath: data.name,
      filters: [{ name: 'Imagen PNG', extensions: ['png'] }]
    }
    const result = win
      ? await dialog.showSaveDialog(win, options)
      : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) return null
    await fs.writeFile(result.filePath, data.buffer)
    return result.filePath
  })

  ipcMain.handle('skin:library', () => listLocalSkins())

  ipcMain.handle('skin:librarySave', async (_event, name, bytes, slim) => {
    const input = parseInput(localSkinSchema, { name, bytes, slim })
    return saveLocalSkin(input.name, input.bytes, input.slim)
  })

  ipcMain.handle('skin:libraryDelete', async (_event, rawId) =>
    deleteLocalSkin(parseInput(idSchema, rawId))
  )

  ipcMain.handle('skin:libraryApply', async (_event, rawAccountId, rawId) =>
    applyLocalSkin(parseInput(idSchema, rawAccountId), parseInput(idSchema, rawId))
  )

  ipcMain.handle('skin:libraryFromCurrent', async (_event, rawAccountId, rawName) =>
    saveCurrentSkinToLibrary(
      parseInput(idSchema, rawAccountId),
      parseInput(optionalNameSchema, rawName)
    )
  )

  ipcMain.handle('update:check', async () => checkForUpdates())

  ipcMain.handle('update:install', async () => {
    if (isGameRunning()) throw new Error('Cierra Minecraft antes de actualizar GEAR')
    const taskId = `update-${Date.now()}`
    try {
      await installUpdate((current, total) => {
        send('progress', {
          id: taskId,
          label: 'Descargando actualización',
          current,
          total,
          unit: 'bytes'
        })
      })
      done(taskId)
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('update:openRelease', async (_event, version) => {
    const tag = version === undefined ? undefined : parseInput(versionTagSchema, version)
    await shell.openExternal(releaseUrl(tag))
  })

  ipcMain.handle('modrinth:search', async (_event, options) =>
    searchProjects(parseInput(searchSchema, options))
  )
  ipcMain.handle('modrinth:project', async (_event, rawId) =>
    getProject(parseInput(idSchema, rawId))
  )
  ipcMain.handle('modrinth:versions', async (_event, rawId, filters) =>
    getProjectVersions(parseInput(idSchema, rawId), parseInput(versionFiltersSchema, filters ?? {}))
  )

  ipcMain.handle('modrinth:install', async (_event, payload) => {
    const input = parseInput(installPayloadSchema, payload)
    const taskId = `install-${Date.now()}`
    const controller = new AbortController()
    taskControllers.set(taskId, controller)
    try {
      const name = await installContent({
        ...input,
        signal: controller.signal,
        onProgress: (current, total, label) =>
          send('progress', {
            id: taskId,
            label: 'Instalando contenido',
            detail: label,
            current,
            total
          })
      })
      done(taskId)
      return name
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    } finally {
      taskControllers.delete(taskId)
    }
  })

  ipcMain.handle('modrinth:installPerformance', async (_event, rawInstanceId) => {
    const instanceId = parseInput(idSchema, rawInstanceId)
    const taskId = `perf-${Date.now()}`
    send('progress', {
      id: taskId,
      label: 'Instalando pack de rendimiento',
      detail: 'Buscando mods compatibles…',
      current: 0,
      total: 0
    })
    try {
      const result = await installPerformance(instanceId)
      done(taskId)
      return result
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('modrinth:installModpack', async (_event, rawVersionId, rawName) => {
    const versionId = parseInput(idSchema, rawVersionId)
    const instanceName = rawName === undefined ? undefined : parseInput(optionalNameSchema, rawName)
    const taskId = `pack-${Date.now()}`
    try {
      const result = await installModpack(versionId, {
        instanceName,
        onProgress: (current, total, label) =>
          send('progress', {
            id: taskId,
            label: 'Instalando modpack',
            detail: label,
            current,
            total
          })
      })
      done(taskId)
      return result
    } catch (error) {
      done(taskId, errorMessage(error))
      throw error
    }
  })

  ipcMain.handle('logs:get', () => logBus.history())
  ipcMain.handle('logs:clear', () => logBus.clear())

  // internal helpers (used by the self test / future CLI)
  ipcMain.handle('internal:prepare', async (_event, id: string) => {
    return prepareInstance(id, () => undefined)
  })
}

export const BACKGROUND_ID = 'custom'
