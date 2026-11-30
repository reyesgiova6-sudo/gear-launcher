import { app, BrowserWindow, Menu, Tray, shell, webContents } from 'electron'
import AdmZip from 'adm-zip'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { registerIpc, clearMainWindow, setMainWindow } from './ipc'
import { logBus } from './core/logbus'
import { isAllowedExternalUrl } from './core/links'
import { buildLaunchArgs, getGameStatus, isGameRunning, launchInstance, onGameStatus, prepareInstance, resolveJavaFor, stopGame } from './core/launch'
import { ensureVersion, fetchVanillaVersionJson, collectLibraries, resolveVersionChain } from './core/mojang'
import { prepareModdedVersion } from './core/loaders'
import { getFabricVersions, getNeoForgeVersions } from './core/meta'
import { downloadJava, ensureJava, inspectJava } from './core/java'
import { createInstance, deleteInstance, ensureInstanceDirs, listMods, listWorlds, migrateInstanceFolders } from './core/instances'
import { installPerformance } from './core/modrinth'
import { getConfig, saveConfig } from './core/store'
import { installUpdate, setPendingForTest } from './core/updater'
import { analyzeCrash } from './core/crash'
import { checkContentUpdates, identifyInstalled } from './core/modupdates'
import { getPackState } from './core/packs'
import { listServers, pingServers } from './core/servers'
import { setDiscordActivity, stopDiscord, syncDiscord } from './core/discord'
import { createOfflineAccount } from './core/auth'
import { loadSkin, resetSkin, uploadSkin } from './core/skins'
import { defaultContentRoot, getContentRoot, paths, setContentRoot } from './core/paths'
import { migrateContent } from './core/storage'
import { buildMsaAuthorizeUrl, DEFAULT_MSA_CLIENT_ID } from './core/auth'
import { microsoftUserAgent } from './core/microsoft-window'
import type { Account, Instance, Settings } from '../shared/types'

app.setAppUserModelId('com.gear.launcher')

async function applyContentRoot(): Promise<void> {
  try {
    const config = await getConfig()
    setContentRoot(config.settings.dataDir || defaultContentRoot())
  } catch {
    setContentRoot(defaultContentRoot())
  }
}

const isAutomatedRun = process.argv.some(
  (arg) =>
    arg.startsWith('--launch-test=') ||
    arg.startsWith('--selftest') ||
    arg.startsWith('--update-test=') ||
    arg.startsWith('--export-launch-plan=') ||
    arg === '--tray-test' ||
    arg === '--screenshot'
)
const gotLock = isAutomatedRun ? true : app.requestSingleInstanceLock()
let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let gameKeepsAlive = false

function appIconPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(app.getAppPath(), 'resources', 'icon.png')
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1080,
    minHeight: 680,
    show: false,
    frame: false,
    backgroundColor: '#08080d',
    titleBarStyle: 'hidden',
    trafficLightPosition: { x: 14, y: 14 },
    icon: appIconPath(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  win.once('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file://')) return
    event.preventDefault()
    if (isAllowedExternalUrl(url)) void shell.openExternal(url)
  })

  win.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools()
  })

  win.webContents.on('console-message', (event) => {
    if (event.level === 'error') {
      console.log(`[renderer:error]`, event.message, `${event.sourceId}:${event.lineNumber}`)
    }
  })

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[renderer-gone]', details.reason, details.exitCode)
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

function showMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
    return
  }
  mainWindow = createWindow()
  setMainWindow(mainWindow)
}

/** Destruye la ventana para liberar la memoria de Chromium mientras se juega. */
function hideWindowToSaveRam(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const win = mainWindow
  mainWindow = null
  clearMainWindow()
  win.destroy()
}

function refreshTray(): void {
  if (!tray) return
  const running = isGameRunning()
  tray.setToolTip(running ? 'GEAR · Minecraft en ejecución' : 'GEAR Launcher')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir GEAR', click: () => showMainWindow() },
      { type: 'separator' },
      {
        label: running ? 'Detener Minecraft' : 'Minecraft cerrado',
        enabled: running,
        click: () => void stopGame()
      },
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          tray?.destroy()
          tray = null
          app.quit()
        }
      }
    ])
  )
}

function ensureTray(): void {
  if (tray) return
  try {
    tray = new Tray(appIconPath())
    tray.on('click', () => showMainWindow())
    tray.on('double-click', () => showMainWindow())
    refreshTray()
  } catch {
    tray = null
  }
}

