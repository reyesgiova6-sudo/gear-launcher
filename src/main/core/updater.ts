import { app } from 'electron'
import originalFs from 'original-fs'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { join } from 'node:path'
import type { UpdateInfo } from '../../shared/types'
import { compareVersions } from '../../shared/version'
import { log } from './logbus'
import { isLoadableAsar } from './asar-check'

const execFileAsync = promisify(execFile)
let powershellOk: boolean | null = null

const OWNER = 'reyesgiova6-sudo'
const REPO = 'gear-launcher'
const REPO_URL = `https://github.com/${OWNER}/${REPO}`
const LATEST_URL = `https://github.com/${OWNER}/${REPO}/releases/latest/download/latest.json`

interface LatestFile {
  version?: string
  notes?: string
  file?: string
  sha256?: string
  size?: number
  url?: string
}

let pending: UpdateInfo | null = null

/**
 * Comprueba que PowerShell se puede ejecutar. Mientras no haya un certificado de firma, la
 * actualización se aplica con un script; si WDAC/AppLocker lo bloquea, es mejor fallar ANTES de
 * cerrar GEAR que dejarlo sin volver.
 */
export async function powershellAvailable(): Promise<boolean> {
  if (powershellOk !== null) return powershellOk
  if (process.platform !== 'win32') {
    powershellOk = false
    return false
  }
  try {
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', 'exit 0'],
      { timeout: 8000, windowsHide: true }
    )
    powershellOk = true
  } catch {
    powershellOk = false
  }
  return powershellOk
}

export function repositoryUrl(): string {
  return REPO_URL
}

export function releaseUrl(version?: string): string {
  return version ? `${REPO_URL}/releases/tag/v${version}` : `${REPO_URL}/releases`
}

/** Solo para la autoprueba del actualizador (`--update-test=URL`). */
export function setPendingForTest(info: UpdateInfo): void {
  pending = info
}

export async function checkForUpdates(): Promise<UpdateInfo | null> {
  if (process.argv.includes('--fake-update')) {
    pending = {
      version: '0.2.1',
      notes:
        '• Nuevo apartado de skins con visor 3D y subida directa.\n• Actualizaciones automáticas sin desinstalar.\n• Mejoras de rendimiento y correcciones.',
      size: 1_850_000,
      sha256: '0'.repeat(64),
      url: '',
      publishedAt: new Date().toISOString()
    }
    return pending
  }
  if (!app.isPackaged && !process.argv.includes('--allow-dev-updates')) return null

  const response = await fetch(`${LATEST_URL}?t=${Date.now()}`, {
    headers: { 'User-Agent': 'GearLauncher', Accept: 'application/json' }
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`GitHub respondió ${response.status}`)

  const latest = (await response.json()) as LatestFile
  if (!latest.version || !latest.sha256) return null
  if (compareVersions(latest.version, app.getVersion()) <= 0) return null

  const file = latest.file || 'app.asar'
  const url =
    latest.url || `${REPO_URL}/releases/download/v${latest.version}/${encodeURIComponent(file)}`

  pending = {
    version: latest.version,
    notes: latest.notes || '',
    size: latest.size || 0,
    sha256: latest.sha256,
    url,
    publishedAt: new Date().toISOString()
  }
  log.info(`Actualización disponible: ${latest.version}`)
  return pending
}

const APPLY_SCRIPT = String.raw`
param(
  [int]$ProcessId,
  [string]$Source,
  [string]$Target,
  [string]$Exe,
  [string]$Log,
  [string]$LaunchArgs = ''
)

function Write-Log($message) {
  Add-Content -LiteralPath $Log -Value ("{0} {1}" -f (Get-Date -Format o), $message)
}

function Start-Gear {
  if ($LaunchArgs) {
    return Start-Process -FilePath $Exe -ArgumentList $LaunchArgs -PassThru
  }
  return Start-Process -FilePath $Exe -PassThru
}

# Señal de vida: GEAR espera este archivo antes de cerrarse, así el script no muere a medio arrancar.
try { [IO.File]::WriteAllText($Log + '.ready', 'ready') } catch {}

$backup = $Target + ".bak"
$appDir = Split-Path -Parent (Split-Path -Parent $Target)
$exeName = Split-Path -Leaf $Exe
$recovery = Join-Path $appDir "Recuperar-GEAR.cmd"

try {
  # Acceso de recuperación por si la versión nueva no arranca.
  $cmd = @(
    '@echo off',
    'echo Restaurando la version anterior de GEAR...',
    'if exist "%~dp0resources\app.asar.bak" copy /Y "%~dp0resources\app.asar.bak" "%~dp0resources\app.asar"',
    ('start "" "%~dp0' + $exeName + '"')
  ) -join ([string][char]13 + [string][char]10)
  Set-Content -LiteralPath $recovery -Value $cmd -Encoding ASCII

  $waited = 0
  while ((Get-Process -Id $ProcessId -ErrorAction SilentlyContinue) -and $waited -lt 240) {
    Start-Sleep -Milliseconds 500
    $waited++
  }
  Start-Sleep -Milliseconds 800

  if (Test-Path -LiteralPath $Target) {
    Copy-Item -LiteralPath $Target -Destination $backup -Force
  }

  Copy-Item -LiteralPath $Source -Destination $Target -Force
  Write-Log "OK app.asar updated"
  Remove-Item -LiteralPath $Source -Force -ErrorAction SilentlyContinue

  $proc = Start-Gear
  Start-Sleep -Seconds 6
  $alive = $true
  try { $alive = -not $proc.HasExited } catch { $alive = $false }

  if ($alive) {
    Remove-Item -LiteralPath $backup -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $recovery -Force -ErrorAction SilentlyContinue
  } else {
    Write-Log "ERROR la version nueva no arranco; restaurando la anterior"
    if (Test-Path -LiteralPath $backup) {
      Copy-Item -LiteralPath $backup -Destination $Target -Force
    }
    Start-Gear | Out-Null
  }
} catch {
  Write-Log ("ERROR " + $_.Exception.Message)
  if (Test-Path -LiteralPath $backup) {
    Copy-Item -LiteralPath $backup -Destination $Target -Force
  }
  Start-Gear | Out-Null
}
`

async function waitForFile(path: string, timeoutMs: number): Promise<boolean> {
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    try {
      await originalFs.promises.access(path)
      return true
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 120))
    }
  }
  return false
}

