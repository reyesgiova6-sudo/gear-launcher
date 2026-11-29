import { createHash } from 'node:crypto'
import { httpJson } from './download'
import { log } from './logbus'
import type { Account } from '../../shared/types'

const DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode'
const TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token'
const SCOPE = 'XboxLive.signin offline_access'

/**
 * Client ID público del flujo clásico de Xbox Live / Minecraft.
 * Permite abrir la ventana oficial de Microsoft sin que el usuario registre una app.
 * Se puede sobrescribir desde Ajustes → Avanzado.
 */
export const DEFAULT_MSA_CLIENT_ID = '00000000402b5328'
export const MSA_REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf'
export const MSA_SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL'
const MSA_AUTHORIZE_URL = 'https://login.live.com/oauth20_authorize.srf'
const MSA_TOKEN_URL = 'https://login.live.com/oauth20_token.srf'

export function buildMsaAuthorizeUrl(
  clientId: string = DEFAULT_MSA_CLIENT_ID,
  state?: string
): string {
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: MSA_REDIRECT_URI,
    scope: MSA_SCOPE
  })
  if (state) params.set('state', state)
  return `${MSA_AUTHORIZE_URL}?${params.toString()}`
}

export async function exchangeMsaCode(
  code: string,
  clientId: string = DEFAULT_MSA_CLIENT_ID
): Promise<MsTokenResponse> {
  return postForm<MsTokenResponse>(MSA_TOKEN_URL, {
    client_id: clientId,
    redirect_uri: MSA_REDIRECT_URI,
    grant_type: 'authorization_code',
    code,
    scope: MSA_SCOPE
  })
}

export async function refreshMsaLegacy(
  refreshToken: string,
  clientId: string = DEFAULT_MSA_CLIENT_ID
): Promise<MsTokenResponse> {
  return postForm<MsTokenResponse>(MSA_TOKEN_URL, {
    client_id: clientId,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    redirect_uri: MSA_REDIRECT_URI,
    scope: MSA_SCOPE
  })
}

export interface DeviceCodeInfo {
  device_code: string
  user_code: string
  verification_uri: string
  expires_in: number
  interval: number
  message: string
}

async function postForm<T>(url: string, body: Record<string, string>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body).toString()
  })
  const json = (await res.json()) as T & { error?: string; error_description?: string }
  if (!res.ok || json.error) {
    console.error('[auth] OAuth error', res.status, JSON.stringify(json))
    log.error(`Microsoft OAuth ${res.status}: ${json.error || ''} ${json.error_description || ''}`.trim())
    throw new Error(json.error_description || json.error || `HTTP ${res.status}`)
  }
  return json
}

export async function requestDeviceCode(clientId: string): Promise<DeviceCodeInfo> {
  if (!clientId) throw new Error('Falta el Client ID de Microsoft. Configúralo en Ajustes → Cuentas.')
  return postForm<DeviceCodeInfo>(DEVICE_CODE_URL, { client_id: clientId, scope: SCOPE })
}

interface MsTokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
}

export async function waitForMicrosoftToken(
  clientId: string,
  device: DeviceCodeInfo,
  onStatus: (status: string) => void,
  signal?: AbortSignal
): Promise<MsTokenResponse> {
  const deadline = Date.now() + device.expires_in * 1000
  let interval = Math.max(2, device.interval || 5)

  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error('Inicio de sesión cancelado')
    await new Promise((resolve) => setTimeout(resolve, interval * 1000))
    if (signal?.aborted) throw new Error('Inicio de sesión cancelado')

    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: clientId,
        device_code: device.device_code
      }).toString()
    })
    const json = (await res.json()) as MsTokenResponse & { error?: string }
    if (res.ok && json.access_token) return json
    if (json.error === 'authorization_pending') {
      onStatus('Esperando a que autorices en el navegador…')
      continue
    }
    if (json.error === 'slow_down') {
      interval += 5
      continue
    }
    if (json.error === 'expired_token') throw new Error('El código expiró. Inténtalo de nuevo.')
    if (json.error === 'authorization_declined') throw new Error('Autorización rechazada en Microsoft.')
    throw new Error(json.error || 'Error desconocido al iniciar sesión')
  }
  throw new Error('Tiempo agotado esperando la autorización de Microsoft')
}

interface XblResponse {
  Token: string
  DisplayClaims: { xui: { uhs: string; xid?: string }[] }
}

async function xboxLive(msAccessToken: string, ticket = 'd'): Promise<XblResponse> {
  return httpJson<XblResponse>('https://user.auth.xboxlive.com/user/authenticate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: {
        AuthMethod: 'RPS',
        SiteName: 'user.auth.xboxlive.com',
        RpsTicket: ticket ? `${ticket}=${msAccessToken}` : msAccessToken
      },
      RelyingParty: 'http://auth.xboxlive.com',
      TokenType: 'JWT'
    })
  })
}