async function runTrayTest(): Promise<void> {
  const memoryMb = (): number =>
    Math.round(
      app
        .getAppMetrics()
        .reduce((sum, metric) => sum + (metric.memory?.workingSetSize || 0), 0) / 1024
    )
  const breakdown = (): string =>
    app
      .getAppMetrics()
      .map((metric) => `${metric.type}:${Math.round((metric.memory?.workingSetSize || 0) / 1024)}MB`)
      .join(' ')

  try {
    await applyContentRoot()
    registerIpc()
    ensureTray()
    mainWindow = createWindow()
    setMainWindow(mainWindow)
    await new Promise((resolve) => setTimeout(resolve, 4000))

    const openMb = memoryMb()
    const openParts = breakdown()
    const openWindows = BrowserWindow.getAllWindows().length

    gameKeepsAlive = true
    hideWindowToSaveRam()
    await new Promise((resolve) => setTimeout(resolve, 2500))

    const trayMb = memoryMb()
    const trayParts = breakdown()
    const trayWindows = BrowserWindow.getAllWindows().length
    const trayContents = webContents.getAllWebContents().length

    gameKeepsAlive = false
    showMainWindow()
    await new Promise((resolve) => setTimeout(resolve, 3000))
    const recreatedWindows = BrowserWindow.getAllWindows().length

    console.log(`[tray-test] ventana abierta: ${openMb} MB · ventanas=${openWindows} · ${openParts}`)
    console.log(
      `[tray-test] en bandeja: ${trayMb} MB · ventanas=${trayWindows} · webContents=${trayContents} · ${trayParts}`
    )
    console.log(`[tray-test] ventana recreada: ventanas=${recreatedWindows}`)
    if (openWindows !== 1 || trayWindows !== 0 || trayContents !== 0 || recreatedWindows !== 1) {
      throw new Error('El ciclo de ventana no funcionó')
    }
    console.log(`[tray-test] ahorro=${openMb - trayMb} MB`)
    console.log('[tray-test] OK')
    app.exit(0)
  } catch (error) {
    console.error('[tray-test] FAIL', error)
    app.exit(1)
  }
}

async function runLibrariesTest(): Promise<void> {
  try {
    const id = process.argv.find((arg) => arg.startsWith('--selftest-libraries='))?.split('=')[1] || '26.3'
    const merged = await resolveVersionChain(id)
    const { classpath, natives } = collectLibraries(merged)
    const nativeJars = classpath.filter((item) => /natives-/.test(item.path || ''))
    console.log(`[libs] ${id}: ${classpath.length} classpath · ${natives.length} extraídos · ${nativeJars.length} jars nativos`)
    for (const jar of nativeJars) console.log(`[libs]   cp ${jar.path}`)
    const lwjgl = nativeJars.find((item) =>
      /\/lwjgl\/[^/]+\/lwjgl-[^/]*natives-windows\.jar$/.test(item.path || '')
    )
    if (!lwjgl) throw new Error('El jar nativo de LWJGL no está en el classpath')
    const file = join(paths.libraries, lwjgl.path!)
    const zip = new AdmZip(file)
    const dll = zip.getEntries().find((entry) => /(^|\/)lwjgl\.dll$/i.test(entry.entryName))
    if (!dll) throw new Error(`lwjgl.dll no está dentro de ${lwjgl.path}`)
    console.log(`[libs] lwjgl.dll encontrado en ${lwjgl.path}`)
    console.log('[libs] OK')
    app.exit(0)
  } catch (error) {
    console.error('[libs] FAIL', error)
    app.exit(1)
  }
}

async function runUpdateTest(url: string): Promise<void> {
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const buffer = Buffer.from(await response.arrayBuffer())
    const sha256 = createHash('sha256').update(buffer).digest('hex')

    setPendingForTest({
      version: '0.9.9-test',
      notes: 'Autoprueba del actualizador',
      size: buffer.length,
      sha256,
      url,
      publishedAt: new Date().toISOString()
    })

    console.log('[update-test] descargando y aplicando…')
    await installUpdate((current, total) => {
      if (current === total) console.log(`[update-test] 100% (${current} bytes)`)
    })
    console.log('[update-test] actualizador lanzado')
  } catch (error) {
    console.error('[update-test] FAIL', error)
    app.exit(1)
  }
}

async function runLaunchTest(instanceId: string): Promise<void> {
  try {
    let finished = false
    onGameStatus((status) => {
      console.log('[launch-test]', status.state, status.exitCode ?? '')
      if (status.state === 'running' && !finished) {
        finished = true
        console.log('[launch-test] el juego arrancó; cerrando en 6 s')
        setTimeout(() => {
          stopGame()
          setTimeout(() => app.exit(0), 4000)
        }, 6000)
      } else if (status.state === 'exited' && !finished) {
        finished = true
        app.exit(status.exitCode === 0 ? 0 : 1)
      }
    })
    console.log('[launch-test] lanzando', instanceId)
    await launchInstance(instanceId, (progress) =>
      console.log(`[launch-test] ${progress.phase} ${progress.current}/${progress.total}`)
    )
    console.log('[launch-test] proceso lanzado')
  } catch (error) {
    console.error('[launch-test] FAIL', error)
    app.exit(1)
  }
}

