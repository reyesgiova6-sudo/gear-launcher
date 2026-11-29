import type { LaunchLogLine } from '../../shared/types'

type Listener = (line: LaunchLogLine) => void

class LogBus {
  private lines: LaunchLogLine[] = []
  private listeners = new Set<Listener>()

  push(text: string, source: 'launcher' | 'game' = 'launcher'): void {
    const line: LaunchLogLine = { time: Date.now(), source, text }
    this.lines.push(line)
    if (this.lines.length > 4000) this.lines.splice(0, this.lines.length - 4000)
    for (const listener of this.listeners) listener(line)
  }

  history(): LaunchLogLine[] {
    return [...this.lines]
  }

  clear(): void {
    this.lines = []
  }

  on(listener: Listener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
}

export const logBus = new LogBus()

export const log = {
  info: (message: string): void => logBus.push(message, 'launcher'),
  warn: (message: string): void => logBus.push(`⚠ ${message}`, 'launcher'),
  error: (message: string): void => logBus.push(`✖ ${message}`, 'launcher'),
  game: (message: string): void => logBus.push(message, 'game')
}
