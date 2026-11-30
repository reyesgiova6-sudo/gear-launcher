import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import type {
  Account,
  AppConfig,
  ContentType,
  GameStatus,
  Instance,
  ProgressEvent,
  Settings
} from '../../../shared/types'
import { errorText } from '../lib/utils'

export type Page = 'home' | 'instances' | 'store' | 'account' | 'skins' | 'console' | 'settings'

export interface ToastItem {
  id: number
  message: string
  type: 'info' | 'success' | 'error'
}

interface AppContextValue {
  config: AppConfig | null
  instances: Instance[]
  activeAccount: Account | undefined
  game: GameStatus
  progress: ProgressEvent | null
  backgroundUrl: string
  appVersion: string
  page: Page
  focusInstanceId: string | undefined
  focusType: ContentType | undefined
  toasts: ToastItem[]
  navigate: (page: Page, options?: { instanceId?: string; contentType?: ContentType }) => void
  toast: (message: string, type?: ToastItem['type']) => void
  dismissToast: (id: number) => void
  refresh: () => Promise<void>
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  play: (instanceId: string) => Promise<void>
  stop: () => Promise<void>
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }): ReactElement {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [game, setGame] = useState<GameStatus>({ state: 'idle' })
  const [progress, setProgress] = useState<ProgressEvent | null>(null)
  const [backgroundUrl, setBackgroundUrl] = useState('')
  const [appVersion, setAppVersion] = useState('0.2.0')
  const [page, setPage] = useState<Page>('home')
  const [focusInstanceId, setFocusInstanceId] = useState<string | undefined>(undefined)
  const [focusType, setFocusType] = useState<ContentType | undefined>(undefined)
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const gameRef = useRef(game)
  gameRef.current = game
  const toastId = useRef(0)
  const progressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = ++toastId.current
    setToasts((current) => [...current.slice(-3), { id, message, type }])
    setTimeout(() => setToasts((current) => current.filter((item) => item.id !== id)), 5200)
  }, [])

  const refresh = useCallback(async () => {
    try {
      const next = await window.gear.config.get()
      setConfig(next)
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }, [toast])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    window.gear.app
      .info()
      .then((info) => setAppVersion(info.version))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (progressTimer.current) clearTimeout(progressTimer.current)
    if (!config?.settings.background) {
      setBackgroundUrl('')
      return
    }
    let active = true
    window.gear.app
      .background()
      .then((url) => {
        if (active) setBackgroundUrl(url)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [config?.settings.background])

  useEffect(() => {
    const accent = config?.settings.accent || '#8b5cf6'
    const root = document.documentElement
    root.style.setProperty('--accent', accent)
    const hex = accent.replace('#', '')
    const r = parseInt(hex.slice(0, 2), 16) || 139
    const g = parseInt(hex.slice(2, 4), 16) || 92
    const b = parseInt(hex.slice(4, 6), 16) || 246
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    root.style.setProperty('--accent-contrast', luminance > 0.65 ? '#0b0b12' : '#ffffff')
  }, [config?.settings.accent])

  useEffect(() => {
    document.body.classList.toggle('no-anim', Boolean(config && !config.settings.animations))
    document.body.classList.toggle('no-glass', Boolean(config && !config.settings.glass))
  }, [config?.settings.animations, config?.settings.glass])

  useEffect(() => {
    const offStatus = window.gear.on.gameStatus((status) => {
      setGame(status)
      if (status.state === 'exited' && status.exitCode && status.exitCode !== 0) {
        toast(`Minecraft terminó con código ${status.exitCode}. Revisa la consola.`, 'error')
      }
    })

    const offProgress = window.gear.on.progress((event) => {
      setProgress(event)
      if (progressTimer.current) clearTimeout(progressTimer.current)
      if (event.done) {
        if (event.error) toast(event.error, 'error')
        progressTimer.current = setTimeout(
          () => setProgress(null),
          event.error ? 2600 : 900
        )
      }
    })

    const offAuthError = window.gear.on.authError(() => undefined)

    window.gear.game
      .status()
      .then(setGame)
      .catch(() => undefined)

    return () => {
      offStatus()
      offProgress()
      offAuthError()
    }
  }, [toast])

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    const settings = await window.gear.config.settings(patch)
    setConfig((current) => (current ? { ...current, settings } : current))
  }, [])

  const navigate = useCallback(
    (next: Page, options?: { instanceId?: string; contentType?: ContentType }) => {
      setPage(next)
      setFocusInstanceId(options?.instanceId)
      setFocusType(options?.contentType)
    },
    []
  )

  const play = useCallback(
    async (instanceId: string) => {
      const state = gameRef.current.state
      if (state === 'preparing' || state === 'launching' || state === 'running') {
        if (gameRef.current.instanceId === instanceId) {
          await window.gear.game.stop()
        } else {
          toast('Ya hay una partida en ejecución. Deténla antes de abrir otra instancia.', 'error')
        }
        return
      }
      try {
        await window.gear.game.launch(instanceId)
      } catch (error) {
        toast(errorText(error), 'error')
      }
    },
    [toast]
  )

  const stop = useCallback(async () => {
    await window.gear.game.stop()
  }, [])

  const activeAccount = useMemo(
    () => config?.accounts.find((account) => account.id === config.activeAccountId),
    [config]
  )

  const value: AppContextValue = {
    config,
    instances: config?.instances || [],
    activeAccount,
    game,
    progress,
    backgroundUrl,
    appVersion,
    page,
    focusInstanceId,
    focusType,
    toasts,
    navigate,
    toast,
    dismissToast,
    refresh,
    updateSettings,
    play,
    stop
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp debe usarse dentro de AppProvider')
  return context
}