async function runInstanceToolsTest(instanceId?: string): Promise<void> {
  try {
    await applyContentRoot()
    const config = await getConfig()
    const instance = instanceId
      ? config.instances.find((item) => item.id === instanceId)
      : config.instances[0]
    if (!instance) throw new Error('No hay instancias')
    console.log(`[tools] instancia: ${instance.name} (${instance.id})`)

    const crash = await analyzeCrash(instance.id)
    if (crash) {
      console.log(`[tools] crash: ${crash.file}`)
      for (const finding of crash.findings) {
        console.log(`[tools]   [${finding.severity}] ${finding.title} -> ${finding.action}`)
      }
    } else {
      console.log('[tools] sin crash-reports/logs')
    }

    for (const type of ['mods', 'resourcepacks', 'shaderpacks'] as const) {
      const installed = await identifyInstalled(instance.id, type)
      console.log(`[tools] instalados ${type}: ${installed.length}`)
      const updates = await checkContentUpdates(instance.id, type)
      console.log(`[tools] actualizaciones de ${type}: ${updates.length}`)
      for (const update of updates.slice(0, 5)) {
        console.log(`[tools]   ${update.title}: ${update.currentVersion} -> ${update.latestVersion}`)
      }
    }

    const servers = await pingServers(await listServers(instance.id))
    console.log(`[tools] servidores: ${servers.length}`)
    for (const server of servers) {
      console.log(
        `[tools]   ${server.name} (${server.ip}) ${server.online ? 'online' : 'offline'}${
          server.online ? ` · ${server.players?.online}/${server.players?.max} · ${server.ping} ms` : ` · ${server.error}`
        }`
      )
    }

    const worlds = await listWorlds(instance.id)
    console.log(`[tools] mundos: ${worlds.length}`)
    for (const world of worlds.slice(0, 8)) {
      console.log(`[tools]   ${world.name}${world.icon ? ' (con icono)' : ''}`)
    }

    const packs = await getPackState(instance.id)
    console.log(`[tools] orden de texturas: ${packs.order.length}`)
    console.log(`[tools] shader activo: ${packs.shader || 'ninguno'}`)
    console.log('[tools] OK')
    app.exit(0)
  } catch (error) {
    console.error('[tools] FAIL', error)
    app.exit(1)
  }
}

async function runExportLaunchPlan(instanceId: string): Promise<void> {
  try {
    await applyContentRoot()
    const reporter = (progress: { phase: string; current: number; total: number }): void => {
      if (progress.current === progress.total) {
        console.log(`[plan] ${progress.phase} ${progress.current}/${progress.total}`)
      }
    }
    const prepared = await prepareInstance(instanceId, reporter)
    const instancePath = await ensureInstanceDirs(prepared.instance.id)
    const javaPath = await resolveJavaFor(
      prepared.instance,
      prepared.settings,
      prepared.resolved.javaMajor
    )
    const args = buildLaunchArgs({ ...prepared, javaPath, instancePath })
    const plan = {
      java: javaPath,
      args: args.slice(1),
      cwd: instancePath,
      instanceId: prepared.instance.id,
      name: prepared.instance.name
    }
    const file = join(app.getPath('userData'), 'launch-plan.json')
    await fs.writeFile(file, JSON.stringify(plan, null, 2), 'utf8')
    console.log(`[plan] listo: ${prepared.instance.name} · ${plan.args.length} argumentos`)
    app.exit(0)
  } catch (error) {
    console.error('[plan] FAIL', error)
    app.exit(1)
  }
}

