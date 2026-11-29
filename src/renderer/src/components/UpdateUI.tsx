import { Download, ExternalLink, Loader2, Sparkles, X } from 'lucide-react'
import { useUpdate } from '../state/UpdateContext'
import { Modal } from './Modal'
import { formatBytes } from '../lib/utils'

export function UpdateUI(): React.JSX.Element | null {
  const {
    info,
    dismissed,
    modalOpen,
    installing,
    percent,
    error,
    install,
    dismiss,
    openModal,
    closeModal,
    checking
  } = useUpdate()

  if (!info) return null

  return (
    <>
      {!dismissed && !modalOpen && (
        <div className="fixed bottom-4 left-[248px] z-40 w-[370px] animate-fade-up overflow-hidden rounded-2xl border border-[var(--accent)]/25 bg-[#0d0d18]/95 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.95)] backdrop-blur-2xl">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--accent)]/60 to-transparent" />
          <div className="flex items-start gap-3 p-4">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--accent)]/15 text-[var(--accent)]">
              <Sparkles size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] font-bold text-white">
                Nueva versión {info.version}
              </p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-white/40">
                Actualiza GEAR sin desinstalar ni perder tus instancias.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button onClick={openModal} className="btn btn-primary px-3 py-1.5 text-[11px]" data-action="update-open">
                  Ver novedades
                </button>
                <button onClick={dismiss} className="text-[10.5px] text-white/30 hover:text-white/70">
                  Ahora no
                </button>
              </div>
            </div>
            <button
              onClick={dismiss}
              className="rounded-lg p-1 text-white/25 transition hover:bg-white/10 hover:text-white/70"
            >
              <X size={13} />
            </button>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => {
          if (!installing) closeModal()
        }}
        size="md"
        title={`Actualizar a GEAR ${info.version}`}
        subtitle="Actualización automática, sin desinstalar"
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-2.5">
            <span className="text-[11px] text-white/40">Tamaño de la actualización</span>
            <span className="text-[11px] font-semibold text-white/70">
              {info.size ? formatBytes(info.size) : 'app.asar'}
            </span>
          </div>

          {info.notes && (
            <div className="max-h-56 overflow-y-auto rounded-xl border border-white/[0.07] bg-black/20 p-3.5">
              <p className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-white/55">
                {info.notes}
              </p>
            </div>
          )}

          {installing ? (
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--accent)]/20 bg-[var(--accent)]/[0.06] p-3.5">
              <div className="flex items-center gap-2 text-[11.5px] text-white/70">
                <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
                {percent !== null && percent < 100
                  ? `Descargando… ${Math.round(percent)}%`
                  : 'Reiniciando GEAR para aplicar la actualización…'}
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-cyan-400 transition-all"
                  style={{ width: `${percent ?? 0}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={closeModal} className="btn btn-ghost px-4 py-2 text-xs">
                Más tarde
              </button>
              <button
                onClick={() => void window.gear.update.openRelease(info.version)}
                className="btn btn-ghost px-3 py-2 text-[11px]"
              >
                <ExternalLink size={13} />
                GitHub
              </button>
              <button onClick={() => void install()} className="btn btn-primary px-4 py-2 text-xs">
                <Download size={14} />
                Actualizar y reiniciar
              </button>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-3 py-2 text-[10.5px] text-rose-200/80">
              {error}
            </p>
          )}

          {checking && <p className="text-center text-[10px] text-white/25">Comprobando…</p>}
        </div>
      </Modal>
    </>
  )
}
