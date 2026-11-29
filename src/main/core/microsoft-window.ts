import { BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { buildMsaAuthorizeUrl, DEFAULT_MSA_CLIENT_ID, MSA_REDIRECT_URI } from './auth'

const CHROME_VERSION = '140.0.0.0'

const activeWindows = new Set<BrowserWindow>()

export function cancelMicrosoftLogin(): void {
  for (const win of [...activeWindows]) {
    if (!win.isDestroyed()) win.destroy()
  }
  activeWindows.clear()
}

function userAgent(): string {
  if (process.platform === 'darwin') {
    return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Safari/537.36`
  }
  if (process.platform === 'linux') {
    return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Safari/537.36`
  }
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Safari/537.36`
}

export function microsoftUserAgent(): string {
  return userAgent()
}

/**
 * Abre la ventana oficial de Microsoft. El usuario elige su cuenta, autoriza y
 * la ventana se cierra automáticamente al recibir el redirect con el código.
 */
export function openMicrosoftLogin(
  parent: BrowserWindow | null,
  clientId: string = DEFAULT_MSA_CLIENT_ID,
  options: { partition?: string; timeoutMs?: number } = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    const partition = options.partition || `gear-msa-${randomUUID()}`
    const windows = new Set<BrowserWindow>()
    let settled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    let main: BrowserWindow | null = null

    const finish = (error?: Error, code?: string): void => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      for (const win of [...windows]) {
        if (!win.isDestroyed()) win.destroy()
      }
      for (const win of windows) activeWindows.delete(win)
      windows.clear()
      if (error) reject(error)
      else resolve(code || '')
    }

    const checkUrl = (url: string): boolean => {
      if (!url.startsWith(MSA_REDIRECT_URI)) return false
      try {
        const parsed = new URL(url)
        const code = parsed.searchParams.get('code')
        const error = parsed.searchParams.get('error')
        const description = parsed.searchParams.get('error_description')
        if (code) {
          finish(undefined, code)
        } else if (error === 'access_denied') {
          finish(new Error('Inicio de sesión cancelado'))
        } else {
          finish(new Error(description || error || 'Microsoft no devolvió un código de acceso'))
        }
      } catch {
        finish(new Error('Respuesta de Microsoft no válida'))
      }
      return true
    }

    const attach = (win: BrowserWindow): void => {
      windows.add(win)
      activeWindows.add(win)
      win.webContents.setUserAgent(userAgent())
      win.webContents.on('will-redirect', (event, url) => {
        if (url.startsWith(MSA_REDIRECT_URI)) {
          event.preventDefault()
          checkUrl(url)
        }
      })
      win.webContents.on('will-navigate', (event, url) => {
        if (url.startsWith(MSA_REDIRECT_URI)) {
          event.preventDefault()
          checkUrl(url)
        }
      })
      win.webContents.on('did-navigate', (_event, url) => {
        checkUrl(url)
      })
      win.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
        if (isMainFrame && code !== -3) {
          finish(new Error(`No se pudo abrir Microsoft: ${description || code}`))
        }
      })
      win.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https:\/\//i.test(url)) {
          return {
            action: 'allow',
            overrideBrowserWindowOptions: {
              parent: parent || undefined,
              modal: false,
              width: 480,
              height: 640,
              autoHideMenuBar: true,
              webPreferences: {
                partition,
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true
              }
            }
          }
        }
        return { action: 'deny' }
      })
      win.webContents.on('did-create-window', (child) => attach(child))
      win.on('closed', () => {
        windows.delete(win)
        activeWindows.delete(win)
        if (win === main) finish(new Error('Inicio de sesión cancelado'))
      })
    }

    main = new BrowserWindow({
      parent: parent || undefined,
      modal: Boolean(parent),
      width: 520,
      height: 720,
      minWidth: 400,
      minHeight: 520,
      show: false,
      title: 'Iniciar sesión con Microsoft',
      backgroundColor: '#ffffff',
      autoHideMenuBar: true,
      webPreferences: {
        partition,
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false
      }
    })

    attach(main)
    main.once('ready-to-show', () => {
      main?.show()
      main?.focus()
    })
    timer = setTimeout(
      () => finish(new Error('Tiempo de espera agotado. Cierra la ventana e inténtalo de nuevo.')),
      options.timeoutMs || 5 * 60 * 1000
    )
    void main.loadURL(buildMsaAuthorizeUrl(clientId))
  })
}
