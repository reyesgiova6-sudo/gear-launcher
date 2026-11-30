import { spawn, type ChildProcess } from 'node:child_process'
import { createWriteStream, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { LOGS, instanceDir } from './paths'
import { ensureVersion, type Reporter, type ResolvedVersion, type ArgEntry } from './mojang'
import { isAllowed } from './rules'
import { ensureJava } from './java'
import { prepareModdedVersion, loaderInstalled } from './loaders'
import { loaderVersionId } from './meta'
import { getConfig, mutateConfig } from './store'
import { addPlaytime, ensureInstanceDirs, getInstance } from './instances'
import { refreshMicrosoft } from './auth'
import { log, logBus } from './logbus'
import { splitArgs } from './download'
import type { Account, GameStatus, Instance, Settings } from '../../shared/types'

const isWindows = process.platform === 'win32'
const CP_SEP = isWindows ? ';' : ':'

let gameProcess: ChildProcess | null = null
let runningSince = 0
let runningInstanceId: string | null = null
let status: GameStatus = { state: 'idle' }
let emitStatus: (status: GameStatus) => void = () => undefined

export function onGameStatus(listener: (status: GameStatus) => void): void {
  emitStatus = listener
}

export function getGameStatus(): GameStatus {
  return status
}

function setStatus(next: GameStatus): void {
  status = next
  emitStatus(next)
}

function argValues(entry: ArgEntry, features: Record<string, boolean>): string[] {
  if (typeof entry === 'string') return [entry]
  if (!entry || !isAllowed(entry.rules, features)) return []
  const value = entry.value
  if (typeof value === 'string') return [value]
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
}

function fill(input: string, values: Record<string, string>): string {
  return input.replace(/\$\{([^}]+)\}/g, (full, key: string) => values[key] ?? full)
}

export interface BuildContext {
  instance: Instance
  account: Account
  settings: Settings
  resolved: ResolvedVersion
  javaPath: string
  instancePath: string
}

export function buildLaunchArgs(ctx: BuildContext): string[] {
  const { instance, account, settings, resolved, javaPath, instancePath } = ctx
  const version = resolved.version
  const ram = Math.max(1024, instance.ramMb || settings.defaultRamMb)

  const classpath = resolved.classpath.join(CP_SEP)
  const values: Record<string, string> = {
    auth_player_name: account.name,
    version_name: resolved.version.id || instance.mcVersion,
    game_directory: instancePath,
    assets_root: resolved.assetsDir,
    game_assets: join(resolved.assetsDir, 'virtual', 'legacy'),
    assets_index_name: resolved.assetIndexId,
    auth_uuid: account.uuid.replace(/-/g, ''),
    auth_access_token: account.accessToken || '0',
    auth_session: `token:${account.accessToken || '0'}:${account.uuid.replace(/-/g, '')}`,
    auth_xuid: (account as Account & { xuid?: string }).xuid || '',
    clientid: 'Z2Vhci1sYXVuY2hlcg==',
    user_type: account.type === 'microsoft' ? 'msa' : 'legacy',
    version_type: version.type || 'release',
    natives_directory: resolved.nativesDir,
    launcher_name: 'gear',
    launcher_version: '0.1.0',
    classpath,
    library_directory: resolved.libraryDir,
    classpath_separator: CP_SEP,
    user_properties: '{}',
    resolution_width: '1280',
    resolution_height: '720'
  }

  const features: Record<string, boolean> = {
    is_demo_user: false,
    has_custom_resolution: false,
    has_quick_plays_support: false,
    is_quick_play_singleplayer: false,
    is_quick_play_multiplayer: false,
    is_quick_play_realms: false
  }

  const jvm: string[] = []
  jvm.push(`-Xmx${ram}M`, `-Xms${Math.min(1024, Math.floor(ram / 2))}M`)

  if (settings.aikarFlags) {
    jvm.push(
      '-XX:+UseG1GC',
      '-XX:+ParallelRefProcEnabled',
      '-XX:MaxGCPauseMillis=200',
      '-XX:+UnlockExperimentalVMOptions',
      '-XX:+DisableExplicitGC',
      '-XX:+AlwaysPreTouch',
      '-XX:G1NewSizePercent=30',
      '-XX:G1MaxNewSizePercent=40',
      '-XX:G1HeapRegionSize=8M',
      '-XX:G1ReservePercent=20',
      '-XX:G1HeapWastePercent=5',
      '-XX:G1MixedGCCountTarget=4',
      '-XX:InitiatingHeapOccupancyPercent=15',
      '-XX:G1MixedGCLiveThresholdPercent=90',
      '-XX:G1RSetUpdatingPauseTimePercent=5',
      '-XX:SurvivorRatio=32',
      '-XX:+PerfDisableSharedMem',
      '-XX:MaxTenuringThreshold=1'
    )
  }

  const custom = splitArgs(`${settings.jvmArgs || ''} ${instance.jvmArgs || ''}`.trim())
  jvm.push(...custom)

  const versionJvm = (version.arguments?.jvm || []).flatMap((entry) => argValues(entry, features))
  for (const arg of versionJvm) jvm.push(fill(arg, values))

  if (!jvm.some((arg) => arg.startsWith('-Djava.library.path'))) {
    jvm.push(`-Djava.library.path=${resolved.nativesDir}`)
  }

  const hasClasspathFlag = jvm.includes('-cp') || jvm.includes('-classpath')
  if (!hasClasspathFlag) jvm.push('-cp', classpath)

  const gameArgs = buildGameArgs(version, features, values, instance)
  return [javaPath, ...jvm, version.mainClass, ...gameArgs]
}

