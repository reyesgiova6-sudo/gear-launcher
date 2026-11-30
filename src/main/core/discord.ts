import { Client } from '@xhayper/discord-rpc'
import type { Settings } from '../../shared/types'
import { log } from './logbus'

let client: Client | null = null
let activeId = ''
let connected = false

function desiredId(settings: Settings): string {
  return settings.discordRpc ? settings.discordClientId.trim() : ''
}

export async function syncDiscord(settings: Settings): Promise<void> {
  const clientId = desiredId(settings)
  if (!clientId) {
    await stopDiscord()
    return
  }
  if (client && activeId === clientId) return
  await stopDiscord()
  activeId = clientId
  try {
    const next = new Client({ clientId })
    next.on('ready', () => {
      connected = true
      log.info('Discord Rich Presence conectado')
      void setDiscordActivity({
        details: 'En el launcher',
        state: 'GEAR Launcher'
      })
    })
    next.on('disconnected', () => {
      connected = false
    })
    await next.login()
    client = next
  } catch (error) {
    client = null
    activeId = ''
    connected = false
    log.warn(`Discord Rich Presence no disponible: ${(error as Error).message}`)
  }
}

export async function stopDiscord(): Promise<void> {
  connected = false
  const current = client
  client = null
  activeId = ''
  if (current) {
    await current.destroy().catch(() => undefined)
  }
}

export async function setDiscordActivity(activity: {
  details: string
  state: string
  startTimestamp?: number
}): Promise<void> {
  if (!client || !connected) return
  try {
    await client.user?.setActivity({
      details: activity.details,
      state: activity.state,
      startTimestamp: activity.startTimestamp,
      instance: false
    })
  } catch {
    /* Discord cerrado o sin RPC */
  }
}
