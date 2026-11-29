import { useCallback, useState } from 'react'

export function cn(...values: (string | false | null | undefined)[]): string {
  return values.filter(Boolean).join(' ')
}

export function errorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message
      .replace(/^Error invoking remote method '[^']+':\s*/, '')
      .replace(/^Error:\s*/, '')
  }
  return String(error).replace(/^Error:\s*/, '')
}

export function formatPlaytime(ms: number): string {
  if (!ms || ms < 60_000) return '0 min'
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours < 24) return rest ? `${hours} h ${rest} min` : `${hours} h`
  const days = Math.floor(hours / 24)
  return `${days} d ${hours % 24} h`
}

export function formatNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

export function timeAgo(iso?: string | number): string {
  if (!iso) return 'nunca'
  const stamp = typeof iso === 'number' ? iso : Date.parse(iso)
  if (!stamp || Number.isNaN(stamp)) return 'nunca'
  const diff = Date.now() - stamp
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return 'ahora mismo'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 30) return `hace ${days} d`
  const months = Math.floor(days / 30)
  if (months < 12) return `hace ${months} meses`
  return `hace ${Math.floor(months / 12)} años`
}

export function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return 'Buenas noches'
  if (hour < 12) return 'Buenos días'
  if (hour < 20) return 'Buenas tardes'
  return 'Buenas noches'
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / Math.pow(1024, index)
  return `${value.toFixed(index >= 3 ? 2 : 0)} ${units[index]}`
}

export function usePersistentState<T>(
  key: string,
  initial: T
): [T, (value: T | ((current: T) => T)) => void] {
  const [state, setState] = useStateWithStorage(key, initial)
  return [state, setState]
}

function useStateWithStorage<T>(
  key: string,
  initial: T
): [T, (value: T | ((current: T) => T)) => void] {
  const [state, setState] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })

  const update = useCallback(
    (value: T | ((current: T) => T)) => {
      setState((current) => {
        const next = typeof value === 'function' ? (value as (current: T) => T)(current) : value
        try {
          localStorage.setItem(key, JSON.stringify(next))
        } catch {
          /* ignore quota */
        }
        return next
      })
    },
    [key]
  )

  return [state, update]
}
