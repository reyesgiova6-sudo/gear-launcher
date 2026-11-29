import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Logo } from './Logo'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * Evita la pantalla en blanco: si React falla, muestra una salida de recuperación.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ui] error de render:', error, info.componentStack)
  }

  private details = (): string => {
    const error = this.state.error
    return [
      `GEAR ${window.gear ? 'renderer' : 'sin preload'}`,
      error?.message || 'Error desconocido',
      error?.stack || ''
    ].join('\n')
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children

    return (
      <div className="grid h-screen w-screen place-items-center overflow-hidden bg-[#07070c] p-6 text-white">
        <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-white/[0.04] p-7">
          <div className="flex items-center gap-3">
            <Logo size={40} />
            <div>
              <p className="text-sm font-bold tracking-[0.2em] text-white/70">GEAR</p>
              <p className="text-[11px] text-white/35">Algo falló al dibujar la interfaz</p>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-white/60">
            Tus instancias, mods y mundos están a salvo. Puedes recargar la ventana; si vuelve a
            pasar, abre los logs y comparte el detalle.
          </p>

          <pre className="mt-4 max-h-40 overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 text-[11px] leading-relaxed text-rose-200/80">
            {this.state.error.message}
          </pre>

          <div className="mt-5 flex flex-wrap gap-2">
            <button onClick={() => window.location.reload()} className="btn btn-primary px-4 py-2 text-xs">
              Recargar
            </button>
            <button onClick={() => void window.gear?.app.openLogs()} className="btn btn-ghost px-4 py-2 text-xs">
              Abrir logs
            </button>
            <button
              onClick={() => void navigator.clipboard?.writeText(this.details())}
              className="btn btn-ghost px-4 py-2 text-xs"
            >
              Copiar detalle
            </button>
          </div>
        </div>
      </div>
    )
  }
}