async function runSelfTest(): Promise<void> {
  try {
    console.log('[selftest] descargando manifiesto y cliente vanilla 1.20.1…')
    await fetchVanillaVersionJson('1.20.1')
    const vanilla = await ensureVersion('1.20.1', {
      skipAssets: true,
      report: (r) => {
        if (r.current === r.total) console.log(`[selftest] ${r.phase} ${r.current}/${r.total}`)
      }
    })
    console.log('[selftest] vanilla OK')
    console.log('[selftest] mainClass =', vanilla.version.mainClass)
    console.log('[selftest] classpath entries =', vanilla.classpath.length)
    console.log('[selftest] java major =', vanilla.javaMajor)

    const loaders = await getFabricVersions('1.20.1')
    const loaderVersion = loaders.find((item) => item.stable)?.version || loaders[0]?.version
    if (!loaderVersion) throw new Error('Fabric no devolvió versiones')
    console.log(`[selftest] instalando Fabric ${loaderVersion}…`)
    const fabricId = await prepareModdedVersion('fabric', '1.20.1', loaderVersion)
    const fabric = await ensureVersion(fabricId, { skipAssets: true })
    const hasKnot = fabric.classpath.some((file) => file.toLowerCase().includes('fabric-loader'))
    console.log('[selftest] fabric OK · mainClass =', fabric.version.mainClass)
    console.log('[selftest] fabric classpath entries =', fabric.classpath.length, '· loader en cp =', hasKnot)
    if (!hasKnot) throw new Error('La librería de Fabric no está en el classpath')

    const testAccount: Account = {
      id: 'test',
      name: 'Steve',
      uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
      type: 'offline',
      addedAt: 0
    }
    const testInstance: Instance = {
      id: 'test',
      name: 'Test',
      mcVersion: '1.20.1',
      loader: { type: 'fabric', version: loaderVersion },
      color: '#8b5cf6',
      emoji: '⚡',
      ramMb: 4096,
      jvmArgs: '',
      createdAt: 0,
      playtimeMs: 0
    }
    const testSettings: Settings = {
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
    const args = buildLaunchArgs({
      instance: testInstance,
      account: testAccount,
      settings: testSettings,
      resolved: fabric,
      javaPath: 'java',
      instancePath: 'C:\\tmp\\gear-test'
    })
    const unresolved = args.filter((arg) => arg.includes('${'))
    if (unresolved.length) throw new Error(`Placeholders sin reemplazar: ${unresolved.join(' | ')}`)
    if (!args.includes('-cp')) throw new Error('El comando no incluye -cp')
    if (!args.includes(fabric.version.mainClass)) throw new Error('Falta la clase principal')
    if (!args.some((arg) => arg === '--username')) throw new Error('Faltan los argumentos del juego')
    if (!args.includes('Steve')) throw new Error('El nombre del jugador no se sustituyó')
    console.log(`[selftest] argumentos OK · ${args.length} argumentos · sin placeholders pendientes`)

    console.log('[selftest] OK')
    app.exit(0)
  } catch (error) {
    console.error('[selftest] FAIL', error)
    app.exit(1)
  }
}

async function runScreenshot(): Promise<void> {
  const userData = app.getPath('userData')
  const configFile = join(userData, 'config.json')
  const backupFile = join(userData, 'config.preview-backup.json')
  await fs.mkdir(userData, { recursive: true })
  // Si una ejecución anterior se interrumpió, recupera la configuración real
  try {
    await fs.rename(backupFile, configFile)
  } catch {
    /* no había backup */
  }
  let hadConfig = false
  try {
    await fs.copyFile(configFile, backupFile)
    hadConfig = true
  } catch {
    hadConfig = false
  }

  const now = Date.now()
  const demo = {
    configVersion: 1,
    accounts: [
      {
        id: 'demo-account',
        name: 'Steve',
        uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
        type: 'offline',
        addedAt: now - 86400000 * 30
      }
    ],
    activeAccountId: 'demo-account',
    instances: [
      {
        id: 'demo-1',
        name: 'Mundo Épico',
        mcVersion: '1.20.1',
        loader: { type: 'fabric', version: '0.16.10' },
        color: '#8b5cf6',
        emoji: '🔥',
        ramMb: 6144,
        jvmArgs: '',
        createdAt: now - 86400000 * 12,
        lastPlayedAt: now - 3600000 * 5,
        playtimeMs: 1000 * 60 * 60 * 27
      },
      {
        id: 'demo-2',
        name: 'Técnico 1.21',
        mcVersion: '1.21.1',
        loader: { type: 'fabric', version: '0.16.10' },
        color: '#22d3ee',
        emoji: '⚙️',
        ramMb: 8192,
        jvmArgs: '',
        createdAt: now - 86400000 * 5,
        lastPlayedAt: now - 86400000 * 2,
        playtimeMs: 1000 * 60 * 60 * 6
      },
      {
        id: 'demo-3',
        name: 'Aventura Vanilla',
        mcVersion: '1.20.1',
        loader: { type: 'vanilla' },
        color: '#34d399',
        emoji: '🌿',
        ramMb: 4096,
        jvmArgs: '',
        createdAt: now - 86400000 * 3,
        lastPlayedAt: now - 86400000,
        playtimeMs: 1000 * 60 * 60 * 3
      }
    ],
    settings: {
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
      customCss: ''
    }
  }
  await fs.writeFile(configFile, JSON.stringify(demo, null, 2), 'utf8')
  setContentRoot(defaultContentRoot())

  registerIpc()
  mainWindow = createWindow()
  setMainWindow(mainWindow)
  logBus.on((line) => mainWindow?.webContents.send('log', line))
  onGameStatus((status) => mainWindow?.webContents.send('game:status', status))

  await new Promise<void>((resolve) => {
    let done = false
    const finish = (): void => {
      if (done) return
      done = true
      resolve()
    }
    mainWindow?.webContents.once('did-finish-load', finish)
    if (mainWindow && !mainWindow.webContents.isLoading()) finish()
    setTimeout(finish, 15_000)
  })

  const previews = join(
    app.isPackaged ? app.getPath('userData') : app.getAppPath(),
    'previews'
  )
  await fs.mkdir(previews, { recursive: true })

  const capture = async (name: string, delay = 1600): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, delay))
    const image = await mainWindow!.webContents.capturePage()
    await fs.writeFile(join(previews, `${name}.png`), image.toPNG())
    console.log(`[screenshot] ${name}`)
  }

  await capture('home', 5200)
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-page="instances"]')?.click()`
  )
  await capture('instances', 1600)
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-action="instance-actions"]')?.click()`
  )
  await capture('instance-actions', 1200)
  console.log('[screenshot] abriendo instancia')
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-action="open-instance"]')?.click()`
  )
  console.log('[screenshot] instancia abierta')
  await capture('instance-details', 2600)
  await mainWindow.webContents.executeJavaScript(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`
  )
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-action="new-instance"]')?.click()`
  )
  await capture('instances-form', 3600)
  await mainWindow.webContents.executeJavaScript(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`
  )
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-page="store"]')?.click()`
  )
  await capture('store', 2200)
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-action="open-project"]')?.click()`
  )
  await capture('store-detail', 3200)
  await mainWindow.webContents.executeJavaScript(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`
  )
  for (const page of ['account', 'skins', 'settings']) {
    await mainWindow.webContents.executeJavaScript(
      `document.querySelector('[data-page="${page}"]')?.click()`
    )
    await capture(page, page === 'skins' ? 3200 : 2000)
  }

  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-page="skins"]')?.click()`
  )
  await mainWindow.webContents.executeJavaScript(
    `[...document.querySelectorAll('button')].find((el) => el.textContent && el.textContent.includes('Crear skin'))?.click()`
  )
  await capture('skins-editor', 2400)
  await mainWindow.webContents.executeJavaScript(
    `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`
  )
  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-page="settings"]')?.click()`
  )

  await mainWindow.webContents.executeJavaScript(
    `[...document.querySelectorAll('h2')].find((el) => el.textContent && el.textContent.includes('Almacenamiento'))?.scrollIntoView({ block: 'start' })`
  )
  await capture('settings-storage', 1200)

  await mainWindow.webContents.executeJavaScript(
    `document.querySelector('[data-action="update-open"]')?.click()`
  )
  await capture('update-modal', 1400)

  if (hadConfig) await fs.rename(backupFile, configFile)
  else await fs.rm(configFile, { force: true })
  app.exit(0)
}

