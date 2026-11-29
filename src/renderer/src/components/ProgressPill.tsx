import { Loader2 } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { formatBytes } from '../lib/utils'

export function ProgressPill() {
  const { progress } = useApp()
  if (!progress) return null

  const percent =
    progress.total > 0 ? Math.max(2, Math.min(100, (progress.current / progress.total) * 100)) : null

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[70] w-[350px] animate-fade-up">
      <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0c0c15]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
        <div className="flex items-center gap-3 px-4 py-3.5">
          <Loader2 size={18} className="shrink-0 animate-spin text-[var(--accent)]" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-white/85">{progress.label}</p>
            <p className="truncate text-[10.5px] text-white/35">
              {progress.detail || 'Trabajando…'}
              {progress.total > 0
                ? progress.unit === 'bytes'
                  ? ` · ${formatBytes(progress.current)} / ${formatBytes(progress.total)}`
                  : ` · ${progress.current}/${progress.total}`
                : ''}
            </p>
          </div>
          {percent !== null && (
            <span className="text-[11px] font-semibold tabular-nums text-white/50">
              {Math.round(percent)}%
            </span>
          )}
        </div>
        <div className="h-[3px] w-full bg-white/[0.06]">
          {percent !== null ? (
            <div
              className="h-full rounded-r-full bg-gradient-to-r from-[var(--accent)] to-cyan-400 transition-all duration-300"
              style={{ width: `${percent}%` }}
            />
          ) : (
            <div className="shimmer h-full w-full" />
          )}
        </div>
      </div>
    </div>
  )
}
