import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import type { UpdateInfo } from '../../../shared/types'
import { errorText } from '../lib/utils'

interface UpdateContextValue {
  info: UpdateInfo | null
  checking: boolean
  installing: boolean
  percent: number | null
  error: string | null
  dismissed: boolean
  modalOpen: boolean
  check: (silent?: boolean) => Promise<boolean>
  install: () => Promise<void>
  dismiss: () => void
  openModal: () => void
  closeModal: () => void
}

const UpdateContext = createContext<UpdateContextValue | null>(null)

export function UpdateProvider({ children }: { children: ReactNode }): ReactElement {
  const [info, setInfo] = useState<UpdateInfo | null>(null)
  const [checking, setChecking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [percent, setPercent] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)

  const check = useCallback(async (silent = false): Promise<boolean> => {
    setChecking(true)
    setError(null)
    try {
      const result = await window.gear.update.check()
      setInfo(result)
      setDismissed(false)
      return Boolean(result)
    } catch (caught) {
      if (!silent) setError(errorText(caught))
      return false
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => void check(true), 5000)
    return () => clearTimeout(timer)
  }, [check])

  useEffect(() => {
    const off = window.gear.on.progress((event) => {
      if (!event.id.startsWith('update-')) return
      if (event.done) {
        if (!event.error) setPercent(100)
        return
      }
      if (event.total > 0) setPercent(Math.min(100, (event.current / event.total) * 100))
    })
    return off
  }, [])

  const install = useCallback(async (): Promise<void> => {
    setInstalling(true)
    setError(null)
    setPercent(0)
    try {
      await window.gear.update.install()
      setPercent(100)
    } catch (caught) {
      setError(errorText(caught))
      setInstalling(false)
    }
  }, [])

  const value: UpdateContextValue = {
    info,
    checking,
    installing,
    percent,
    error,
    dismissed,
    modalOpen,
    check,
    install,
    dismiss: () => setDismissed(true),
    openModal: () => setModalOpen(true),
    closeModal: () => setModalOpen(false)
  }

  return <UpdateContext.Provider value={value}>{children}</UpdateContext.Provider>
}

export function useUpdate(): UpdateContextValue {
  const context = useContext(UpdateContext)
  if (!context) throw new Error('useUpdate debe usarse dentro de UpdateProvider')
  return context
}