async function xboxLiveWithFallback(
  msAccessToken: string,
  flow: 'legacy' | 'v2'
): Promise<XblResponse> {
  const tickets = flow === 'legacy' ? ['', 't', 'd'] : ['d']
  let lastError: unknown
  for (const ticket of tickets) {
    try {
      return await xboxLive(msAccessToken, ticket)
    } catch (error) {
      lastError = error
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Xbox Live rechazó la sesión')
}

async function xsts(xblToken: string): Promise<XblResponse> {
  const res = await fetch('https://xsts.auth.xboxlive.com/xsts/authorize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Properties: { SandboxId: 'RETAIL', UserTokens: [xblToken] },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT'
    })
  })
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { XErr?: number }
    const messages: Record<number, string> = {
      2148916233: 'Esta cuenta de Microsoft no tiene un perfil de Xbox. Crea uno en xbox.com y reintenta.',
      2148916235: 'Xbox Live no está disponible en tu país o región.',
      2148916236: 'Necesitas verificar tu edad en tu cuenta de Microsoft.',
      2148916237: 'Necesitas verificar tu edad en tu cuenta de Microsoft.',
      2148916238: 'Es una cuenta infantil: un adulto debe añadirla a su grupo familiar de Microsoft.'
    }
    throw new Error(messages[data.XErr || 0] || `Error de Xbox Live (código ${data.XErr || res.status})`)
  }
  return (await res.json()) as XblResponse
}

interface McLoginResponse {
  access_token: string
  expires_in: number
}

interface McProfile {
  id: string
  name: string
  skins?: { id: string; state: string; url: string; variant: string }[]
}

export async function loginWithMicrosoft(
  msAccessToken: string,
  msRefreshToken: string,
  msExpiresIn: number,
  meta: { clientId?: string; flow?: 'legacy' | 'v2' } = {}
): Promise<Account> {
  const flow = meta.flow || 'v2'
  // El cliente público del launcher oficial usa t=<token>; las apps Azure usan d=<token>
  const xbl = await xboxLiveWithFallback(msAccessToken, flow)
  const xblToken = xbl.Token
  const x = await xsts(xblToken)
  const uhs = x.DisplayClaims.xui[0]?.uhs
  const xuid = x.DisplayClaims.xui[0]?.xid

  const mc = await httpJson<McLoginResponse>('https://api.minecraftservices.com/authentication/login_with_xbox', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identityToken: `XBL3.0 x=${uhs};${x.Token}` })
  })

  const profileRes = await fetch('https://api.minecraftservices.com/minecraft/profile', {
    headers: { Authorization: `Bearer ${mc.access_token}` }
  })
  if (profileRes.status === 404) {
    throw new Error('Esta cuenta no tiene Minecraft Java. Cómpralo en minecraft.net o usa otra cuenta.')
  }
  if (!profileRes.ok) throw new Error(`No se pudo leer el perfil de Minecraft (HTTP ${profileRes.status})`)
  const profile = (await profileRes.json()) as McProfile

  return {
    id: profile.id,
    name: profile.name,
    uuid: profile.id,
    type: 'microsoft',
    accessToken: mc.access_token,
    refreshToken: msRefreshToken,
    expiresAt: Date.now() + Math.max(0, (mc.expires_in || msExpiresIn) * 1000) - 60_000,
    addedAt: Date.now(),
    xuid,
    msaClientId: meta.clientId,
    msaFlow: flow
  } as Account
}

export async function refreshMicrosoft(clientId: string, account: Account): Promise<Account> {
  if (!account.refreshToken) throw new Error('La sesión no tiene refresh token; vuelve a iniciar sesión')

  if (account.msaFlow === 'legacy' || account.msaClientId === DEFAULT_MSA_CLIENT_ID) {
    const data = await refreshMsaLegacy(
      account.refreshToken,
      account.msaClientId || DEFAULT_MSA_CLIENT_ID
    )
    return loginWithMicrosoft(
      data.access_token,
      data.refresh_token || account.refreshToken,
      data.expires_in,
      { clientId: account.msaClientId || DEFAULT_MSA_CLIENT_ID, flow: 'legacy' }
    )
  }

  const data = await postForm<MsTokenResponse>(TOKEN_URL, {
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: account.refreshToken,
    scope: SCOPE
  })
  const fresh = await loginWithMicrosoft(data.access_token, data.refresh_token || account.refreshToken, data.expires_in)
  return { ...fresh, addedAt: account.addedAt }
}

export function offlineUuid(name: string): string {
  const hash = createHash('md5').update(`OfflinePlayer:${name}`, 'utf8').digest()
  hash[6] = (hash[6] & 0x0f) | 0x30
  hash[8] = (hash[8] & 0x3f) | 0x80
  const hex = hash.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function createOfflineAccount(name: string): Account {
  const clean = name.trim()
  if (!/^[A-Za-z0-9_]{3,16}$/.test(clean)) {
    throw new Error('El nombre debe tener de 3 a 16 caracteres (letras, números o _)')
  }
  const uuid = offlineUuid(clean)
  return {
    id: uuid,
    name: clean,
    uuid,
    type: 'offline',
    addedAt: Date.now()
  }
}