function buildGameArgs(
  version: ResolvedVersion['version'],
  features: Record<string, boolean>,
  values: Record<string, string>,
  instance: Instance
): string[] {
  const modern = version.arguments?.game || []
  if (modern.length > 0) {
    return modern.flatMap((entry) => argValues(entry, features)).map((arg) => fill(arg, values))
  }
  if (version.minecraftArguments) {
    return version.minecraftArguments.split(/\s+/).filter(Boolean).map((arg) => fill(arg, values))
  }
  const fallback = [
    '--username',
    values.auth_player_name,
    '--version',
    instance.mcVersion,
    '--gameDir',
    values.game_directory,
    '--assetsDir',
    values.assets_root,
    '--assetIndex',
    values.assets_index_name,
    '--uuid',
    values.auth_uuid,
    '--accessToken',
    values.auth_access_token,
    '--userType',
    values.user_type,
    '--versionType',
    'release'
  ]
  return fallback
}

export async function resolveJavaFor(instance: Instance, settings: Settings, major: number): Promise<string> {
  const info = await ensureJava(major, instance.javaPath || settings.javaPath || undefined)
  return info.path
}

async function ensureVersionInstalled(instance: Instance, reporter: Reporter): Promise<string> {
  const id = loaderVersionId(instance.loader.type, instance.mcVersion, instance.loader.version)
  const installed = await loaderInstalled(id)
  if (!installed) {
    if (instance.loader.type === 'vanilla') {
      await prepareModdedVersion('vanilla', instance.mcVersion)
    } else {
      reporter({ phase: 'loader', current: 0, total: 0, detail: instance.loader.type })
      await prepareModdedVersion(instance.loader.type, instance.mcVersion, instance.loader.version)
      reporter({ phase: 'loader', current: 1, total: 1 })
    }
  }
  if (instance.installedVersionId !== id) {
    await mutateConfig((cfg) => {
      const target = cfg.instances.find((i) => i.id === instance.id)
      if (target) target.installedVersionId = id
    })
  }
  return id
}

export async function prepareInstance(
  instanceId: string,
  reporter: Reporter
): Promise<{ resolved: ResolvedVersion; instance: Instance; account: Account; settings: Settings }> {
  const config = await getConfig()
  const instance = await getInstance(instanceId)
  const settings = config.settings
  let account = config.accounts.find((a) => a.id === config.activeAccountId)

  if (!account) throw new Error('No hay una cuenta activa. Inicia sesión en la sección Cuenta.')

  if (account.type === 'microsoft' && account.expiresAt && account.expiresAt < Date.now() + 60_000) {
    reporter({ phase: 'auth', current: 0, total: 1, detail: 'renovando sesión' })
    try {
      account = await refreshMicrosoft(settings.microsoftClientId, account)
      await mutateConfig((cfg) => {
        cfg.accounts = cfg.accounts.map((a) => (a.id === account!.id ? account! : a))
      })
      reporter({ phase: 'auth', current: 1, total: 1 })
    } catch (error) {
      throw new Error(`Tu sesión de Microsoft expiró y no se pudo renovar: ${(error as Error).message}`)
    }
  }

  const versionId = await ensureVersionInstalled(instance, reporter)
  const resolved = await ensureVersion(versionId, {
    report: (r) => reporter(r),
    skipAssets: false
  })

  const javaPath = await resolveJavaFor(instance, settings, resolved.javaMajor)
  return { resolved, instance, account, settings }
}

