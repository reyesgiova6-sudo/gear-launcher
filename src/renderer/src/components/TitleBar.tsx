import { Minus, Square, X } from 'lucide-react'
import { Logo } from './Logo'

export function TitleBar() {
  return (
    <header className="drag relative z-30 flex h-11 shrink-0 items-center justify-between pl-4 pr-2.5">
      <div className="flex items-center gap-2.5">
        <Logo size={22} />
        <div className="flex items-baseline gap-1.5">
          <span className="text-[13px] font-bold tracking-[0.18em] text-white/90">GEAR</span>
          <span className="text-[10px] font-medium uppercase tracking-[0.2em] text-white/25">
            launcher
          </span>
        </div>
      </div>

      <div className="no-drag flex items-center gap-0.5">
        <button className="titlebar-btn" onClick={() => window.gear.app.minimize()} title="Minimizar">
          <Minus size={15} />
        </button>
        <button className="titlebar-btn" onClick={() => window.gear.app.maximize()} title="Maximizar">
          <Square size={11} />
        </button>
        <button
          className="titlebar-btn titlebar-close"
          onClick={() => window.gear.app.close()}
          title="Cerrar"
        >
          <X size={15} />
        </button>
      </div>
    </header>
  )
}