async function runNeoForgeTest(): Promise<void> {
  try {
    const versions = await getNeoForgeVersions('1.21.1')
    console.log('[selftest] versiones NeoForge 1.21.1:', versions.length)
    if (!versions.length) throw new Error('NeoForge no devolvió versiones')
    const loaderVersion = versions.find((item) => item.stable)?.version || versions[0].version
    console.log(`[selftest] instalando NeoForge ${loaderVersion} para 1.21.1…`)
    const id = await prepareModdedVersion('neoforge', '1.21.1', loaderVersion)
    const resolved = await ensureVersion(id, {
      skipAssets: true,
      report: (r) => {
        if (r.current === r.total) console.log(`[selftest] ${r.phase} ${r.current}/${r.total}`)
      }
    })
    console.log('[selftest] neoforge OK · mainClass =', resolved.version.mainClass)
    console.log('[selftest] neoforge classpath entries =', resolved.classpath.length)
    app.exit(0)
  } catch (error) {
    console.error('[selftest] FAIL', error)
    app.exit(1)
  }
}

async function runSmokeLaunch(): Promise<void> {
  try {
    await smokeLaunch()
  } catch (error) {
    console.error('[smoke] FAIL', error)
    app.exit(1)
  }
}

async function smokeLaunch(): Promise<void> {
  const { spawn } = await import('node:child_process')
  const userData = app.getPath('userData')
  const gameDir = join(userData, 'smoke-instance')
  await fs.mkdir(gameDir, { recursive: true })

  const version = '1.8.9'
  console.log(`[smoke] preparando ${version} con assets…`)
  await fetchVanillaVersionJson(version)
  let lastAssetLog = 0
  const resolved = await ensureVersion(version, {
    report: (r) => {
      if (r.phase === 'assets' && r.current - lastAssetLog >= 400) {
        lastAssetLog = r.current
        console.log(`[smoke] assets ${r.current}/${r.total}`)
      }
    }
  })
  const java = await ensureJava(resolved.javaMajor)
  console.log('[smoke] java:', java.path, `(${java.major})`)

  const instance: Instance = {
    id: 'smoke',
    name: 'Smoke Test',
    mcVersion: version,
    loader: { type: 'vanilla' },
    color: '#8b5cf6',
    emoji: '⚡',
    ramMb: 2048,
    jvmArgs: '',
    createdAt: Date.now(),
    playtimeMs: 0
  }
  const account: Account = {
    id: 'smoke',
    name: 'Steve',
    uuid: '8667ba71-b85a-4004-af54-457a9734eed7',
    type: 'offline',
    addedAt: Date.now()
  }
  const settings: Settings = {
    accent: '#8b5cf6',
    background: '',
    backgroundDim: 0.55,
    glass: true,
    animations: true,
    javaPath: '',
    defaultRamMb: 2048,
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

  const args = buildLaunchArgs({
    instance,
    account,
    settings,
    resolved,
    javaPath: java.path,
    instancePath: gameDir
  })
  console.log(`[smoke] lanzando con ${args.length} argumentos…`)

  const child = spawn(java.path, args.slice(1), { cwd: gameDir, windowsHide: true })
  let success = false
  const startedAt = Date.now()

  const onData = (data: Buffer): void => {
    const text = data.toString()
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim()) continue
      if (/Setting user:|Backend library|LWJGL|OpenAL initialized|Created:/.test(line)) {
        success = true
        console.log('[game]', line)
      } else if (line.includes('Exception') || line.includes('Error')) {
        console.log('[game]', line)
      }
    }
  }
  child.stdout?.on('data', onData)
  child.stderr?.on('data', onData)

  const stop = (): void => {
    if (child.pid) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true })
  }

  const watchdog = setInterval(() => {
    const elapsed = Date.now() - startedAt
    if ((success && elapsed > 35_000) || elapsed > 150_000) {
      clearInterval(watchdog)
      console.log(`[smoke] cerrando ventana (arrancó correctamente: ${success})`)
      stop()
    }
  }, 2000)

  child.on('close', (code) => {
    clearInterval(watchdog)
    console.log(`[smoke] proceso terminado, código ${code}`)
    app.exit(success ? 0 : 1)
  })
}

