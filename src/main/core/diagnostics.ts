import AdmZip from 'adm-zip'
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { release } from 'node:os'
import { dirname, join } from 'node:path'
import { LOGS, getContentRoot } from './paths'
import { getConfig, getAppVersion } from './store'
import { getGameStatus } from './launch'
import { logBus } from './logbus'

async function sanitizeConfig() {
  const config = await getConfig()
  return {
    ...config,
    accounts: config.accounts.map((account) => ({
      id: account.id,
      name: account.name,
      uuid: account.uuid,
      type: account.type,
      addedAt: account.addedAt
    })),
    settings: {
      ...config.settings,
      microsoftClientId: config.settings.microsoftClientId ? '(configurado)' : '',
      background: config.settings.background ? '(imagen personalizada)' : '',
      customCss: config.settings.customCss ? `(${config.settings.customCss.length} caracteres)` : ''
    }
  }
}

/**
 * Genera un ZIP con lo necesario para diagnosticar un problema, sin tokens ni datos personales.
 */
export async function createDiagnosticZip(dest: string): Promise<string> {
  const zip = new AdmZip()
  const config = await sanitizeConfig()
  const game = getGameStatus()

  const info = [
    `GEAR ${getAppVersion()}`,
    `Electron ${process.versions.electron} · Chrome ${process.versions.chrome} · Node ${process.versions.node}`,
    `Windows ${release()} · ${process.platform}/${process.arch}`,
    `Carpeta de datos: ${getContentRoot()}`,
    `userData: ${app.getPath('userData')}`,
    `Cuentas: ${config.accounts.map((account) => `${account.name} (${account.type})`).join(', ') || 'ninguna'}`,
    `Instancias: ${config.instances.map((instance) => `${instance.name} · ${instance.mcVersion} · ${instance.loader.type}`).join(' | ') || 'ninguna'}`,
    `Juego: ${game.state}${game.instanceId ? ` (${game.instanceId})` : ''}`,
    `Fecha: ${new Date().toISOString()}`
  ].join('\n')

  const history = logBus
    .history()
    .map((line) => `${new Date(line.time).toISOString()} [${line.source}] ${line.text}`)
    .join('\n')

  zip.addFile('info.txt', Buffer.from(info, 'utf8'))
  zip.addFile('config.json', Buffer.from(JSON.stringify(config, null, 2), 'utf8'))
  zip.addFile('launcher.log', Buffer.from(history || '(sin actividad)', 'utf8'))

  try {
    const entries = await fs.readdir(LOGS)
    for (const entry of entries.slice(-10)) {
      if (!entry.toLowerCase().endsWith('.log')) continue
      try {
        zip.addLocalFile(join(LOGS, entry))
      } catch {
        /* archivo bloqueado */
      }
    }
  } catch {
    /* todavía no hay logs en disco */
  }

  await fs.mkdir(dirname(dest), { recursive: true }).catch(() => undefined)
  zip.writeZip(dest)
  return dest
}