export async function launchInstance(
  instanceId: string,
  reporter: Reporter,
  quickJoin?: string
): Promise<void> {
  if (gameProcess) throw new Error('Ya hay una partida en ejecución')

  setStatus({ state: 'preparing', instanceId })
  try {
    const { resolved, instance, account, settings } = await prepareInstance(instanceId, reporter)
    const instancePath = await ensureInstanceDirs(instance.id)
    const javaPath = await resolveJavaFor(instance, settings, resolved.javaMajor)
    const args = buildLaunchArgs({ instance, account, settings, resolved, javaPath, instancePath })

    if (quickJoin) {
      const [host, portText] = quickJoin.split(':')
      const port = Number(portText) || 25565
      const minor = Number(instance.mcVersion.split('.')[1] || 0)
      if (minor >= 20 || instance.mcVersion.startsWith('26.')) {
        args.push('--quickPlayMultiplayer', `${host}:${port}`)
      } else {
        args.push('--server', host, '--port', String(port))
      }
    }

    await fs.mkdir(LOGS, { recursive: true })
    const logPath = join(LOGS, 'game-latest.log')

    if (settings.playBehavior === 'quit') {
      const quote = (value: string): string =>
        /[\s"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value
      const argFile = join(instancePath, 'gear-launch.args')
      await fs.writeFile(argFile, args.slice(1).map(quote).join('\n'), 'utf8')
      await fs.appendFile(
        logPath,
        `[GEAR] modo extremo: ${javaPath} @${argFile}\n[GEAR] Minecraft sigue abierto sin GEAR.\n`
      )
      const launcher = spawn('cmd.exe', ['/c', 'start', '', '/b', javaPath, `@${argFile}`], {
        cwd: instancePath,
        env: { ...process.env },
        windowsHide: true,
        stdio: 'ignore'
      })
      launcher.unref()
      setStatus({ state: 'running', instanceId })
      log.info('Modo extremo: Minecraft lanzado; GEAR se cerrará')
      return
    }

    const stream = createWriteStream(logPath, { flags: 'w' })
    stream.write(`[GEAR] ${new Date().toISOString()}\n[GEAR] ${javaPath} ${args.slice(1).join(' ')}\n\n`)

    log.info(`Lanzando ${instance.name} (${instance.mcVersion}${instance.loader.version ? ` / ${instance.loader.type} ${instance.loader.version}` : ''})`)
    log.info(`Memoria: ${instance.ramMb} MB · Java: ${javaPath}`)

    setStatus({ state: 'launching', instanceId })
    const child = spawn(javaPath, args.slice(1), {
      cwd: instancePath,
      env: { ...process.env },
      windowsHide: true
    })
    gameProcess = child
    runningSince = Date.now()
    runningInstanceId = instance.id

    child.stdout?.on('data', (data: Buffer) => {
      const text = data.toString()
      stream.write(text)
      for (const line of text.split(/\r?\n/)) if (line.trim()) log.game(line)
    })
    child.stderr?.on('data', (data: Buffer) => {
      const text = data.toString()
      stream.write(text)
      for (const line of text.split(/\r?\n/)) if (line.trim()) log.game(line)
    })

    child.on('error', (error) => {
      log.error(`No se pudo iniciar Java: ${error.message}`)
      stream.end()
      gameProcess = null
      setStatus({ state: 'exited', instanceId, exitCode: -1 })
    })

    child.on('close', async (code) => {
      const played = Date.now() - runningSince
      stream.write(`\n[GEAR] El juego terminó con código ${code}\n`)
      stream.end()
      if (runningInstanceId) await addPlaytime(runningInstanceId, played).catch(() => undefined)
      log.info(`Minecraft se cerró (código ${code ?? '?'}) tras ${Math.round(played / 60000)} min`)
      gameProcess = null
      runningSince = 0
      runningInstanceId = null
      setStatus({ state: 'exited', instanceId, exitCode: code })
    })

    setTimeout(() => {
      if (gameProcess === child && status.state === 'launching') {
        setStatus({ state: 'running', instanceId, pid: child.pid })
      }
    }, 2500)
  } catch (error) {
    setStatus({ state: 'exited', instanceId, exitCode: -1 })
    log.error((error as Error).message)
    throw error
  }
}

export async function stopGame(): Promise<void> {
  if (!gameProcess) return
  const pid = gameProcess.pid
  log.info('Deteniendo Minecraft…')
  if (isWindows && pid) {
    spawn('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
  } else {
    gameProcess.kill('SIGTERM')
  }
}

export function isGameRunning(): boolean {
  return gameProcess !== null
}

export function clearLogs(): void {
  logBus.clear()
}
