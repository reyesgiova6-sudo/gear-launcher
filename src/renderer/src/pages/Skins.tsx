import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import {
  Download,
  Image as ImageIcon,
  Loader2,
  LogIn,
  Palette,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Shirt,
  Trash2,
  Upload,
  UserRound
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Skin3D, type SkinAnimation, type SkinViewerHandle } from '../components/Skin3D'
import { SkinEditor } from '../components/SkinEditor'
import { Avatar } from '../components/Sidebar'
import { Modal } from '../components/Modal'
import { cn, errorText } from '../lib/utils'
import type { LocalSkin, SkinData } from '../../../shared/types'

export function SkinsPage(): ReactElement {
  const { activeAccount, toast, navigate } = useApp()
  const [data, setData] = useState<SkinData | null>(null)
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [variant, setVariant] = useState<'classic' | 'slim'>('classic')
  const [outerLayer, setOuterLayer] = useState(true)
  const [showCape, setShowCape] = useState(true)
  const [animation, setAnimation] = useState<SkinAnimation>('idle')
  const [autoRotate, setAutoRotate] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [library, setLibrary] = useState<LocalSkin[]>([])
  const [editorOpen, setEditorOpen] = useState(false)
  const [applyingLibrary, setApplyingLibrary] = useState<string | null>(null)
  const [savingCurrent, setSavingCurrent] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const viewer = useRef<SkinViewerHandle>(null)

  const accountId = activeAccount?.id

  const loadLibrary = async (): Promise<void> => {
    try {
      setLibrary(await window.gear.skin.library())
    } catch {
      /* biblioteca vacía */
    }
  }

  useEffect(() => {
    void loadLibrary()
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    window.gear.skin
      .load(accountId)
      .then((result) => {
        if (!active) return
        setData(result)
        setVariant(result.slim ? 'slim' : 'classic')
      })
      .catch((error) => toast(errorText(error), 'error'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [accountId, toast])

  async function handleFile(file: File): Promise<void> {
    if (!activeAccount) {
      toast('Inicia sesión para subir una skin', 'error')
      return
    }
    if (!file.name.toLowerCase().endsWith('.png') && file.type !== 'image/png') {
      toast('La skin debe ser un archivo PNG', 'error')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      toast('El archivo pesa demasiado (máximo 2 MB)', 'error')
      return
    }

    const bitmap = await createImageBitmap(file).catch(() => null)
    if (!bitmap) {
      toast('No se pudo leer la imagen', 'error')
      return
    }
    const { width, height } = bitmap
    bitmap.close()
    if (width !== 64 || height !== 64) {
      toast(`La skin debe medir 64x64 px (tu archivo es ${width}x${height})`, 'error')
      return
    }

    try {
      setUploading(true)
      const bytes = new Uint8Array(await file.arrayBuffer())
      const result = await window.gear.skin.upload(activeAccount.id, bytes, variant)
      setData(result)
      if (activeAccount.type === 'offline') {
        toast('Skin guardada como vista previa local (las cuentas offline no la aplican)', 'info')
      } else {
        toast('Skin actualizada en tu cuenta de Minecraft', 'success')
      }
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setUploading(false)
    }
  }

  async function resetSkin(): Promise<void> {
    if (!activeAccount) return
    try {
      setUploading(true)
      const result = await window.gear.skin.reset(activeAccount.id)
      setData(result)
      setConfirmReset(false)
      toast('Skin restablecida', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setUploading(false)
    }
  }

  async function downloadSkin(): Promise<void> {
    if (!activeAccount) return
    try {
      const path = await window.gear.skin.save(activeAccount.id)
      if (path) toast('Skin guardada en tu equipo', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function applyLibrary(skin: LocalSkin): Promise<void> {
    if (!activeAccount) {
      toast('Inicia sesión para aplicar una skin', 'error')
      return
    }
    try {
      setApplyingLibrary(skin.id)
      const result = await window.gear.skin.applyFromLibrary(activeAccount.id, skin.id)
      setData(result)
      setVariant(result.slim ? 'slim' : 'classic')
      toast(
        activeAccount.type === 'offline'
          ? 'Skin aplicada como vista previa local'
          : `Skin «${skin.name}» aplicada en Minecraft`,
        'success'
      )
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setApplyingLibrary(null)
    }
  }

  async function deleteLibrarySkin(skin: LocalSkin): Promise<void> {
    try {
      await window.gear.skin.deleteFromLibrary(skin.id)
      await loadLibrary()
      toast('Skin eliminada de la biblioteca', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function saveEditor(bytes: Uint8Array, slim: boolean, name: string): Promise<void> {
    try {
      const saved = await window.gear.skin.saveToLibrary(name, bytes, slim)
      await loadLibrary()
      setEditorOpen(false)
      toast(`«${saved.name}» guardada en tu biblioteca`, 'success')
      if (activeAccount) {
        try {
          const result = await window.gear.skin.applyFromLibrary(activeAccount.id, saved.id)
          setData(result)
          setVariant(result.slim ? 'slim' : 'classic')
          toast(
            activeAccount.type === 'offline'
              ? 'Skin guardada como vista previa local'
              : 'Skin aplicada en Minecraft',
            'success'
          )
        } catch (error) {
          toast(errorText(error), 'error')
        }
      }
    } catch (error) {
      toast(errorText(error), 'error')
      throw error
    }
  }

  async function saveCurrent(): Promise<void> {
    if (!activeAccount) return
    try {
      setSavingCurrent(true)
      const saved = await window.gear.skin.saveCurrentToLibrary(
        activeAccount.id,
        `${activeAccount.name} · skin`
      )
      await loadLibrary()
      toast(`«${saved.name}» guardada en tu biblioteca`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setSavingCurrent(false)
    }
  }

  const skinUrl = data?.skin || ''

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Perfil</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Skins</h1>
          <p className="mt-1 text-xs text-white/35">
            Vista 3D, capas y subida directa a tu cuenta de Minecraft.
          </p>
        </div>
        {activeAccount ? (
          <span className="chip border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200/80">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            {activeAccount.name}
          </span>
        ) : (
          <button onClick={() => navigate('account')} className="btn btn-ghost px-3 py-2 text-xs">
            <LogIn size={14} />
            Iniciar sesión
          </button>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <section
          className="relative h-[560px] overflow-hidden rounded-3xl border border-white/[0.08]"
          style={{
            background:
              'radial-gradient(120% 100% at 50% 0%, rgba(139,92,246,0.18) 0%, rgba(15,15,25,0.9) 60%, #0b0b13 100%)'
          }}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={(event) => {
            if (event.currentTarget.contains(event.relatedTarget as Node)) return
            setDragging(false)
          }}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            const file = event.dataTransfer.files?.[0]
            if (file) void handleFile(file)
          }}
        >
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-4">
            <div className="pointer-events-auto flex items-center gap-2">
              <span className="chip">
                <Shirt size={11} />
                Vista 3D
              </span>
              {data && (
                <span className="chip text-[var(--accent)]">
                  {data.slim ? 'Slim' : 'Clásico'}
                </span>
              )}
            </div>
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={() => setAutoRotate((current) => !current)}
                className={cn(
                  'rounded-lg border p-2 transition',
                  autoRotate
                    ? 'border-[var(--accent)]/40 bg-[var(--accent)]/15 text-[var(--accent)]'
                    : 'border-white/10 bg-white/5 text-white/50 hover:text-white'
                )}
                title={autoRotate ? 'Pausar rotación' : 'Rotación automática'}
              >
                {autoRotate ? <Pause size={14} /> : <Play size={14} />}
              </button>
              <button
                onClick={() => viewer.current?.resetCamera()}
                className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/50 transition hover:bg-white/10 hover:text-white"
                title="Centrar cámara"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {loading || !skinUrl ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 size={26} className="animate-spin text-[var(--accent)]" />
            </div>
          ) : (
            <Skin3D
              ref={viewer}
              skin={skinUrl}
              cape={showCape ? data?.cape : null}
              slim={variant === 'slim'}
              outerLayer={outerLayer}
              animation={animation}
              autoRotate={autoRotate}
            />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-2xl border border-white/10 bg-[#0a0a12]/80 p-1.5 backdrop-blur-xl">
              <ControlButton active={animation === 'idle'} onClick={() => setAnimation('idle')}>
                Quieto
              </ControlButton>
              <ControlButton active={animation === 'walk'} onClick={() => setAnimation('walk')}>
                Caminar
              </ControlButton>
              <ControlButton active={animation === 'run'} onClick={() => setAnimation('run')}>
                Correr
              </ControlButton>
              <span className="mx-1 h-5 w-px bg-white/10" />
              <ControlButton active={outerLayer} onClick={() => setOuterLayer((value) => !value)}>
                Capa exterior
              </ControlButton>
              <ControlButton
                active={showCape && Boolean(data?.cape)}
                onClick={() => setShowCape((value) => !value)}
                disabled={!data?.cape}
                title={data?.cape ? 'Mostrar capa' : 'Esta cuenta no tiene capa'}
              >
                Capa
              </ControlButton>
            </div>
          </div>

          <p className="pointer-events-none absolute bottom-20 right-5 max-w-[140px] text-right text-[9px] leading-relaxed text-white/20">
            Arrastra para girar
            <br />
            Rueda para acercar
          </p>

          {dragging && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 border-2 border-dashed border-[var(--accent)] bg-[#08080d]/85 backdrop-blur-sm">
              <div className="grid h-16 w-16 place-items-center rounded-2xl bg-[var(--accent)]/15 text-[var(--accent)]">
                <Upload size={28} />
              </div>
              <p className="text-sm font-semibold text-white">Suelta tu skin aquí</p>
              <p className="text-[11px] text-white/40">PNG de 64x64 px</p>
            </div>
          )}

          {uploading && !dragging && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#08080d]/75 backdrop-blur-sm">
              <Loader2 size={26} className="animate-spin text-[var(--accent)]" />
              <p className="text-xs text-white/60">Aplicando skin…</p>
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-4">
          <div className="glass p-4">
            <div className="flex items-center gap-3">
              {activeAccount ? (
                <Avatar account={activeAccount} size={42} />
              ) : (
                <div className="grid h-[42px] w-[42px] place-items-center rounded-lg border border-dashed border-white/15 text-white/25">
                  <UserRound size={18} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-white/85">
                  {activeAccount?.name || 'Sin cuenta'}
                </p>
                <p className="text-[10.5px] text-white/35">
                  {activeAccount
                    ? activeAccount.type === 'microsoft'
                      ? 'Microsoft · Skin oficial'
                      : 'Offline · Vista previa local'
                    : 'Inicia sesión para subir skins'}
                </p>
              </div>
              <button
                onClick={() => navigate('account')}
                className="text-[10.5px] font-semibold text-[var(--accent)] hover:underline"
              >
                Cuenta
              </button>
            </div>

            {activeAccount?.type === 'offline' && (
              <p className="mt-3 rounded-lg border border-amber-400/15 bg-amber-400/[0.05] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-100/60">
                Con una cuenta offline la skin solo se ve aquí. No se aplica en el juego ni en
                servidores.
              </p>
            )}
          </div>

          <div className="glass p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[12.5px] font-semibold text-white/80">Subir skin</h2>
              <span className="text-[10px] text-white/25">PNG 64×64</span>
            </div>

            <div className="mb-3 grid grid-cols-2 gap-1.5">
              {(['classic', 'slim'] as const).map((option) => (
                <button
                  key={option}
                  onClick={() => setVariant(option)}
                  className={cn(
                    'rounded-lg border px-2 py-2 text-[11px] font-semibold transition',
                    variant === option
                      ? 'border-[var(--accent)]/50 bg-[var(--accent)]/12 text-white'
                      : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:text-white/70'
                  )}
                >
                  {option === 'classic' ? 'Brazos clásicos' : 'Brazos slim'}
                </button>
              ))}
            </div>

            <button
              onClick={() => fileInput.current?.click()}
              disabled={uploading || !activeAccount}
              className="btn btn-primary w-full py-2.5 text-xs"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              Elegir archivo PNG
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/png,.png"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void handleFile(file)
                event.target.value = ''
              }}
            />
            <p className="mt-2.5 text-center text-[10px] leading-relaxed text-white/25">
              También puedes arrastrar el PNG y soltarlo sobre el visor. Máximo 2 MB.
            </p>
          </div>

          <div className="glass flex flex-col gap-2 p-4">
            <button
              onClick={() => setEditorOpen(true)}
              className="btn btn-primary w-full py-2.5 text-[11.5px]"
            >
              <Palette size={14} />
              Crear skin
            </button>
            <button
              onClick={() => void saveCurrent()}
              disabled={!activeAccount || savingCurrent || !data}
              className="btn btn-ghost w-full py-2 text-[11.5px]"
            >
              {savingCurrent ? <Loader2 size={13} className="animate-spin" /> : <Plus size={14} />}
              Guardar la actual en biblioteca
            </button>
          </div>

          {data && (
            <div className="glass flex items-center gap-3 p-3">
              <div className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-[repeating-conic-gradient(#1a1a24_0%_25%,#101018_0%_50%)] bg-[length:12px_12px]">
                <img
                  src={data.skin}
                  alt="Skin"
                  className="h-full w-full object-contain [image-rendering:pixelated]"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-white/70">
                  {data.source === 'mojang'
                    ? 'Skin oficial'
                    : data.source === 'local'
                      ? 'Vista previa local'
                      : 'Skin por defecto'}
                </p>
                <p className="text-[10px] text-white/30">
                  {data.name || 'Steve'} · {data.slim ? 'Slim' : 'Clásica'}
                </p>
              </div>
              <button
                onClick={() => void downloadSkin()}
                className="rounded-lg p-2 text-white/40 transition hover:bg-white/10 hover:text-white"
                title="Descargar skin"
              >
                <Download size={14} />
              </button>
            </div>
          )}

          <div className="glass flex flex-col gap-2 p-4">
            <button
              onClick={() => void downloadSkin()}
              disabled={!activeAccount || !data}
              className="btn btn-ghost w-full py-2 text-[11.5px]"
            >
              <Download size={14} />
              Descargar skin actual
            </button>
            <button
              onClick={() => setConfirmReset(true)}
              disabled={!activeAccount || uploading}
              className="btn btn-ghost w-full py-2 text-[11.5px] !text-rose-300/70 hover:!bg-rose-500/10 hover:!text-rose-300"
            >
              <Trash2 size={14} />
              Restablecer skin
            </button>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[10px] leading-relaxed text-white/25">
            <p className="mb-1 flex items-center gap-1.5 text-white/40">
              <ImageIcon size={11} /> Consejos
            </p>
            Usa PNG de 64×64. La capa exterior admite transparencia; la capa base debe estar
            completa. Mojang puede tardar unos segundos en mostrar el cambio en el juego.
          </div>
        </aside>
      </div>

      <section className="glass p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-[13px] font-semibold text-white/80">Mi biblioteca de skins</h2>
            <p className="text-[10.5px] text-white/30">
              {library.length === 0
                ? 'Crea una skin o guarda la que ya usas.'
                : `${library.length} skin${library.length === 1 ? '' : 's'} guardada${library.length === 1 ? '' : 's'} · pulsa para aplicar`}
            </p>
          </div>
          <button
            onClick={() => setEditorOpen(true)}
            className="btn btn-ghost px-3 py-1.5 text-[11px]"
          >
            <Plus size={13} />
            Crear
          </button>
        </div>

        {library.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 py-8 text-center">
            <Palette size={22} className="text-[var(--accent)]/70" />
            <p className="text-[11.5px] text-white/45">Todavía no tienes skins guardadas.</p>
            <button
              onClick={() => setEditorOpen(true)}
              className="btn btn-primary mt-1 px-4 py-2 text-[11px]"
            >
              <Palette size={13} />
              Crear mi primera skin
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {library.map((skin) => (
              <div
                key={skin.id}
                className="group relative overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.03] transition hover:border-[var(--accent)]/40"
              >
                <button
                  onClick={() => void applyLibrary(skin)}
                  disabled={applyingLibrary !== null}
                  className="block w-full p-2 text-left"
                >
                  <div className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#1a1a24_0%_25%,#101018_0%_50%)] bg-[length:14px_14px]">
                    <img
                      src={skin.dataUrl}
                      alt={skin.name}
                      className="h-full w-full object-contain [image-rendering:pixelated]"
                    />
                  </div>
                  <p className="mt-2 truncate text-[11px] font-semibold text-white/75">{skin.name}</p>
                  <p className="text-[9.5px] text-white/30">
                    {skin.slim ? 'Slim' : 'Clásica'} ·{' '}
                    {new Date(skin.createdAt).toLocaleDateString()}
                  </p>
                </button>
                <button
                  onClick={(event) => {
                    event.stopPropagation()
                    void deleteLibrarySkin(skin)
                  }}
                  className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1 text-white/40 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                  title="Eliminar de la biblioteca"
                >
                  <Trash2 size={12} />
                </button>
                {applyingLibrary === skin.id && (
                  <div className="absolute inset-0 grid place-items-center bg-black/60">
                    <Loader2 size={18} className="animate-spin text-[var(--accent)]" />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <SkinEditor
        open={editorOpen}
        initial={data?.skin}
        initialSlim={data?.slim}
        accountName={activeAccount?.name}
        onClose={() => setEditorOpen(false)}
        onSave={saveEditor}
      />

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        size="md"
        title="Restablecer skin"
        subtitle="Se quitará la skin actual de tu cuenta"
      >
        <p className="text-sm leading-relaxed text-white/60">
          Minecraft volverá a mostrarte con la skin por defecto de Steve o Alex. Podrás subir otra
          cuando quieras.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button onClick={() => setConfirmReset(false)} className="btn btn-ghost px-4 py-2 text-xs">
            Cancelar
          </button>
          <button
            onClick={() => void resetSkin()}
            disabled={uploading}
            className="btn btn-danger px-4 py-2 text-xs"
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            Restablecer
          </button>
        </div>
      </Modal>
    </div>
  )
}

function ControlButton({
  active,
  disabled,
  onClick,
  children,
  title
}: {
  active: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
  title?: string
}): ReactElement {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'rounded-lg px-2.5 py-1.5 text-[10px] font-semibold transition',
        active
          ? 'bg-[var(--accent)]/20 text-[var(--accent)]'
          : 'text-white/40 hover:bg-white/5 hover:text-white/75',
        disabled && 'cursor-not-allowed opacity-30 hover:bg-transparent'
      )}
    >
      {children}
    </button>
  )
}
