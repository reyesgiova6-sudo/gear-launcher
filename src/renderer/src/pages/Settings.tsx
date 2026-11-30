import { useEffect, useState, type ReactNode } from 'react'
import {
  Check,
  Coffee,
  Download,
  FolderOpen,
  HardDrive,
  Image,
  Info,
  Loader2,
  Palette,
  RefreshCw,
  Cpu,
  ShieldCheck,
  ArrowRight
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { useUpdate } from '../state/UpdateContext'
import { Toggle } from '../components/Toggle'
import { Modal } from '../components/Modal'
import { cn, errorText, formatBytes } from '../lib/utils'
import type { JavaInfo, PlayBehavior, StorageInfo, StorageProbe } from '../../../shared/types'
import type { AppMetrics } from '../../../shared/api'

const ACCENTS = ['#8b5cf6', '#22d3ee', '#34d399', '#f59e0b', '#f472b6', '#60a5fa', '#fb7185', '#a3e635']

const PLAY_BEHAVIORS: { value: PlayBehavior; label: string; hint: string }[] = [
  { value: 'tray', label: 'Cerrar a bandeja', hint: 'Libera la RAM de Chromium mientras juegas' },
  { value: 'minimize', label: 'Minimizar', hint: 'Oculta la ventana pero sigue en memoria' },
  { value: 'keep', label: 'Mantener abierto', hint: 'No toca la ventana al arrancar el juego' },
  {
    value: 'quit',
    label: 'Cerrar GEAR del todo',
    hint: 'Máxima RAM: cierra GEAR; Minecraft sigue abierto'
  }
]

export function SettingsPage() {
  const { config, updateSettings, refresh, toast, backgroundUrl, game, progress, appVersion } =
    useApp()
  const {
    info: updateInfo,
    checking: updateChecking,
    check: checkUpdate,
    openModal: openUpdateModal
  } = useUpdate()
  const settings = config?.settings
  const [javas, setJavas] = useState<JavaInfo[]>([])
  const [javaLoading, setJavaLoading] = useState(true)
  const [downloading, setDownloading] = useState<number | null>(null)
  const [jvmArgs, setJvmArgs] = useState(settings?.jvmArgs || '')
  const [customCss, setCustomCss] = useState(settings?.customCss || '')
  const [appInfo, setAppInfo] = useState<{ version: string; electron: string; dataRoot: string } | null>(
    null
  )
  const [ram, setRam] = useState(settings?.defaultRamMb || 4096)
  const [storage, setStorage] = useState<StorageInfo | null>(null)
  const [storageChoice, setStorageChoice] = useState<StorageProbe | null>(null)
  const [moving, setMoving] = useState(false)
  const [metrics, setMetrics] = useState<AppMetrics | null>(null)
  const [discordId, setDiscordId] = useState(settings?.discordClientId || '')

  useEffect(() => {
    let active = true
    window.gear.app
      .metrics()
      .then((value) => {
        if (active) setMetrics(value)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!settings) return
    setJvmArgs(settings.jvmArgs)
    setCustomCss(settings.customCss)
    setRam(settings.defaultRamMb)
    setDiscordId(settings.discordClientId || '')
  }, [settings])

  const gameBusy = game.state === 'preparing' || game.state === 'launching' || game.state === 'running'
  const storageBusy = moving || gameBusy || Boolean(progress)

  const loadStorage = async (): Promise<void> => {
    try {
      setStorage(await window.gear.storage.info())
    } catch {
      /* sin permisos para statfs */
    }
  }

  useEffect(() => {
    void loadStorage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config?.settings.dataDir])

  async function chooseStorage(): Promise<void> {
    try {
      const probe = await window.gear.storage.choose()
      if (!probe) return
      if (storage && probe.path.toLowerCase() === storage.root.toLowerCase()) {
        toast('Ya estás usando esa carpeta', 'info')
        return
      }
      setStorageChoice(probe)
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function moveStorage(): Promise<void> {
    const choice = storageChoice
    if (!choice) return
    try {
      setMoving(true)
      await window.gear.storage.migrate(choice.path)
      await refresh()
      await loadStorage()
      setStorageChoice(null)
      toast('Datos movidos correctamente', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setMoving(false)
    }
  }

  const detect = async (): Promise<void> => {
    setJavaLoading(true)
    try {
      setJavas(await window.gear.java.detect())
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setJavaLoading(false)
    }
  }

  useEffect(() => {
    void detect()
    window.gear.app
      .info()
      .then((info) => setAppInfo({ version: info.version, electron: info.electron, dataRoot: info.dataRoot }))
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!settings) return <div />

  return (
    <div className="flex flex-col gap-6 pb-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Launcher</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Ajustes</h1>
        <p className="mt-1 text-xs text-white/35">Personaliza GEAR y afina el rendimiento del juego.</p>
      </div>

      <Section
        icon={Palette}
        title="Apariencia"
        description="Color, fondo y efectos de la interfaz."
      >
        <Row title="Color de acento" description="Se aplica a botones, gráficos y detalles.">
          <div className="flex items-center gap-1.5">
            {ACCENTS.map((accent) => (
              <button
                key={accent}
                onClick={() => void updateSettings({ accent })}
                className={cn(
                  'grid h-7 w-7 place-items-center rounded-full border-2 transition',
                  settings.accent.toLowerCase() === accent
                    ? 'border-white/80'
                    : 'border-transparent opacity-60 hover:opacity-100'
                )}
                style={{ backgroundColor: accent }}
              >
                {settings.accent.toLowerCase() === accent && (
                  <Check size={12} className="text-white drop-shadow" />
                )}
              </button>
            ))}
            <label className="ml-1 grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-dashed border-white/20 text-white/40 hover:border-white/50 hover:text-white">
              <input
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(settings.accent) ? settings.accent : '#8b5cf6'}
                onChange={(event) => void updateSettings({ accent: event.target.value })}
                className="sr-only"
              />
              <span className="text-[13px] leading-none">+</span>
            </label>
          </div>
        </Row>

        <Row title="Imagen de fondo" description="PNG, JPG, GIF o WebP. Se guarda localmente.">
          <div className="flex items-center gap-2">
            {backgroundUrl && (
              <img src={backgroundUrl} alt="" className="h-8 w-12 rounded-md object-cover ring-1 ring-white/15" />
            )}
            <button
              onClick={async () => {
                try {
                  await window.gear.app.pickBackground()
                  await refresh()
                  toast('Fondo actualizado', 'success')
                } catch (error) {
                  toast(errorText(error), 'error')
                }
              }}
              className="btn btn-ghost px-3 py-1.5 text-[11px]"
            >
              <Image size={13} />
              Elegir
            </button>
            {settings.background && (
              <button
                onClick={async () => {
                  await window.gear.app.clearBackground()
                  await refresh()
                }}
                className="text-[10.5px] text-white/30 transition hover:text-rose-300"
              >
                Quitar
              </button>
            )}
          </div>
        </Row>

        <Row title="Oscurecer fondo" description={`${Math.round(settings.backgroundDim * 100)}%`}>
          <input
            type="range"
            min={0}
            max={0.9}
            step={0.05}
            value={settings.backgroundDim}
            onChange={(event) => void updateSettings({ backgroundDim: Number(event.target.value) })}
            className="w-40 accent-[var(--accent)]"
          />
        </Row>

        <Row title="Efecto cristal" description="Desenfoque en paneles y tarjetas.">
          <Toggle checked={settings.glass} onChange={(glass) => void updateSettings({ glass })} />
        </Row>

        <Row title="Animaciones" description="Transiciones suaves al navegar.">
          <Toggle
            checked={settings.animations}
            onChange={(animations) => void updateSettings({ animations })}
          />
        </Row>
      </Section>

      <Section
        icon={Cpu}
        title="Rendimiento"
        description="Memoria, flags de la JVM y Java."
      >
        <Row title="RAM por defecto" description="Para instancias nuevas.">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1024}
              max={16384}
              step={512}
              value={ram}
              onChange={(event) => setRam(Number(event.target.value))}
              onMouseUp={() => void updateSettings({ defaultRamMb: ram })}
              onTouchEnd={() => void updateSettings({ defaultRamMb: ram })}
              onBlur={() => void updateSettings({ defaultRamMb: ram })}
              className="w-40 accent-[var(--accent)]"
            />
            <span className="w-14 text-right text-[11px] font-semibold text-white/60">
              {(ram / 1024).toFixed(ram % 1024 ? 1 : 0)} GB
            </span>
          </div>
        </Row>

        <Row
          title="Flags de Aikar"
          description="GC G1 afinado para Minecraft. Recomendado."
        >
          <Toggle
            checked={settings.aikarFlags}
            onChange={(aikarFlags) => void updateSettings({ aikarFlags })}
          />
        </Row>

        <Row title="Argumentos JVM" description="Se añaden a todas las instancias.">
          <input
            value={jvmArgs}
            onChange={(event) => setJvmArgs(event.target.value)}
            onBlur={() => void updateSettings({ jvmArgs })}
            placeholder="-Dfile.encoding=UTF-8"
            className="input w-[320px] font-mono text-[11px]"
          />
        </Row>

        <div className="rounded-xl border border-white/[0.06] bg-black/20 p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coffee size={14} className="text-white/35" />
              <span className="text-[11.5px] font-semibold text-white/70">Java detectado</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button onClick={() => void detect()} className="btn btn-ghost px-2.5 py-1 text-[10.5px]">
                <RefreshCw size={12} className={javaLoading ? 'animate-spin' : ''} />
                Detectar
              </button>
              <button
                onClick={async () => {
                  try {
                    const info = await window.gear.app.pickJava()
                    if (info) {
                      await refresh()
                      await detect()
                      toast(`Java ${info.major} seleccionado`, 'success')
                    }
                  } catch (error) {
                    toast(errorText(error), 'error')
                  }
                }}
                className="btn btn-ghost px-2.5 py-1 text-[10.5px]"
              >
                <FolderOpen size={12} />
                Elegir…
              </button>
            </div>
          </div>

          {javaLoading ? (
            <p className="flex items-center gap-2 py-3 text-[11px] text-white/30">
              <Loader2 size={12} className="animate-spin" />
              Buscando instalaciones de Java…
            </p>
          ) : javas.length === 0 ? (
            <p className="py-2 text-[11px] text-white/30">
              No se encontró Java. Descarga uno abajo; Minecraft 1.21 necesita Java 21.
            </p>
          ) : (
            <div className="flex max-h-44 flex-col gap-1 overflow-y-auto">
              {javas.map((java) => {
                const selected = settings.javaPath === java.path
                return (
                  <button
                    key={java.path}
                    onClick={async () => {
                      await updateSettings({ javaPath: java.path })
                      toast(`Java ${java.major} seleccionado`, 'success')
                    }}
                    className={cn(
                      'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition',
                      selected
                        ? 'border-[var(--accent)]/40 bg-[var(--accent)]/[0.08]'
                        : 'border-transparent hover:bg-white/[0.05]'
                    )}
                  >
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[9.5px] font-bold',
                        java.major >= 17
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : 'bg-amber-400/15 text-amber-300'
                      )}
                    >
                      {java.major}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] text-white/70">
                        {java.vendor} {java.version}
                      </span>
                      <span className="block truncate text-[9.5px] text-white/25">{java.path}</span>
                    </span>
                    {selected && <Check size={12} className="text-[var(--accent)]" />}
                  </button>
                )
              })}
            </div>
          )}

          <div className="mt-2.5 flex items-center gap-2 border-t border-white/[0.06] pt-2.5">
            <span className="text-[10px] text-white/25">Descargar automáticamente:</span>
            {[8, 17, 21].map((major) => (
              <button
                key={major}
                disabled={downloading !== null}
                onClick={async () => {
                  try {
                    setDownloading(major)
                    const info = await window.gear.java.download(major)
                    if (info) await updateSettings({ javaPath: info.path })
                    await detect()
                    toast(`Java ${major} instalado`, 'success')
                  } catch (error) {
                    toast(errorText(error), 'error')
                  } finally {
                    setDownloading(null)
                  }
                }}
                className="btn btn-ghost px-2.5 py-1 text-[10.5px]"
              >
                {downloading === major ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Download size={12} />
                )}
                Java {major}
              </button>
            ))}
          </div>
        </div>
      </Section>

      <Section
        icon={HardDrive}
        title="Almacenamiento"
        description="Dónde viven las instancias, versiones, assets y Java."
      >
        <Row
          title="Carpeta actual"
          description={storage?.root || appInfo?.dataRoot || '…'}
        >
          <div className="flex items-center gap-2">
            <button
              onClick={() => void window.gear.app.openData()}
              className="btn btn-ghost px-3 py-1.5 text-[11px]"
            >
              <FolderOpen size={13} />
              Abrir
            </button>
            <button
              onClick={() => void chooseStorage()}
              disabled={storageBusy}
              className="btn btn-ghost px-3 py-1.5 text-[11px]"
            >
              <HardDrive size={13} />
              Cambiar…
            </button>
          </div>
        </Row>

        <Row
          title="Espacio en disco"
          description={
            storage && storage.totalBytes > 0
              ? `${formatBytes(storage.freeBytes)} libres de ${formatBytes(storage.totalBytes)}`
              : 'Calculando…'
          }
        >
          <span className="text-[11px] text-white/35">
            {storage && storage.totalBytes > 0
              ? `${Math.round((1 - storage.freeBytes / storage.totalBytes) * 100)}% usado`
              : ''}
          </span>
        </Row>

        <p className="py-3 text-[10.5px] leading-relaxed text-white/30">
          Si te quedas sin espacio, elige otra unidad. GEAR moverá instancias, versiones, librerías,
          assets y Java; la configuración y los logs se quedan en tu perfil. Necesitas espacio libre
          en la unidad de destino y no debe haber una partida abierta.
        </p>
      </Section>

      <Section
        icon={ShieldCheck}
        title="Cuentas y launcher"
        description="Sesión de Microsoft y comportamiento al jugar."
      >
        <Row title="Al jugar" description="Qué hace el launcher cuando Minecraft arranca.">
          <div className="flex flex-wrap gap-1.5">
            {PLAY_BEHAVIORS.map((option) => (
              <button
                key={option.value}
                title={option.hint}
                onClick={() =>
                  void updateSettings({
                    playBehavior: option.value,
                    closeOnPlay: option.value === 'minimize'
                  })
                }
                className={cn(
                  'btn px-3 py-1.5 text-[11px]',
                  settings.playBehavior === option.value ? 'btn-primary' : 'btn-ghost'
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Row>

        {settings.playBehavior === 'tray' && (
          <p className="pb-3 text-[10.5px] leading-relaxed text-white/30">
            GEAR cierra la ventana al entrar al juego y queda en la bandeja del sistema. Eso libera
            la memoria de Chromium; al cerrar Minecraft la ventana vuelve sola. También puedes
            abrirla con el icono de la bandeja.
          </p>
        )}

        {settings.playBehavior === 'quit' && (
          <p className="pb-3 text-[10.5px] leading-relaxed text-amber-200/60">
            Máxima RAM: GEAR se cierra por completo al arrancar Minecraft, que sigue abierto por su
            cuenta. No podrás detener el juego desde GEAR, ver sus logs ni volverá solo al salir;
            tendrás que abrir GEAR de nuevo. Úsalo solo si necesitas liberar memoria.
          </p>
        )}

        <Row title="Mostrar snapshots" description="Incluye versiones de desarrollo en la lista.">
          <Toggle
            checked={settings.showSnapshots}
            onChange={(showSnapshots) => void updateSettings({ showSnapshots })}
          />
        </Row>

        <Row
          title="Discord Rich Presence"
          description="Muestra la instancia y el tiempo jugado en tu perfil de Discord."
        >
          <Toggle
            checked={settings.discordRpc}
            onChange={(discordRpc) => void updateSettings({ discordRpc })}
          />
        </Row>

        {settings.discordRpc && (
          <div className="pb-3">
            <label className="label">Application ID de Discord</label>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                value={discordId}
                onChange={(event) => setDiscordId(event.target.value)}
                placeholder="123456789012345678"
                maxLength={40}
              />
              <button
                onClick={async () => {
                  await updateSettings({ discordClientId: discordId.trim() })
                  toast('Discord Rich Presence actualizado', 'success')
                }}
                className="btn btn-ghost px-3 py-1.5 text-[11px]"
              >
                Guardar
              </button>
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-white/25">
              Crea una aplicación en Discord Developer Portal, copia el Application ID y pégalo aquí.
              No necesitas bot ni permisos.
            </p>
          </div>
        )}
      </Section>

      <Section
        icon={HardDrive}
        title="Avanzado"
        description="CSS propio y mantenimiento."
      >
        <div>
          <label className="label">CSS personalizado</label>
          <textarea
            value={customCss}
            onChange={(event) => setCustomCss(event.target.value)}
            spellCheck={false}
            rows={5}
            placeholder="/* Ejemplo: .glass { border-radius: 8px; } */"
            className="input resize-y font-mono text-[11px] leading-relaxed"
          />
          <div className="mt-2 flex justify-end">
            <button
              onClick={async () => {
                await updateSettings({ customCss })
                toast('CSS aplicado', 'success')
              }}
              className="btn btn-ghost px-3 py-1.5 text-[11px]"
            >
              Aplicar CSS
            </button>
          </div>
        </div>

        <Row title="Diagnóstico" description="ZIP con logs, versión y configuración sin tokens.">
          <button
            onClick={async () => {
              try {
                const file = await window.gear.app.diagnostics()
                if (file) toast(`Diagnóstico guardado en ${file}`, 'success')
              } catch (error) {
                toast(errorText(error), 'error')
              }
            }}
            className="btn btn-ghost px-3 py-1.5 text-[11px]"
          >
            <Download size={12} />
            Exportar
          </button>
        </Row>

        <Row title="Restablecer ajustes" description="Vuelve a la apariencia y valores originales.">
          <button
            onClick={async () => {
              await updateSettings({
                accent: '#8b5cf6',
                background: '',
                backgroundDim: 0.55,
                glass: true,
                animations: true,
                javaPath: '',
                defaultRamMb: 4096,
                jvmArgs: '',
                aikarFlags: true,
                showSnapshots: false,
                closeOnPlay: false,
                playBehavior: 'tray',
                discordRpc: false,
                discordClientId: '',
                customCss: ''
              })
              await refresh()
              toast('Ajustes restablecidos', 'success')
            }}
            className="btn btn-ghost px-3 py-1.5 text-[11px]"
          >
            Restablecer
          </button>
        </Row>
      </Section>

      <section className="glass flex flex-col gap-3 p-5">
        <div className="flex items-center gap-2 text-white/55">
          <Info size={15} />
          <h2 className="text-[12.5px] font-semibold">Acerca de GEAR</h2>
        </div>
        <div className="grid gap-2 text-[11px] text-white/35 sm:grid-cols-3">
          <p>
            Versión launcher: <span className="text-white/60">{appVersion}</span>
          </p>
          <p>
            Electron: <span className="text-white/60">{appInfo?.electron || '—'}</span>
          </p>
          <button
            onClick={() =>
              void window.gear.app
                .metrics()
                .then(setMetrics)
                .catch(() => undefined)
            }
            title="Actualizar medición"
            className="text-left transition hover:text-white/60"
          >
            RAM ahora:{' '}
            <span className="text-white/60">
              {metrics ? `${metrics.workingSetMb} MB · ${metrics.processes} procesos` : 'midiendo…'}
            </span>
          </button>
        </div>
        <p className="text-[10px] leading-relaxed text-white/25">
          Con «Cerrar a bandeja» el launcher libera unos 100 MB (de ~360 a ~260 MB) mientras juegas:
          desaparece el proceso de la interfaz. Pulsa la RAM para volver a medir.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
          <div>
            <p className="text-[11.5px] font-medium text-white/70">Actualizaciones automáticas</p>
            <p className="mt-0.5 text-[10px] text-white/30">
              Se descargan y aplican sin desinstalar. Versión actual: v{appVersion}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {updateInfo && (
              <button
                onClick={openUpdateModal}
                className="btn btn-primary px-3 py-1.5 text-[10.5px]"
              >
                Actualizar a {updateInfo.version}
              </button>
            )}
            <button
              onClick={async () => {
                const found = await checkUpdate()
                if (found) openUpdateModal()
                else toast('No hay actualizaciones disponibles ahora mismo', 'info')
              }}
              disabled={updateChecking}
              className="btn btn-ghost px-3 py-1.5 text-[10.5px]"
            >
              <RefreshCw size={12} className={updateChecking ? 'animate-spin' : ''} />
              Buscar actualizaciones
            </button>
          </div>
        </div>

        <p className="text-[10.5px] leading-relaxed text-white/25">
          GEAR no está afiliado a Mojang Studios ni a Microsoft. Minecraft es una marca de Mojang.
          Los mods y recursos pertenecen a sus autores y se descargan desde Modrinth respetando sus
          licencias.
        </p>
        <div className="flex gap-2">
          <button
            onClick={() => void window.gear.app.openExternal('https://modrinth.com')}
            className="btn btn-ghost px-3 py-1.5 text-[10.5px]"
          >
            Modrinth
          </button>
          <button
            onClick={() => void window.gear.app.openExternal('https://www.minecraft.net')}
            className="btn btn-ghost px-3 py-1.5 text-[10.5px]"
          >
            Minecraft
          </button>
        </div>
      </section>

      <Modal
        open={Boolean(storageChoice)}
        onClose={() => {
          if (!moving) setStorageChoice(null)
        }}
        size="md"
        title="Mover datos de GEAR"
        subtitle="Instancias, versiones, assets y Java"
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-xl border border-white/[0.07] bg-black/20 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/30">Desde</p>
            <p className="mt-1 break-all font-mono text-[11px] text-white/60">{storage?.root}</p>
            <div className="my-3 flex items-center gap-2 text-white/25">
              <ArrowRight size={14} />
              <div className="h-px flex-1 bg-white/[0.08]" />
            </div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-white/30">Hacia</p>
            <p className="mt-1 break-all font-mono text-[11px] text-white/85">{storageChoice?.path}</p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-white/[0.07] px-3.5 py-2.5 text-[11px]">
            <span className="text-white/40">Espacio libre en el destino</span>
            <span className="font-semibold text-white/70">
              {formatBytes(storageChoice?.freeBytes || 0)}
            </span>
          </div>

          <p className="rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-3.5 py-2.5 text-[10.5px] leading-relaxed text-amber-100/60">
            No cierres GEAR ni apagues el equipo mientras se mueven los datos. Si el destino está en
            otra unidad, puede tardar varios minutos. Los archivos originales se borran al terminar.
          </p>

          <div className="flex justify-end gap-2">
            <button
              onClick={() => setStorageChoice(null)}
              disabled={moving}
              className="btn btn-ghost px-4 py-2 text-xs"
            >
              Cancelar
            </button>
            <button
              onClick={() => void moveStorage()}
              disabled={moving}
              className="btn btn-primary px-4 py-2 text-xs"
            >
              {moving ? <Loader2 size={14} className="animate-spin" /> : <HardDrive size={14} />}
              {moving ? 'Moviendo…' : 'Mover datos'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function Section({
  icon: Icon,
  title,
  description,
  children
}: {
  icon: typeof Palette
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="glass p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-white/[0.06]">
          <Icon size={15} className="text-[var(--accent)]" />
        </div>
        <div>
          <h2 className="text-[13px] font-semibold text-white/85">{title}</h2>
          {description && <p className="text-[10.5px] text-white/30">{description}</p>}
        </div>
      </div>
      <div className="flex flex-col divide-y divide-white/[0.05]">{children}</div>
    </section>
  )
}

function Row({
  title,
  description,
  children
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-6 py-3">
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-white/75">{title}</p>
        {description && <p className="mt-0.5 text-[10.5px] text-white/30">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