async function runPerfTest(): Promise<void> {
  let instanceId: string | undefined
  try {
    const instance = await createInstance({
      name: 'Prueba de rendimiento',
      mcVersion: '1.20.1',
      loader: 'fabric',
      loaderVersion: '0.20.1',
      ramMb: 2048
    })
    instanceId = instance.id
    console.log('[perf] instalando pack de rendimiento con Modrinth…')
    const result = await installPerformance(instance.id)
    const mods = await listMods(instance.id)
    console.log('[perf] archivos instalados:', result.installed.length)
    console.log('[perf] omitidos:', result.skipped.join(', ') || 'ninguno')
    console.log('[perf] mods en disco:', mods.map((mod) => mod.name).join(', '))
    if (mods.length === 0) throw new Error('No se instaló ningún mod')
    await deleteInstance(instance.id)
    instanceId = undefined
    console.log('[perf] OK')
    app.exit(0)
  } catch (error) {
    console.error('[perf] FAIL', error)
    app.exit(1)
  } finally {
    if (instanceId) await deleteInstance(instanceId).catch(() => undefined)
  }
}

async function runStorageTest(): Promise<void> {
  try {
    const realRoot = getContentRoot()
    const custom = process.argv.find((arg) => arg.startsWith('--storage-dest='))
    const testRoot = custom
      ? custom.slice('--storage-dest='.length)
      : join(app.getPath('temp'), `gear-storage-test-${Date.now()}`)
    console.log('[storage] origen:', realRoot)
    console.log('[storage] destino:', testRoot)
    let lastLogged = 0
    await migrateContent(testRoot, (progress) => {
      if (progress.total > 0 && progress.current - lastLogged > progress.total / 10) {
        lastLogged = progress.current
        console.log(`[storage] ${progress.phase} ${progress.current}/${progress.total}`)
      }
    })
    const config = await getConfig()
    console.log('[storage] dataDir:', config.settings.dataDir)
    console.log('[storage] root activo:', getContentRoot())
    if (getContentRoot() !== testRoot) throw new Error('La raíz activa no cambió')
    if (config.settings.dataDir !== testRoot) throw new Error('dataDir no se guardó')

    await migrateContent(realRoot, () => undefined)
    if (getContentRoot() !== realRoot) throw new Error('No se pudo restaurar la raíz original')
    const restored = await getConfig()
    if (restored.settings.dataDir !== '') throw new Error('dataDir no volvió al valor por defecto')
    await fs.rm(testRoot, { recursive: true, force: true }).catch(() => undefined)
    console.log('[storage] restaurado a', getContentRoot())
    console.log('[storage] OK')
    app.exit(0)
  } catch (error) {
    console.error('[storage] FAIL', error)
    app.exit(1)
  }
}

