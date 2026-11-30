import { useEffect, useState, type ReactElement } from 'react'
import {
  Archive,
  Boxes,
  Camera,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Package,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Settings2,
  Square,
  Trash2
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Modal } from './Modal'
import { Toggle } from './Toggle'
import { useApp } from '../state/AppContext'
import { cn, errorText, formatBytes, formatPlaytime, timeAgo } from '../lib/utils'
import {
  LOADER_LABEL,
  type BackupInfo,
  type ContentType,
  type Instance,
  type InstanceContentType,
  type InstanceFile,
  type InstanceLog,
  type ScreenshotInfo,
  type WorldInfo
} from '../../../shared/types'

type Tab = 'overview' | 'mods' | 'resources' | 'worlds' | 'screenshots' | 'logs'

const TABS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Resumen', icon: Boxes },
  { id: 'mods', label: 'Mods', icon: Package },
  { id: 'resources', label: 'Recursos', icon: Layers },
  { id: 'worlds', label: 'Mundos', icon: Globe },
  { id: 'screenshots', label: 'Capturas', icon: Camera },
  { id: 'logs', label: 'Logs', icon: ScrollText }
]

export function InstanceDetails({
  instance,
  onClose,
  onEdit
}: {
  instance: Instance
  onClose: () => void
  onEdit: () => void
}): ReactElement {
  const { play, game, stop, navigate, toast } = useApp()
  const [tab, setTab] = useState<Tab>('overview')
  const [files, setFiles] = useState<Record<InstanceContentType, InstanceFile[]>>({
    mods: [],
    resourcepacks: [],
    shaderpacks: []
  })
  const [worlds, setWorlds] = useState<WorldInfo[]>([])
  const [screenshots, setScreenshots] = useState<ScreenshotInfo[]>([])
  const [log, setLog] = useState<InstanceLog | null>(null)
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [notes, setNotes] = useState(instance.notes || '')
  const [size, setSize] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)

  const running = game.instanceId === instance.id && game.state !== 'idle' && game.state !== 'exited'

  async function loadFiles(type: InstanceContentType): Promise<void> {
    try {
      const list = await window.gear.instances.files(instance.id, type)
      setFiles((current) => ({ ...current, [type]: list }))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function loadWorlds(): Promise<void> {
    try {
      setWorlds(await window.gear.instances.worlds(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function loadBackups(): Promise<void> {
    try {
      setBackups(await window.gear.backups.list(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function loadScreenshots(): Promise<void> {
    try {
      setScreenshots(await window.gear.instances.screenshots(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function loadLog(): Promise<void> {
    try {
      setLog(await window.gear.instances.log(instance.id))
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  useEffect(() => {
    void loadFiles('mods')
    void loadFiles('resourcepacks')
    void loadFiles('shaderpacks')
    void loadWorlds()
    void loadBackups()
    window.gear.instances
      .size(instance.id)
      .then(setSize)
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id])

  useEffect(() => {
    if (tab === 'screenshots' && screenshots.length === 0) void loadScreenshots()
    if (tab === 'logs' && !log) void loadLog()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  async function toggleFile(type: InstanceContentType, file: InstanceFile): Promise<void> {
    try {
      setBusy(file.name)
      await window.gear.instances.toggleFile(instance.id, type, file.name)
      await loadFiles(type)
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function removeFile(type: InstanceContentType, file: InstanceFile): Promise<void> {
    try {
      setBusy(file.name)
      await window.gear.instances.removeFile(instance.id, type, file.name)
      await loadFiles(type)
      toast('Archivo eliminado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function createBackup(): Promise<void> {
    try {
      setBusy('backup')
      await window.gear.backups.create(instance.id, 'manual')
      await loadBackups()
      toast('Backup creado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function restoreBackup(name: string): Promise<void> {
    try {
      setBusy('restore')
      await window.gear.backups.restore(instance.id, name)
      setConfirmRestore(null)
      await loadWorlds()
      await loadBackups()
      toast('Mundos restaurados', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  async function deleteBackup(name: string): Promise<void> {
    try {
      await window.gear.backups.remove(instance.id, name)
      await loadBackups()
      toast('Backup eliminado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function saveNotes(): Promise<void> {
    try {
      setBusy('notes')
      await window.gear.instances.update(instance.id, { notes })
      toast('Notas guardadas', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setBusy(null)
    }
  }

  function openStore(type: ContentType): void {
    onClose()
    navigate('store', { instanceId: instance.id, contentType: type })
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="full"
      title={instance.name}
      subtitle={`Minecraft ${instance.mcVersion} · ${LOADER_LABEL[instance.loader.type]}${
        instance.loader.version ? ` ${instance.loader.version}` : ''
      }`}
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                'flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold transition',
                tab === id
                  ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                  : 'text-white/40 hover:bg-white/5 hover:text-white/75'
              )}
            >
              <Icon size={13} />
              {label}
              {id === 'mods' && files.mods.length > 0 && (
                <span className="rounded bg-white/10 px-1 text-[9px] text-white/50">
                  {files.mods.length}
                </span>
              )}
            </button>
          ))}
          <button
            onClick={onEdit}
            className="ml-auto flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold text-white/40 transition hover:bg-white/5 hover:text-white/75"
          >
            <Settings2 size={13} />
            Ajustes
          </button>
        </div>

        {tab === 'overview' && (
          <div className="flex flex-col gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Versión" value={`Minecraft ${instance.mcVersion}`} />
              <Stat
                label="Loader"
                value={`${LOADER_LABEL[instance.loader.type]}${
                  instance.loader.version ? ` ${instance.loader.version}` : ''
                }`}
              />
              <Stat label="RAM" value={`${Math.round(instance.ramMb / 1024)} GB`} />
              <Stat label="Tamaño" value={formatBytes(size)} />
              <Stat label="Tiempo jugado" value={formatPlaytime(instance.playtimeMs)} />
              <Stat label="Última sesión" value={timeAgo(instance.lastPlayedAt)} />
              <Stat label="Carpeta" value={instance.id} />
              <Stat label="Java" value={instance.javaPath ? 'Personalizado' : 'Automático'} />
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => (running ? void stop() : void play(instance.id))}
                className={cn('btn px-4 py-2 text-xs', running ? 'btn-ghost' : 'btn-primary')}
              >
                {running ? <Square size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                {running ? 'Detener' : 'Jugar'}
              </button>
              <button
                onClick={() => void window.gear.instances.open(instance.id)}
                className="btn btn-ghost px-4 py-2 text-xs"
              >
                <FolderOpen size={13} />
                Abrir carpeta
              </button>
              <button onClick={onEdit} className="btn btn-ghost px-4 py-2 text-xs">
                <Pencil size={13} />
                Editar instancia
              </button>
            </div>

            <div>
              <label className="label">Notas de la instancia</label>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={4}
                placeholder="Mods obligatorios, versión de shaders, contraseñas de servidores…"
                className="input resize-y text-[11.5px] leading-relaxed"
              />
              <div className="mt-2 flex justify-end">
                <button
                  onClick={() => void saveNotes()}
                  disabled={busy === 'notes'}
                  className="btn btn-ghost px-3 py-1.5 text-[11px]"
                >
                  {busy === 'notes' ? <Loader2 size={12} className="animate-spin" /> : null}
                  Guardar notas
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'mods' && (
          <FileSection
            type="mods"
            title="Mods instalados"
            description="Activa, desactiva o elimina mods de esta instancia."
            files={files.mods}
            busy={busy}
            onToggle={(file) => void toggleFile('mods', file)}
            onRemove={(file) => void removeFile('mods', file)}
            onAdd={() => openStore('mod')}
            onOpen={() => void window.gear.instances.open(instance.id, 'mods')}
            onRefresh={() => void loadFiles('mods')}
          />
        )}

        {tab === 'resources' && (
          <div className="flex flex-col gap-5">
            <FileSection
              type="resourcepacks"
              title="Resource packs"
              description="Texturas y paquetes de recursos."
              files={files.resourcepacks}
              busy={busy}
              onToggle={(file) => void toggleFile('resourcepacks', file)}
              onRemove={(file) => void removeFile('resourcepacks', file)}
              onAdd={() => openStore('resourcepack')}
              onOpen={() => void window.gear.instances.open(instance.id, 'resourcepacks')}
              onRefresh={() => void loadFiles('resourcepacks')}
            />
            <FileSection
              type="shaderpacks"
              title="Shaders"
              description="Paquetes de shaders para Iris/Sodium."
              files={files.shaderpacks}
              busy={busy}
              onToggle={(file) => void toggleFile('shaderpacks', file)}
              onRemove={(file) => void removeFile('shaderpacks', file)}
              onAdd={() => openStore('shader')}
              onOpen={() => void window.gear.instances.open(instance.id, 'shaderpacks')}
              onRefresh={() => void loadFiles('shaderpacks')}
            />
          </div>
        )}

        {tab === 'worlds' && (
          <div className="flex flex-col gap-5">
            <section>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h3 className="text-[12.5px] font-semibold text-white/80">Mundos</h3>
                  <p className="text-[10.5px] text-white/30">
                    {worlds.length} mundo{worlds.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => void loadWorlds()}
                    className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                  >
                    <RefreshCw size={12} />
                    Refrescar
                  </button>
                  <button
                    onClick={() => void window.gear.instances.open(instance.id, 'saves')}
                    className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                  >
                    <FolderOpen size={12} />
                    Carpeta
                  </button>
                </div>
              </div>
              {worlds.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-[11px] text-white/30">
                  Todavía no hay mundos en esta instancia.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {worlds.map((world) => (
                    <div
                      key={world.path}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5"
                    >
                      <Globe size={15} className="shrink-0 text-emerald-300/70" />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-white/75">
                        {world.name}
                      </span>
                      <button
                        onClick={() => void window.gear.app.openPath(world.path)}
                        className="rounded-lg p-1.5 text-white/35 transition hover:bg-white/10 hover:text-white"
                        title="Abrir mundo"
                      >
                        <FolderOpen size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <h3 className="text-[12.5px] font-semibold text-white/80">Backups de mundos</h3>
                  <p className="text-[10.5px] text-white/30">
                    Se guardan fuera de la instancia; restaurar crea una copia previa.
                  </p>
                </div>
                <button
                  onClick={() => void createBackup()}
                  disabled={busy === 'backup'}
                  className="btn btn-primary px-3 py-1.5 text-[10.5px]"
                >
                  {busy === 'backup' ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <Archive size={12} />
                  )}
                  Crear backup
                </button>
              </div>
              {backups.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-[11px] text-white/30">
                  Sin backups todavía.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {backups.map((backup) => (
                    <div
                      key={backup.name}
                      className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2"
                    >
                      <Archive size={13} className="shrink-0 text-[var(--accent)]/70" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[11px] text-white/70">{backup.name}</p>
                        <p className="text-[9.5px] text-white/30">
                          {new Date(backup.createdAt).toLocaleString()} · {formatBytes(backup.size)}
                        </p>
                      </div>
                      {confirmRestore === backup.name ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            onClick={() => void restoreBackup(backup.name)}
                            disabled={busy === 'restore'}
                            className="btn btn-danger px-2 py-1 text-[9.5px]"
                          >
                            Confirmar
                          </button>
                          <button
                            onClick={() => setConfirmRestore(null)}
                            className="text-[9.5px] text-white/35 hover:text-white"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            onClick={() => setConfirmRestore(backup.name)}
                            className="rounded-lg px-2 py-1 text-[10px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)]/10"
                          >
                            Restaurar
                          </button>
                          <button
                            onClick={() => void deleteBackup(backup.name)}
                            className="rounded-lg p-1 text-white/30 hover:text-rose-300"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {tab === 'screenshots' && (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-[12.5px] font-semibold text-white/80">Capturas</h3>
                <p className="text-[10.5px] text-white/30">
                  {screenshots.length} imagen{screenshots.length === 1 ? '' : 'es'}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => void loadScreenshots()}
                  className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                >
                  <RefreshCw size={12} />
                  Refrescar
                </button>
                <button
                  onClick={() => void window.gear.instances.open(instance.id, 'screenshots')}
                  className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                >
                  <FolderOpen size={12} />
                  Carpeta
                </button>
              </div>
            </div>
            {screenshots.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 py-10 text-center">
                <ImageIcon size={22} className="text-white/25" />
                <p className="text-[11px] text-white/30">No hay capturas todavía.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {screenshots.map((shot) => (
                  <button
                    key={shot.name}
                    onClick={() => void window.gear.instances.open(instance.id, 'screenshots')}
                    className="group overflow-hidden rounded-lg border border-white/[0.07] bg-black/20 text-left"
                    title={shot.name}
                  >
                    <img src={shot.dataUrl} alt={shot.name} className="aspect-video w-full object-cover" />
                    <p className="truncate px-2 py-1 text-[9.5px] text-white/40 group-hover:text-white/70">
                      {shot.name}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'logs' && (
          <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[12.5px] font-semibold text-white/80">Log del juego</h3>
                <p className="text-[10.5px] text-white/30">
                  {log ? `${log.name} · ${formatBytes(log.size)}` : 'Sin logs todavía'}
                </p>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => void loadLog()}
                  className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                >
                  <RefreshCw size={12} />
                  Refrescar
                </button>
                <button
                  onClick={() => void window.gear.instances.open(instance.id, 'logs')}
                  className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                >
                  <FolderOpen size={12} />
                  Carpeta
                </button>
              </div>
            </div>
            {log ? (
              <pre className="max-h-[52vh] overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-white/55">
                {log.content || '(vacío)'}
              </pre>
            ) : (
              <p className="rounded-xl border border-dashed border-white/10 py-8 text-center text-[11px] text-white/30">
                Abre el juego una vez para generar `logs/latest.log`.
              </p>
            )}
          </section>
        )}
      </div>
    </Modal>
  )
}

function Stat({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
      <p className="text-[9.5px] font-semibold uppercase tracking-wider text-white/30">{label}</p>
      <p className="mt-1 truncate text-[12px] font-medium text-white/75" title={value}>
        {value}
      </p>
    </div>
  )
}

function FileSection({
  title,
  description,
  files,
  busy,
  onToggle,
  onRemove,
  onAdd,
  onOpen,
  onRefresh
}: {
  type: InstanceContentType
  title: string
  description: string
  files: InstanceFile[]
  busy: string | null
  onToggle: (file: InstanceFile) => void
  onRemove: (file: InstanceFile) => void
  onAdd: () => void
  onOpen: () => void
  onRefresh: () => void
}): ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[12.5px] font-semibold text-white/80">{title}</h3>
          <p className="text-[10.5px] text-white/30">{description}</p>
        </div>
        <div className="flex gap-1.5">
          <button onClick={onRefresh} className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]">
            <RefreshCw size={12} />
          </button>
          <button onClick={onOpen} className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]">
            <FolderOpen size={12} />
            Carpeta
          </button>
          <button onClick={onAdd} className="btn btn-primary px-3 py-1.5 text-[10.5px]">
            <Plus size={12} />
            Añadir
          </button>
        </div>
      </div>

      {files.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-[11px] text-white/30">
          No hay archivos todavía. Pulsa «Añadir» para buscar en Modrinth.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {files.map((file) => (
            <div
              key={file.name}
              className={cn(
                'flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2',
                !file.enabled && 'opacity-50'
              )}
            >
              <FileText size={14} className="shrink-0 text-white/35" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11.5px] text-white/75">{file.name}</p>
                <p className="text-[9.5px] text-white/30">{formatBytes(file.size)}</p>
              </div>
              {busy === file.name ? (
                <Loader2 size={14} className="animate-spin text-[var(--accent)]" />
              ) : (
                <Toggle checked={file.enabled} onChange={() => onToggle(file)} />
              )}
              <button
                onClick={() => onRemove(file)}
                className="rounded-lg p-1.5 text-white/25 transition hover:bg-rose-500/10 hover:text-rose-300"
                title="Eliminar"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
