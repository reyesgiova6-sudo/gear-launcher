import { useEffect, useRef, useState } from 'react'
import {
  Boxes,
  Check,
  FolderOpen,
  Loader2,
  Play,
  Plus,
  Settings2,
  Trash2,
  Package,
  RefreshCw
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Modal } from '../components/Modal'
import { Combobox } from '../components/Combobox'
import { Toggle } from '../components/Toggle'
import {
  LOADER_COLOR,
  LOADER_LABEL,
  type Instance,
  type LoaderType,
  type LoaderVersion,
  type ModFile,
  type VersionSummary
} from '../../../shared/types'
import { cn, errorText, formatBytes, formatPlaytime, timeAgo } from '../lib/utils'

const LOADERS: LoaderType[] = ['vanilla', 'fabric', 'quilt', 'forge', 'neoforge']
const EMOJIS = ['⚡', '🔥', '🌌', '🗿', '🐉', '🛡️', '💎', '🌿', '👑', '🧪', '⛏️', '🏹']
const COLORS = ['#8b5cf6', '#22d3ee', '#f472b6', '#34d399', '#f59e0b', '#60a5fa', '#fb7185']

export function InstancesPage() {
  const { instances, refresh, toast, play, game, focusInstanceId } = useApp()
  const [versions, setVersions] = useState<VersionSummary[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Instance | null>(null)
  const [modsFor, setModsFor] = useState<Instance | null>(null)
  const [deleting, setDeleting] = useState<Instance | null>(null)
  const handledFocus = useRef<string | undefined>(undefined)

  useEffect(() => {
    window.gear.versions
      .list(false)
      .then(setVersions)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!focusInstanceId || handledFocus.current === focusInstanceId) return
    const target = instances.find((instance) => instance.id === focusInstanceId)
    if (target) {
      handledFocus.current = focusInstanceId
      setEditing(target)
    }
  }, [focusInstanceId, instances])

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Biblioteca</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Instancias</h1>
          <p className="mt-1 text-xs text-white/35">
            Cada instancia tiene sus propios mods, mundos y ajustes.
          </p>
        </div>
        <button onClick={() => setFormOpen(true)} className="btn btn-primary px-3.5 py-2 text-xs"
          data-action="new-instance"
        >
          <Plus size={15} />
          Nueva instancia
        </button>
      </div>

      {instances.length === 0 ? (
        <div className="glass flex flex-col items-center justify-center py-20 text-center">
          <div className="mb-4 grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/[0.04]">
            <Boxes size={28} className="text-[var(--accent)]" />
          </div>
          <h3 className="text-base font-semibold text-white">Aún no hay instancias</h3>
          <p className="mt-1 max-w-sm text-xs text-white/35">
            Crea una con la versión de Minecraft y el loader que prefieras. Los archivos de cada
            instancia se guardan por separado.
          </p>
          <button onClick={() => setFormOpen(true)} className="btn btn-primary mt-5 px-4 py-2.5 text-xs">
            <Plus size={15} />
            Crear instancia
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {instances.map((instance) => {
            const isRunning =
              game.instanceId === instance.id &&
              (game.state === 'running' || game.state === 'launching' || game.state === 'preparing')
            return (
              <article
                key={instance.id}
                className="glass card-hover group relative overflow-hidden"
                style={{ borderColor: `${instance.color}22` }}
              >
                <div
                  className="relative h-[84px] px-4 py-3"
                  style={{
                    background: `radial-gradient(120% 180% at 100% 0%, ${instance.color}45 0%, transparent 65%), linear-gradient(100deg, rgba(255,255,255,0.04), transparent)`
                  }}
                >
                  <span className="absolute -top-2 right-3 select-none text-[56px] leading-none drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)]">
                    {instance.emoji}
                  </span>
                  <span
                    className="chip border-transparent"
                    style={{
                      backgroundColor: `${LOADER_COLOR[instance.loader.type]}22`,
                      color: LOADER_COLOR[instance.loader.type]
                    }}
                  >
                    {LOADER_LABEL[instance.loader.type]}
                    {instance.loader.version ? ` ${instance.loader.version}` : ''}
                  </span>
                  <p className="mt-2 text-[11px] font-medium text-white/45">
                    Minecraft {instance.mcVersion}
                  </p>
                </div>

                <div className="px-4 pb-3 pt-1">
                  <h3 className="truncate pr-2 text-[15px] font-bold text-white">{instance.name}</h3>
                  <p className="mt-0.5 text-[10.5px] text-white/35">
                    {formatPlaytime(instance.playtimeMs)} · {timeAgo(instance.lastPlayedAt)}
                  </p>

                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      onClick={() => void play(instance.id)}
                      className={cn(
                        'btn flex-1 py-2 text-[11.5px]',
                        isRunning ? 'btn-ghost' : 'btn-primary'
                      )}
                    >
                      {isRunning && game.state !== 'running' ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Play size={12} fill="currentColor" />
                      )}
                      {isRunning ? 'Detener' : 'Jugar'}
                    </button>
                    <button
                      onClick={() => setModsFor(instance)}
                      title="Mods instalados"
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/55 transition hover:bg-white/10 hover:text-white"
                    >
                      <Package size={14} />
                    </button>
                    <button
                      onClick={() => void window.gear.instances.open(instance.id)}
                      title="Abrir carpeta"
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/55 transition hover:bg-white/10 hover:text-white"
                    >
                      <FolderOpen size={14} />
                    </button>
                    <button
                      onClick={() => setEditing(instance)}
                      title="Editar"
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/55 transition hover:bg-white/10 hover:text-white"
                    >
                      <Settings2 size={14} />
                    </button>
                    <button
                      onClick={() => setDeleting(instance)}
                      title="Eliminar"
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-rose-300/60 transition hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}

          <button
            onClick={() => setFormOpen(true)}
            className="flex min-h-[196px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/10 text-white/30 transition hover:border-[var(--accent)]/40 hover:bg-white/[0.03] hover:text-white/60"
          >
            <Plus size={22} />
            <span className="text-xs font-medium">Nueva instancia</span>
          </button>
        </div>
      )}

      {formOpen && (
        <InstanceFormModal
          open
          versions={versions}
          onClose={() => setFormOpen(false)}
          onSaved={async (instance) => {
            setFormOpen(false)
            await refresh()
            toast(`Instancia "${instance.name}" creada`, 'success')
          }}
        />
      )}

      {editing && (
        <InstanceFormModal
          open
          instance={editing}
          versions={versions}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null)
            await refresh()
            toast('Instancia actualizada', 'success')
          }}
        />
      )}

      {modsFor && (
        <ModsModal
          instance={modsFor}
          onClose={() => setModsFor(null)}
          onBrowse={() => setModsFor(null)}
        />
      )}

      {deleting && (
        <Modal
          open
          size="md"
          onClose={() => setDeleting(null)}
          title="Eliminar instancia"
          subtitle="Esta acción no se puede deshacer"
        >
          <p className="text-sm leading-relaxed text-white/60">
            Se borrará <strong className="text-white">{deleting.name}</strong> junto con sus mods,
            texturas y mundos guardados en la carpeta de la instancia.
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn btn-ghost px-4 py-2 text-xs" onClick={() => setDeleting(null)}>
              Cancelar
            </button>
            <button
              className="btn btn-danger px-4 py-2 text-xs"
              onClick={async () => {
                const target = deleting
                setDeleting(null)
                try {
                  await window.gear.instances.remove(target.id)
                  await refresh()
                  toast(`"${target.name}" eliminada`, 'success')
                } catch (error) {
                  toast(errorText(error), 'error')
                }
              }}
            >
              <Trash2 size={14} />
              Eliminar definitivamente
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

function InstanceFormModal({
  open,
  onClose,
  versions,
  instance,
  onSaved
}: {
  open: boolean
  onClose: () => void
  versions: VersionSummary[]
  instance?: Instance
  onSaved: (instance: Instance) => void | Promise<void>
}) {
  const { config, toast } = useApp()
  const editing = Boolean(instance)
  const [name, setName] = useState(instance?.name || '')
  const [emoji, setEmoji] = useState(instance?.emoji || '⚡')
  const [color, setColor] = useState(instance?.color || COLORS[0])
  const [mcVersion, setMcVersion] = useState(instance?.mcVersion || '')
  const [loader, setLoader] = useState<LoaderType>(instance?.loader.type || 'fabric')
  const [loaderVersion, setLoaderVersion] = useState(instance?.loader.version || '')
  const [loaderOptions, setLoaderOptions] = useState<LoaderVersion[]>([])
  const [loaderLoading, setLoaderLoading] = useState(false)
  const [ram, setRam] = useState(instance?.ramMb || config?.settings.defaultRamMb || 4096)
  const [jvmArgs, setJvmArgs] = useState(instance?.jvmArgs || '')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!editing && !mcVersion && versions.length > 0) setMcVersion(versions[0].id)
  }, [versions, mcVersion, editing])

  useEffect(() => {
    if (editing) return
    if (loader === 'vanilla') {
      setLoaderOptions([])
      setLoaderVersion('')
      return
    }
    if (!mcVersion) return
    let active = true
    setLoaderLoading(true)
    setLoaderOptions([])
    window.gear.versions
      .loaders(loader, mcVersion)
      .then((list) => {
        if (!active) return
        setLoaderOptions(list)
        setLoaderVersion((current) => {
          if (list.some((option) => option.version === current)) return current
          return list.find((option) => option.stable)?.version || list[0]?.version || ''
        })
      })
      .catch((error) => {
        if (active) toast(errorText(error), 'error')
      })
      .finally(() => {
        if (active) setLoaderLoading(false)
      })
    return () => {
      active = false
    }
  }, [loader, mcVersion, editing, toast])

  async function submit(): Promise<void> {
    try {
      setBusy(true)
      if (editing && instance) {
        await window.gear.instances.update(instance.id, {
          name: name.trim() || instance.name,
          emoji,
          color,
          ramMb: ram,
          jvmArgs
        })
        await onSaved(instance)
        return
      }
      if (!mcVersion) {
        toast('Elige una versión de Minecraft', 'error')
        return
      }
      if (loader !== 'vanilla' && !loaderVersion) {
        toast('Elige una versión del loader', 'error')
        return
      }
      const created = await window.gear.instances.create({
        name: name.trim() || `${LOADER_LABEL[loader]} ${mcVersion}`,
        mcVersion,
        loader,
        loaderVersion: loader === 'vanilla' ? undefined : loaderVersion,
        ramMb: ram,
        emoji,
        color,
        jvmArgs
      })
      await onSaved(created)
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={editing ? 'Configurar instancia' : 'Nueva instancia'}
      subtitle={
        editing
          ? `${instance?.mcVersion} · ${LOADER_LABEL[instance!.loader.type]}`
          : 'Elige versión, loader y recursos'
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <label className="label">Nombre</label>
          <input
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={`Mi mundo ${mcVersion}`}
            autoFocus
          />
        </div>

        <div>
          <label className="label">Icono</label>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((option) => (
              <button
                key={option}
                onClick={() => setEmoji(option)}
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-lg border text-lg transition',
                  emoji === option
                    ? 'border-[var(--accent)]/60 bg-[var(--accent)]/15'
                    : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.07]'
                )}
              >
                {option}
              </button>
            ))}
          </div>
          <label className="label mt-3">Color</label>
          <div className="flex gap-2">
            {COLORS.map((option) => (
              <button
                key={option}
                onClick={() => setColor(option)}
                className={cn(
                  'grid h-8 w-8 place-items-center rounded-full border-2 transition',
                  color === option
                    ? 'border-white/80'
                    : 'border-transparent opacity-60 hover:opacity-100'
                )}
                style={{ backgroundColor: option }}
              >
                {color === option && <Check size={14} className="text-white drop-shadow" />}
              </button>
            ))}
          </div>
        </div>

        {!editing && (
          <>
            <div>
              <label className="label">Versión de Minecraft</label>
              <Combobox
                value={mcVersion}
                onChange={setMcVersion}
                options={versions.map((version) => ({
                  value: version.id,
                  label: version.id,
                  hint: version.type === 'release' ? '' : version.type
                }))}
                placeholder="Elige una versión"
                searchPlaceholder="1.21, 1.20.1, 1.8.9…"
              />
            </div>

            <div>
              <label className="label">Loader</label>
              <div className="grid grid-cols-5 gap-1.5">
                {LOADERS.map((option) => (
                  <button
                    key={option}
                    onClick={() => setLoader(option)}
                    className={cn(
                      'rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition',
                      loader === option
                        ? 'border-transparent text-white'
                        : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:bg-white/[0.06] hover:text-white/70'
                    )}
                    style={
                      loader === option
                        ? { backgroundColor: `${LOADER_COLOR[option]}26`, color: LOADER_COLOR[option] }
                        : undefined
                    }
                  >
                    {LOADER_LABEL[option]}
                  </button>
                ))}
              </div>
              {loader !== 'vanilla' && (
                <div className="mt-2">
                  {loaderLoading ? (
                    <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-xs text-white/35">
                      <Loader2 size={14} className="animate-spin" />
                      Buscando versiones de {LOADER_LABEL[loader]}…
                    </div>
                  ) : loaderOptions.length === 0 ? (
                    <p className="rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2.5 text-[11px] text-amber-200/80">
                      No hay versiones de {LOADER_LABEL[loader]} para {mcVersion}. Prueba otra
                      versión de Minecraft.
                    </p>
                  ) : (
                    <Combobox
                      value={loaderVersion}
                      onChange={setLoaderVersion}
                      options={loaderOptions.map((option) => ({
                        value: option.version,
                        label: option.version,
                        hint: option.stable ? 'estable' : ''
                      }))}
                      placeholder="Versión del loader"
                      searchPlaceholder="Buscar versión…"
                    />
                  )}
                </div>
              )}
            </div>
          </>
        )}

        <div>
          <div className="flex items-center justify-between">
            <label className="label mb-0">Memoria asignada</label>
            <span className="text-xs font-semibold text-white/70">
              {(ram / 1024).toFixed(ram % 1024 === 0 ? 0 : 1)} GB
            </span>
          </div>
          <input
            type="range"
            min={1024}
            max={16384}
            step={512}
            value={ram}
            onChange={(event) => setRam(Number(event.target.value))}
            className="mt-2.5 w-full accent-[var(--accent)]"
          />
          <div className="mt-1 flex justify-between text-[10px] text-white/25">
            <span>1 GB</span>
            <span>Para modpacks grandes: 6–8 GB</span>
            <span>16 GB</span>
          </div>
        </div>

        <div>
          <label className="label">Argumentos JVM extra (opcional)</label>
          <input
            className="input font-mono text-[11.5px]"
            value={jvmArgs}
            onChange={(event) => setJvmArgs(event.target.value)}
            placeholder="-XX:+UseZGC -Dfile.encoding=UTF-8"
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
          {editing && instance ? (
            <button
              onClick={() => void window.gear.instances.open(instance.id)}
              className="btn btn-ghost px-3 py-2 text-[11.5px]"
            >
              <FolderOpen size={14} />
              Abrir carpeta
            </button>
          ) : (
            <p className="text-[10.5px] text-white/25">
              Los archivos se descargan la primera vez que juegues.
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn btn-ghost px-4 py-2 text-xs">
              Cancelar
            </button>
            <button
              onClick={() => void submit()}
              disabled={busy}
              className="btn btn-primary px-4 py-2 text-xs"
            >
              {busy && <Loader2 size={14} className="animate-spin" />}
              {editing ? 'Guardar cambios' : 'Crear instancia'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

function ModsModal({
  instance,
  onClose,
  onBrowse
}: {
  instance: Instance
  onClose: () => void
  onBrowse: () => void
}) {
  const { toast, navigate } = useApp()
  const [mods, setMods] = useState<ModFile[]>([])
  const [loading, setLoading] = useState(true)

  const load = async (): Promise<void> => {
    setLoading(true)
    try {
      setMods(await window.gear.instances.mods(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id])

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Mods de ${instance.name}`}
      subtitle={`${mods.length} archivos · ${instance.mcVersion} ${LOADER_LABEL[instance.loader.type]}`}
    >
      {instance.loader.type === 'vanilla' && (
        <div className="mb-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-3 text-[11.5px] leading-relaxed text-amber-100/75">
          Esta instancia es Vanilla: los mods no se cargarán. Recrea la instancia con Fabric, Quilt o
          Forge para usarlos.
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-14 text-xs text-white/35">
          <Loader2 size={16} className="animate-spin" />
          Leyendo carpeta de mods…
        </div>
      ) : mods.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
          <Package size={30} className="text-white/15" />
          <p className="text-sm font-medium text-white/60">No hay mods instalados</p>
          <p className="max-w-xs text-[11px] text-white/30">
            Instala mods desde la tienda y aparecerán aquí. También puedes soltar archivos .jar en la
            carpeta de mods.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {mods.map((mod) => (
            <div
              key={mod.name}
              className="flex items-center gap-3 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5"
            >
              <Package size={15} className={mod.enabled ? 'text-[var(--accent)]' : 'text-white/20'} />
              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-[12px] font-medium', mod.enabled ? 'text-white/80' : 'text-white/35 line-through')}>
                  {mod.name.replace(/\.jar(\.disabled)?$/i, '')}
                </p>
                <p className="text-[10px] text-white/25">{formatBytes(mod.size)}</p>
              </div>
              <Toggle
                checked={mod.enabled}
                onChange={async () => {
                  try {
                    await window.gear.instances.toggleMod(instance.id, mod.name)
                    await load()
                  } catch (error) {
                    toast(errorText(error), 'error')
                  }
                }}
              />
              <button
                onClick={async () => {
                  try {
                    await window.gear.instances.removeMod(instance.id, mod.name)
                    await load()
                  } catch (error) {
                    toast(errorText(error), 'error')
                  }
                }}
                className="rounded-lg p-1.5 text-rose-300/40 transition hover:bg-rose-500/10 hover:text-rose-300"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="mt-5 flex items-center justify-between border-t border-white/[0.06] pt-4">
        <button
          onClick={() => void window.gear.instances.open(instance.id, 'mods')}
          className="btn btn-ghost px-3 py-2 text-[11.5px]"
        >
          <FolderOpen size={14} />
          Abrir carpeta
        </button>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="btn btn-ghost px-3 py-2 text-[11.5px]">
            <RefreshCw size={13} />
            Refrescar
          </button>
          <button
            onClick={() => {
              navigate('store', { instanceId: instance.id })
              onBrowse()
            }}
            className="btn btn-primary px-3.5 py-2 text-[11.5px]"
          >
            <Package size={14} />
            Instalar mods
          </button>
        </div>
      </div>
    </Modal>
  )
}
