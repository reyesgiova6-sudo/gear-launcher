import { app } from 'electron'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type { UpdateInfo } from '../../shared/types'
import { log } from './logbus'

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

function versionParts(version: string): number[] {
  return version
    .replace(/^v/i, '')
    .split(/[.+-]/)
    .map((part) => Number(part) || 0)
}

function compareVersions(a: string, b: string): number {
  const left = versionParts(a)
  const right = versionParts(b)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const diff = (left[index] || 0) - (right[index] || 0)
    if (diff !== 0) return diff
  }
  return 0
}

export function repositoryUrl(): string {
  return REPO_URL
}

export function releaseUrl(version?: string): string {
  return version ? `${REPO_URL}/releases/tag/v${version}` : `${REPO_URL}/releases`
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
  [string]$Log
)

function Write-Log($message) {
  Add-Content -LiteralPath $Log -Value ("{0} {1}" -f (Get-Date -Format o), $message)
}

try {
  $waited = 0
  while ((Get-Process -Id $ProcessId -ErrorAction SilentlyContinue) -and $waited -lt 240) {
    Start-Sleep -Milliseconds 500
    $waited++
  }
  Start-Sleep -Milliseconds 800

  if (Test-Path -LiteralPath $Target) {
    Copy-Item -LiteralPath $Target -Destination ($Target + ".bak") -Force
  }
  Copy-Item -LiteralPath $Source -Destination $Target -Force
  Write-Log "OK app.asar updated"
  Remove-Item -LiteralPath $Source -Force -ErrorAction SilentlyContinue
} catch {
  Write-Log ("ERROR " + $_.Exception.Message)
  if (Test-Path -LiteralPath ($Target + ".bak")) {
    Copy-Item -LiteralPath ($Target + ".bak") -Destination $Target -Force
  }
}

Start-Process -FilePath $Exe
`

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

  const updateDir = join(app.getPath('userData'), 'update')
  await fs.mkdir(updateDir, { recursive: true })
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
  await fs.writeFile(source, buffer)

  const target = join(process.resourcesPath, 'app.asar')
  await fs.access(target).catch(() => {
    throw new Error('No se encontró app.asar; usa la versión portable de GEAR')
  })
  await fs.writeFile(scriptFile, APPLY_SCRIPT, 'utf8')

  const child = spawn(
    'powershell.exe',
    [
      '-NoProfile',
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
      logFile
    ],
    { detached: true, stdio: 'ignore', windowsHide: true }
  )
  child.unref()

  log.info(`Actualización ${info.version} descargada. Reiniciando para aplicarla…`)
  setTimeout(() => app.quit(), 700)
}
