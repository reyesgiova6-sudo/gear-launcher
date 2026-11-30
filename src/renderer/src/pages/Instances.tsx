import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  Archive,
  Boxes,
  Check,
  FolderOpen,
  Loader2,
  MoreVertical,
  Play,
  Plus,
  Settings2,
  Trash2,
  Package,
  RefreshCw,
  Upload
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Modal } from '../components/Modal'
import { InstanceDetails } from '../components/InstanceDetails'
import { Combobox } from '../components/Combobox'
import { Toggle } from '../components/Toggle'
import {
  LOADER_COLOR,
  LOADER_LABEL,
  type BackupInfo,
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
  const [actionsFor, setActionsFor] = useState<Instance | null>(null)
  const [backupsFor, setBackupsFor] = useState<Instance | null>(null)
  const [detailsFor, setDetailsFor] = useState<Instance | null>(null)
  const [groupFilter, setGroupFilter] = useState('')
  const [importing, setImporting] = useState(false)
  const handledFocus = useRef<string | undefined>(undefined)

  async function importInstance(): Promise<void> {
    try {
      setImporting(true)
      const created = await window.gear.instances.import()
      if (!created) return
      await refresh()
      toast(`Instancia «${created.name}» importada`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setImporting(false)
    }
  }

  async function duplicateInstance(instance: Instance): Promise<void> {
    try {
      setActionsFor(null)
      const copy = await window.gear.instances.duplicate(instance.id)
      await refresh()
      toast(`Instancia duplicada: «${copy.name}»`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function exportInstance(instance: Instance): Promise<void> {
    try {
      setActionsFor(null)
      const path = await window.gear.instances.export(instance.id)
      if (path) toast('Instancia exportada correctamente', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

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

  const groups = Array.from(
    new Set(
      instances
        .map((instance) => instance.group?.trim())
        .filter((value): value is string => Boolean(value))
    )
  )
  const visibleInstances = groupFilter
    ? instances.filter((instance) => (instance.group || '') === groupFilter)
    : instances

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
        <div className="flex items-center gap-2">
          <button
            onClick={() => void importInstance()}
            disabled={importing}
            className="btn btn-ghost px-3.5 py-2 text-xs"
            title="Importar una instancia exportada de GEAR"
          >
            {importing ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            Importar
          </button>
          <button
            onClick={() => setFormOpen(true)}
            className="btn btn-primary px-3.5 py-2 text-xs"
            data-action="new-instance"
          >
            <Plus size={15} />
            Nueva instancia
          </button>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setGroupFilter('')}
            className={cn(
              'rounded-lg px-3 py-1.5 text-[10.5px] font-semibold transition',
              !groupFilter
                ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                : 'text-white/35 hover:bg-white/5 hover:text-white/70'
            )}
          >
            Todas
          </button>
          {groups.map((group) => (
            <button
              key={group}
              onClick={() => setGroupFilter(group)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[10.5px] font-semibold transition',
                groupFilter === group
                  ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'text-white/35 hover:bg-white/5 hover:text-white/70'
              )}
            >
              {group}
            </button>
          ))}
        </div>
      )}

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
          {visibleInstances.map((instance) => {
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
                  {instance.icon ? (
                    <img
                      src={instance.icon}
                      alt=""
                      className="absolute right-3 top-2 h-12 w-12 rounded-lg object-cover ring-1 ring-white/10"
                    />
                  ) : (
                    <span className="absolute -top-2 right-3 select-none text-[56px] leading-none drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)]">
                      {instance.emoji}
                    </span>
                  )}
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
                  {instance.group && (
                    <span className="mt-1.5 inline-block rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] font-medium text-white/40">
                      {instance.group}
                    </span>
                  )}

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
                      onClick={() => setActionsFor(instance)}
                      title="Más acciones"
                      data-action="instance-actions"
                      className="rounded-lg border border-white/10 bg-white/5 p-2 text-white/55 transition hover:bg-white/10 hover:text-white"
                    >
                      <MoreVertical size={14} />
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

      {actionsFor && (
        <Modal
          open
          onClose={() => setActionsFor(null)}
          size="md"
          title={actionsFor.name}
          subtitle="Acciones de la instancia"
        >
          <div className="grid gap-2">
            <ActionRow
              icon={Boxes}
              label="Abrir instancia"
              description="Ver mods, recursos, mundos, capturas y logs."
              action="open-instance"
              onClick={() => {
                const target = actionsFor
                setActionsFor(null)
                setDetailsFor(target)
              }}
            />
            <ActionRow
              icon={Settings2}
              label="Editar ajustes"
              description="Nombre, versión, RAM y Java."
              onClick={() => {
                const target = actionsFor
                setActionsFor(null)
                setEditing(target)
              }}
            />
            <ActionRow
              icon={Archive}
              label="Duplicar"
              description="Copia la instancia con sus mods y mundos."
              onClick={() => void duplicateInstance(actionsFor)}
            />
            <ActionRow
              icon={Upload}
              label="Exportar a ZIP"
              description="Comparte o guarda la instancia completa."
              onClick={() => void exportInstance(actionsFor)}
            />
            <ActionRow
              icon={Boxes}
              label="Mundos y backups"
              description="Crea y restaura copias de seguridad."
              onClick={() => {
                const target = actionsFor
                setActionsFor(null)
                setBackupsFor(target)
              }}
            />
            <ActionRow
              icon={Trash2}
              label="Eliminar"
              description="Borra la instancia y sus archivos."
              danger
              onClick={() => {
                const target = actionsFor
                setActionsFor(null)
                setDeleting(target)
              }}
            />
          </div>
        </Modal>
      )}

      {backupsFor && (
        <BackupsModal instance={backupsFor} onClose={() => setBackupsFor(null)} />
      )}

      {detailsFor && (
        <InstanceDetails
          instance={detailsFor}
          onClose={() => setDetailsFor(null)}
          onEdit={() => {
            const target = detailsFor
            setDetailsFor(null)
            setEditing(target)
          }}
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
  const [group, setGroup] = useState(instance?.group || '')
  const [icon, setIcon] = useState(instance?.icon || '')
  const [busy, setBusy] = useState(false)

  async function pickIcon(file: File): Promise<void> {
    try {
      const bitmap = await createImageBitmap(file)
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const context = canvas.getContext('2d')
      if (!context) return
      const scale = Math.max(64 / bitmap.width, 64 / bitmap.height)
      const width = bitmap.width * scale
      const height = bitmap.height * scale
      context.drawImage(bitmap, (64 - width) / 2, (64 - height) / 2, width, height)
      bitmap.close()
      setIcon(canvas.toDataURL('image/png'))
    } catch {
      toast('No se pudo leer la imagen', 'error')
    }
  }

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
          jvmArgs,
          group: group.trim() || undefined,
          icon: icon || undefined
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
        jvmArgs,
        group: group.trim() || undefined,
        icon: icon || undefined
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
          <label className="label">Grupo (opcional)</label>
          <input
            className="input"
            value={group}
            onChange={(event) => setGroup(event.target.value)}
            maxLength={40}
            placeholder="Favoritos, Modded, 1.20…"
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
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {icon && (
              <img
                src={icon}
                alt="Icono"
                className="h-10 w-10 rounded-lg object-cover ring-1 ring-white/10"
              />
            )}
            <label className="btn btn-ghost cursor-pointer px-3 py-1.5 text-[10.5px]">
              <Upload size={12} />
              {icon ? 'Cambiar imagen' : 'Subir imagen'}
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) void pickIcon(file)
                  event.target.value = ''
                }}
              />
            </label>
            {icon && (
              <button
                onClick={() => setIcon('')}
                className="flex items-center gap-1 text-[10.5px] text-white/35 transition hover:text-rose-300"
              >
                <Trash2 size={12} />
                Quitar
              </button>
            )}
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

function ActionRow({
  icon: Icon,
  label,
  description,
  danger,
  action,
  onClick
}: {
  icon: LucideIcon
  label: string
  description: string
  danger?: boolean
  action?: string
  onClick: () => void
}): ReactElement {
  return (
    <button
      onClick={onClick}
      data-action={action}
      className={cn(
        'flex items-start gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.06]',
        danger && 'hover:border-rose-400/30 hover:bg-rose-500/[0.06]'
      )}
    >
      <span
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5 text-white/50',
          danger && 'text-rose-300/70'
        )}
      >
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[12.5px] font-semibold text-white/80', danger && 'text-rose-200/80')}>
          {label}
        </span>
        <span className="mt-0.5 block text-[10.5px] leading-relaxed text-white/30">{description}</span>
      </span>
    </button>
  )
}

function BackupsModal({
  instance,
  onClose
}: {
  instance: Instance
  onClose: () => void
}): ReactElement {
  const { toast } = useApp()
  const [items, setItems] = useState<BackupInfo[]>([])
  const [busy, setBusy] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)

  const load = async (): Promise<void> => {
    try {
      setItems(await window.gear.backups.list(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id])

  async function create(): Promise<void> {
    try {
      setBusy(true)
      await window.gear.backups.create(instance.id, 'manual')
      await load()
      toast('Backup de mundos creado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function restore(name: string): Promise<void> {
    try {
      setBusy(true)
      await window.gear.backups.restore(instance.id, name)
      setConfirmRestore(null)
      await load()
      toast('Mundos restaurados', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(false)
    }
  }

  async function remove(name: string): Promise<void> {
    try {
      await window.gear.backups.remove(instance.id, name)
      await load()
      toast('Backup eliminado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Mundos de ${instance.name}`}
      subtitle="Copias de seguridad de tus partidas"
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3">
          <p className="max-w-[340px] text-[10.5px] leading-relaxed text-white/35">
            Los backups se guardan fuera de la instancia. Al restaurar se sobrescriben los mundos con
            el mismo nombre y antes se crea una copia automática.
          </p>
          <button
            onClick={() => void create()}
            disabled={busy}
            className="btn btn-primary shrink-0 px-3.5 py-2 text-[11px]"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Archive size={13} />}
            Crear backup
          </button>
        </div>

        {items.length === 0 ? (
          <p className="py-8 text-center text-[11.5px] text-white/35">
            Todavía no hay backups. Crea uno antes de cambiar mods o actualizar.
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {items.map((backup) => (
              <div
                key={backup.name}
                className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5"
              >
                <Archive size={15} className="shrink-0 text-[var(--accent)]/70" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-medium text-white/75">{backup.name}</p>
                  <p className="text-[10px] text-white/30">
                    {new Date(backup.createdAt).toLocaleString()} · {formatBytes(backup.size)}
                  </p>
                </div>
                {confirmRestore === backup.name ? (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => void restore(backup.name)}
                      disabled={busy}
                      className="btn btn-danger px-2.5 py-1.5 text-[10px]"
                    >
                      Confirmar
                    </button>
                    <button
                      onClick={() => setConfirmRestore(null)}
                      className="text-[10px] text-white/35 hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => setConfirmRestore(backup.name)}
                      className="rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold text-[var(--accent)] transition hover:bg-[var(--accent)]/10"
                    >
                      Restaurar
                    </button>
                    <button
                      onClick={() => void remove(backup.name)}
                      title="Eliminar backup"
                      className="rounded-lg p-1.5 text-white/30 transition hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
