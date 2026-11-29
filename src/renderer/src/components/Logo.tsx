import { Cog } from 'lucide-react'
import { cn } from '../lib/utils'

export function Logo({ size = 26, className }: { size?: number; className?: string }) {
  return (
    <div
      className={cn(
        'relative grid shrink-0 place-items-center rounded-[9px] text-white',
        'bg-gradient-to-br from-[var(--accent)] to-cyan-400',
        'shadow-[0_0_26px_-6px_var(--accent)]',
        className
      )}
      style={{ width: size, height: size }}
    >
      <Cog size={Math.round(size * 0.66)} strokeWidth={2.3} />
      <div className="pointer-events-none absolute inset-0 rounded-[9px] ring-1 ring-inset ring-white/25" />
    </div>
  )
}
