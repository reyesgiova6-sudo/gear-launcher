import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Loader2, Square, Terminal, Trash2 } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { cn } from '../lib/utils'
import type { LaunchLogLine } from '../../../shared/types'

export function ConsolePage() {
  const { game, stop } = useApp()
  const [logs, setLogs] = useState<LaunchLogLine[]>([])
  const [filter, setFilter] = useState('')
  const [autoScroll, setAutoScroll] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const off = window.gear.on.log((line) => {
      setLogs((current) => [...current.slice(-2999), line])
    })
    window.gear.logs
      .get()
      .then((history) => setLogs((current) => (current.length > 0 ? current : history)))
      .catch(() => undefined)
    return off
  }, [])

  useEffect(() => {
    if (autoScroll && scroller.current) {
      scroller.current.scrollTop = scroller.current.scrollHeight
    }
  }, [logs, autoScroll])

  const visible = filter
    ? logs.filter((line) => line.text.toLowerCase().includes(filter.toLowerCase()))
    : logs

  const running = game.state === 'running' || game.state === 'launching' || game.state === 'preparing'

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Depuración</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Consola</h1>
          <p className="mt-1 text-xs text-white/35">
            Salida del launcher y de Minecraft en tiempo real.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'chip',
              running
                ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300'
                : 'text-white/40'
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                running ? 'animate-pulse bg-emerald-400' : 'bg-white/25'
              )}
            />
            {game.state === 'preparing'
              ? 'Preparando'
              : game.state === 'launching'
                ? 'Iniciando'
                : game.state === 'running'
                  ? 'En partida'
                  : 'Detenido'}
          </span>
          {running && (
            <button onClick={() => void stop()} className="btn btn-ghost px-3 py-1.5 text-[11px]">
              <Square size={12} fill="currentColor" />
              Detener
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filtrar líneas…"
            className="input py-2 text-[11.5px]"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-1.5 text-[10.5px] text-white/35">
          <input
            type="checkbox"
            checked={autoScroll}
            onChange={(event) => setAutoScroll(event.target.checked)}
            className="accent-[var(--accent)]"
          />
          Auto-scroll
        </label>
        <button
          onClick={() => void window.gear.app.openLogs()}
          className="btn btn-ghost px-2.5 py-1.5 text-[11px]"
        >
          <FolderOpen size={13} />
          Logs
        </button>
        <button
          onClick={async () => {
            await window.gear.logs.clear()
            setLogs([])
          }}
          className="btn btn-ghost px-2.5 py-1.5 text-[11px]"
        >
          <Trash2 size={13} />
          Limpiar
        </button>
      </div>

      <div className="glass flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-2 border-b border-white/[0.06] px-3 py-2">
          <Terminal size={12} className="text-white/25" />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-white/25">
            gear · salida
          </span>
          <span className="ml-auto text-[10px] text-white/20">{visible.length} líneas</span>
        </div>
        <div
          ref={scroller}
          className="min-h-[320px] flex-1 overflow-y-auto bg-black/25 p-3 font-mono text-[10.5px] leading-relaxed"
        >
          {visible.length === 0 && (
            <p className="flex items-center gap-2 py-8 text-white/20">
              {running ? (
                <>
                  <Loader2 size={12} className="animate-spin" />
                  Esperando salida del juego…
                </>
              ) : (
                'Sin registros todavía. Pulsa Jugar para ver la salida de Minecraft.'
              )}
            </p>
          )}
          {visible.map((line, index) => {
            const isWarning = line.text.startsWith('⚠') || line.text.startsWith('✖')
            return (
              <div key={`${line.time}-${index}`} className="flex gap-2.5">
                <span className="shrink-0 select-none text-white/15">
                  {new Date(line.time).toLocaleTimeString('es-ES', { hour12: false })}
                </span>
                <span
                  className={cn(
                    'whitespace-pre-wrap break-all',
                    isWarning
                      ? line.text.startsWith('✖')
                        ? 'text-rose-300/80'
                        : 'text-amber-200/70'
                      : line.source === 'game'
                        ? 'text-white/55'
                        : 'text-white/35'
                  )}
                >
                  {line.text}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