async function runSkinTest(): Promise<void> {
  let accountId: string | undefined
  try {
    const account = createOfflineAccount('SkinTester')
    accountId = account.id
    const config = await getConfig()
    config.accounts = config.accounts.filter((item) => item.id !== account.id)
    config.accounts.push(account)
    await saveConfig(config)

    const bytes = await fs.readFile(join(app.getAppPath(), 'resources', 'skins', 'steve.png'))
    const uploaded = await uploadSkin(account.id, bytes, 'classic')
    console.log('[skin] subida local:', uploaded.source, uploaded.slim ? 'slim' : 'classic')
    if (uploaded.source !== 'local') throw new Error('La skin local no se guardó')

    const loaded = await loadSkin(account.id)
    console.log('[skin] carga posterior:', loaded.source, loaded.skin.slice(0, 30))
    if (loaded.source !== 'local') throw new Error('La skin local no se recuperó')

    const reset = await resetSkin(account.id)
    console.log('[skin] tras restablecer:', reset.source)
    if (reset.source !== 'default') throw new Error('No se restableció la skin por defecto')

    const cleanup = await getConfig()
    cleanup.accounts = cleanup.accounts.filter((item) => item.id !== account.id)
    if (cleanup.activeAccountId === account.id) cleanup.activeAccountId = cleanup.accounts[0]?.id
    await saveConfig(cleanup)
    accountId = undefined
    console.log('[skin] OK')
    app.exit(0)
  } catch (error) {
    console.error('[skin] FAIL', error)
    app.exit(1)
  } finally {
    if (accountId) {
      const config = await getConfig()
      config.accounts = config.accounts.filter((item) => item.id !== accountId)
      if (config.activeAccountId === accountId) {
        config.activeAccountId = config.accounts[0]?.id
      }
      await saveConfig(config).catch(() => undefined)
    }
  }
}