export async function installUpdate(
  onProgress: (current: number, total: number) => void
): Promise<void> {
  if (!app.isPackaged) {
    throw new Error('Las actualizaciones automáticas solo funcionan en la versión portable')
  }
  if (process.platform !== 'win32') {
    throw new Error('La actualización automática está disponible en Windows')
  }
  const info = pending
  if (!info) throw new Error('No hay una actualización pendiente')

  if (!(await powershellAvailable())) {
    throw new Error(
      'Windows bloqueó PowerShell y GEAR lo necesita para aplicar la actualización. Descarga el ZIP portable desde la página de releases; tus datos no se tocan.'
    )
  }

  const target = join(process.resourcesPath, 'app.asar')
  try {
    await originalFs.promises.access(target, constants.W_OK)
  } catch {
    throw new Error(
      'GEAR no puede escribir en su carpeta de instalación. Mueve la instalación a una carpeta tuya o usa la versión portable.'
    )
  }

  const updateDir = join(app.getPath('userData'), 'update')
  await originalFs.promises.mkdir(updateDir, { recursive: true })
  const source = join(updateDir, `app-${info.version}.asar`)
  const logFile = join(updateDir, 'update.log')
  const scriptFile = join(updateDir, `apply-${Date.now()}.ps1`)

  onProgress(0, info.size || 1)
  const response = await fetch(info.url, { headers: { 'User-Agent': 'GearLauncher' } })
  if (!response.ok) throw new Error(`No se pudo descargar la actualización (${response.status})`)

  const total = Number(response.headers.get('content-length')) || info.size || 0
  const chunks: Uint8Array[] = []
  let received = 0
  if (response.body) {
    const reader = response.body.getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        received += value.length
        onProgress(received, total || received)
      }
    }
  } else {
    const buffer = Buffer.from(await response.arrayBuffer())
    chunks.push(buffer)
    received = buffer.length
    onProgress(received, total || received)
  }

  const buffer = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)))
  const hash = createHash('sha256').update(buffer).digest('hex')
  if (hash !== info.sha256) {
    throw new Error('La actualización está dañada (el hash no coincide)')
  }
  if (!isLoadableAsar(buffer)) {
    throw new Error(
      'La actualización descargada no es un paquete válido de GEAR. No se ha modificado nada; inténtalo más tarde.'
    )
  }
  // Electron intercepta fs para las rutas .asar: hay que escribir con original-fs.
  await originalFs.promises.writeFile(source, buffer)
  await originalFs.promises.writeFile(scriptFile, APPLY_SCRIPT, 'utf8')
  await originalFs.promises.rm(`${logFile}.ready`, { force: true }).catch(() => undefined)

  const launchArgs = process.argv
    .slice(1)
    .filter((arg) => !arg.startsWith('--update-test=') && !arg.startsWith('--launch-test='))
    .map((arg) => (/\s|"/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg))
    .join(' ')

  const child = spawn(
    'cmd.exe',
    [
      '/c',
      'start',
      '',
      '/min',
      'powershell.exe',
      '-NoProfile',
      '-WindowStyle',
      'Hidden',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      scriptFile,
      '-ProcessId',
      String(process.pid),
      '-Source',
      source,
      '-Target',
      target,
      '-Exe',
      process.execPath,
      '-Log',
      logFile,
      '-LaunchArgs',
      launchArgs
    ],
    { stdio: 'ignore', windowsHide: true }
  )

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('PowerShell no arrancó a tiempo')), 8000)
      child.once('spawn', () => {
        clearTimeout(timer)
        resolve()
      })
      child.once('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
  } catch (error) {
    await originalFs.promises.rm(scriptFile, { force: true }).catch(() => undefined)
    throw new Error(
      `No se pudo iniciar el actualizador (${(error as Error).message}). Descarga el ZIP portable desde la página de releases.`
    )
  }

  const readyFile = `${logFile}.ready`
  const ready = await waitForFile(readyFile, 8000)
  if (!ready) {
    child.kill()
    await originalFs.promises.rm(scriptFile, { force: true }).catch(() => undefined)
    throw new Error(
      'Windows no ejecutó el script de actualización (WDAC/AppLocker). No se ha cerrado GEAR; descarga el instalador desde la página de releases.'
    )
  }

  child.unref()

  log.info(`Actualización ${info.version} descargada. Reiniciando para aplicarla…`)
  setTimeout(() => app.quit(), 500)
}
