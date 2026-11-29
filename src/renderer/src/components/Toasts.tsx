import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { cn } from '../lib/utils'

const STYLES = {
  info: { icon: Info, ring: 'border-white/10', color: 'text-sky-300', bg: 'bg-sky-400/10' },
  success: {
    icon: CheckCircle2,
    ring: 'border-emerald-400/25',
    color: 'text-emerald-300',
    bg: 'bg-emerald-400/10'
  },
  error: { icon: AlertTriangle, ring: 'border-rose-400/25', color: 'text-rose-300', bg: 'bg-rose-400/10' }
}

export function Toasts() {
  const { toasts, dismissToast } = useApp()

  return (
    <div className="pointer-events-none fixed right-4 top-14 z-[60] flex w-[360px] flex-col gap-2">
      {toasts.map((item) => {
        const style = STYLES[item.type]
        const Icon = style.icon
        return (
          <div
            key={item.id}
            className={cn(
              'pointer-events-auto flex animate-fade-up items-start gap-3 rounded-xl border bg-[#0e0e18]/95 p-3.5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl',
              style.ring
            )}
          >
            <div className={cn('mt-0.5 rounded-lg p-1.5', style.bg, style.color)}>
              <Icon size={15} />
            </div>
            <p className="flex-1 pt-0.5 text-[12.5px] leading-snug text-white/80">{item.message}</p>
            <button
              onClick={() => dismissToast(item.id)}
              className="rounded p-1 text-white/25 transition hover:bg-white/10 hover:text-white/70"
            >
              <X size={13} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