async function runMsaTest(): Promise<void> {
  try {
    const win = new BrowserWindow({
      width: 520,
      height: 720,
      show: true,
      title: 'Microsoft login test',
      backgroundColor: '#ffffff',
      autoHideMenuBar: true,
      webPreferences: {
        partition: 'msa-test',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    })
    win.webContents.setUserAgent(microsoftUserAgent())
    void win.loadURL(buildMsaAuthorizeUrl(DEFAULT_MSA_CLIENT_ID))
    await new Promise((resolve) => setTimeout(resolve, 8000))
    const info = (await win.webContents.executeJavaScript(
      `({ title: document.title, url: location.href, text: (document.body && document.body.innerText || '').slice(0, 400) })`
    )) as { title: string; url: string; text: string }
    console.log('[msa-test] title:', info.title)
    console.log('[msa-test] url:', info.url)
    console.log('[msa-test] text:', info.text.replace(/\s+/g, ' '))
    win.destroy()
    app.exit(0)
  } catch (error) {
    console.error('[msa-test] FAIL', error)
    app.exit(1)
  }
}

async function runJavaTest(): Promise<void> {
  try {
    console.log('[selftest] descargando JRE 8 desde Adoptium…')
    const path = await downloadJava(8)
    const info = await inspectJava(path)
    if (!info || info.major !== 8) throw new Error(`JRE inválido: ${JSON.stringify(info)}`)
    console.log('[selftest] java OK ·', info.vendor, info.version, '·', path)
    app.exit(0)
  } catch (error) {
    console.error('[selftest] FAIL', error)
    app.exit(1)
  }
}

async function runForgeTest(): Promise<void> {  try {
    console.log('[selftest] instalando Forge 47.4.0 para 1.20.1…')
    const id = await prepareModdedVersion('forge', '1.20.1', '47.4.0')
    const resolved = await ensureVersion(id, {
      skipAssets: true,
      report: (r) => {
        if (r.current === r.total) console.log(`[selftest] ${r.phase} ${r.current}/${r.total}`)
      }
    })
    console.log('[selftest] forge OK · mainClass =', resolved.version.mainClass)
    console.log('[selftest] forge classpath entries =', resolved.classpath.length)
    console.log('[selftest] forge libraries =', resolved.version.libraries?.length)
    app.exit(0)
  } catch (error) {
    console.error('[selftest] FAIL', error)
    app.exit(1)
  }
}

if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(async () => {
    const planArg = process.argv.find((arg) => arg.startsWith('--export-launch-plan='))
    if (planArg) {
      await runExportLaunchPlan(planArg.split('=')[1])
      return
    }

    const toolsArg = process.argv.find((arg) => arg.startsWith('--selftest-instance-tools'))
    if (toolsArg) {
      await runInstanceToolsTest(toolsArg.includes('=') ? toolsArg.split('=')[1] : undefined)
      return
    }

    const launchTestArg = process.argv.find((arg) => arg.startsWith('--launch-test='))
    if (launchTestArg) {
      await applyContentRoot()
      await runLaunchTest(launchTestArg.slice('--launch-test='.length))
      return
    }

    const librariesArg = process.argv.find((arg) => arg.startsWith('--selftest-libraries'))
    if (librariesArg) {
      await applyContentRoot()
      await runLibrariesTest()
      return
    }

    const updateTestArg = process.argv.find((arg) => arg.startsWith('--update-test='))
    if (updateTestArg) {
      await applyContentRoot()
      await runUpdateTest(updateTestArg.slice('--update-test='.length))
      return
    }

    if (process.argv.includes('--tray-test')) {
      await runTrayTest()
      return
    }

    if (process.argv.includes('--selftest')) {
      await applyContentRoot()
      await runSelfTest()
      return
    }

    if (process.argv.includes('--selftest-forge')) {
      await applyContentRoot()
      await runForgeTest()
      return
    }

    if (process.argv.includes('--selftest-java')) {
      await applyContentRoot()
      await runJavaTest()
      return
    }

    if (process.argv.includes('--selftest-perf')) {
      await applyContentRoot()
      await runPerfTest()
      return
    }

    if (process.argv.includes('--selftest-neoforge')) {
      await applyContentRoot()
      await runNeoForgeTest()
      return
    }

    if (process.argv.includes('--smoke-launch')) {
      await applyContentRoot()
      await runSmokeLaunch()
      return
    }

    if (process.argv.includes('--screenshot')) {
      await runScreenshot()
      return
    }

    if (process.argv.includes('--test-msa')) {
      await runMsaTest()
      return
    }

    if (process.argv.includes('--selftest-storage')) {
      await applyContentRoot()
      await runStorageTest()
      return
    }

    if (process.argv.includes('--selftest-skin')) {
      await applyContentRoot()
      await runSkinTest()
      return
    }

    await applyContentRoot()
    const migrated = await migrateInstanceFolders().catch(() => 0)
    if (migrated > 0) console.log(`[instances] carpetas renombradas: ${migrated}`)
    void getConfig().then((config) => syncDiscord(config.settings))
    registerIpc()
    ensureTray()
    mainWindow = createWindow()
    setMainWindow(mainWindow)

    logBus.on((line) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('log', line)
    })

    onGameStatus((status) => {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('game:status', status)

      if (status.state === 'running') {
        void getConfig().then((config) => {
          const instance = config.instances.find((item) => item.id === status.instanceId)
          void setDiscordActivity({
            details: instance ? `Jugando ${instance.name}` : 'Jugando Minecraft',
            state: instance ? `Minecraft ${instance.mcVersion}` : 'Minecraft',
            startTimestamp: Date.now()
          })
        })
      } else if (status.state === 'exited') {
        void setDiscordActivity({ details: 'En el launcher', state: 'GEAR Launcher' })
      }

      if (status.state === 'running') {
        void getConfig().then((config) => {
          if (config.settings.playBehavior !== 'tray' || gameKeepsAlive) return
          if (getGameStatus().state !== 'running') return
          gameKeepsAlive = true
          ensureTray()
          refreshTray()
          setTimeout(() => {
            if (isGameRunning()) hideWindowToSaveRam()
          }, 2500)
        })
      } else if (status.state === 'exited') {
        refreshTray()
        if (gameKeepsAlive) {
          gameKeepsAlive = false
          try {
            tray?.displayBalloon({
              title: 'Minecraft se cerró',
              content: 'GEAR está listo. Vuelve a abrirse la ventana.'
            })
          } catch {
            /* bandeja no disponible */
          }
          showMainWindow()
        }
      } else {
        refreshTray()
      }
    })

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) showMainWindow()
    })
  })

  app.on('before-quit', () => {
    void stopDiscord()
    tray?.destroy()
    tray = null
  })

  app.on('window-all-closed', () => {
    if (gameKeepsAlive) return
    if (process.platform !== 'darwin') app.quit()
  })
}
