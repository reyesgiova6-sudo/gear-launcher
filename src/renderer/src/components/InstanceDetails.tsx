import { useEffect, useState, type ReactElement, type ReactNode } from 'react'
import {
  AlertTriangle,
  Archive,
  ArrowUpCircle,
  CalendarDays,
  Camera,
  Clock3,
  Copy,
  Cpu,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutDashboard,
  Loader2,
  Package,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  ScrollText,
  Server,
  Settings2,
  Sparkles,
  Square,
  Stethoscope,
  Trash2
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Modal } from './Modal'
import { Toggle } from './Toggle'
import { useApp } from '../state/AppContext'
import { cn, errorText, formatBytes, formatPlaytime, timeAgo } from '../lib/utils'
import {
  LOADER_COLOR,
  LOADER_LABEL,
  type BackupInfo,
  type ContentType,
  type CrashAnalysis,
  type Instance,
  type InstanceContentType,
  type InstanceFile,
  type InstanceLog,
  type ModIconInfo,
  type ModUpdate,
  type PackState,
  type ScreenshotInfo,
  type ServerStatus,
  type WorldInfo
} from '../../../shared/types'

type Tab = 'overview' | 'mods' | 'resources' | 'worlds' | 'servers' | 'screenshots' | 'logs'

const SECTIONS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'overview', label: 'Resumen', icon: LayoutDashboard },
  { id: 'mods', label: 'Mods', icon: Package },
  { id: 'resources', label: 'Recursos', icon: Layers },
  { id: 'worlds', label: 'Mundos', icon: Globe },
  { id: 'servers', label: 'Servidores', icon: Server },
  { id: 'screenshots', label: 'Capturas', icon: Camera },
  { id: 'logs', label: 'Logs', icon: ScrollText }
]

function prettyName(file: string): string {
  return file.replace(/\.(jar|zip)(\.disabled)?$/i, '')
}

function stripColors(value?: string): string {
  return (value || '')
    .replace(/§./g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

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
  const [modIcons, setModIcons] = useState<Record<string, ModIconInfo>>({})
  const [worlds, setWorlds] = useState<WorldInfo[]>([])
  const [servers, setServers] = useState<ServerStatus[]>([])
  const [serversLoaded, setServersLoaded] = useState(false)
  const [loadingServers, setLoadingServers] = useState(false)
  const [screenshots, setScreenshots] = useState<ScreenshotInfo[]>([])
  const [log, setLog] = useState<InstanceLog | null>(null)
  const [backups, setBackups] = useState<BackupInfo[]>([])
  const [notes, setNotes] = useState(instance.notes || '')
  const [size, setSize] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null)
  const [renamingWorld, setRenamingWorld] = useState<{ name: string; value: string } | null>(null)
  const [deletingWorld, setDeletingWorld] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<CrashAnalysis | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [updates, setUpdates] = useState<Record<InstanceContentType, ModUpdate[]>>({
    mods: [],
    resourcepacks: [],
    shaderpacks: []
  })
  const [checkingUpdates, setCheckingUpdates] = useState<InstanceContentType | null>(null)
  const [updatingMod, setUpdatingMod] = useState<string | null>(null)
  const [resourceTab, setResourceTab] = useState<'resourcepacks' | 'shaderpacks'>('resourcepacks')
  const [packState, setPackState] = useState<PackState | null>(null)

  const running = game.instanceId === instance.id && game.state !== 'idle' && game.state !== 'exited'

  const counts: Record<Tab, number> = {
    overview: 0,
    mods: files.mods.length,
    resources: files.resourcepacks.length + files.shaderpacks.length,
    worlds: worlds.length,
    servers: servers.length,
    screenshots: screenshots.length,
    logs: log ? 1 : 0
  }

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

  async function loadServers(): Promise<void> {
    try {
      setLoadingServers(true)
      const list = await window.gear.instances.servers(instance.id)
      setServers(list)
      setServersLoaded(true)
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setLoadingServers(false)
    }
  }

  async function quickJoin(server: ServerStatus): Promise<void> {
    try {
      await window.gear.game.quickJoin(instance.id, server.ip)
      toast(`Entrando a ${server.name || server.ip}…`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  useEffect(() => {
    let active = true
    void loadFiles('mods')
    void loadFiles('resourcepacks')
    void loadFiles('shaderpacks')
    void loadWorlds()
    void loadBackups()
    void loadScreenshots()
    window.gear.instances
      .size(instance.id)
      .then((value) => {
        if (active) setSize(value)
      })
      .catch(() => undefined)
    window.gear.instances
      .modIcons(instance.id)
      .then((icons) => {
        if (active) setModIcons(icons)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance.id])

  useEffect(() => {
    if (tab === 'logs' && !log) void loadLog()
    if (tab === 'servers' && !serversLoaded && !loadingServers) void loadServers()
    if (tab === 'resources' && !packState) void loadPackState()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  async function loadPackState(): Promise<void> {
    try {
      setPackState(await window.gear.instances.packState(instance.id))
    } catch {
      setPackState(null)
    }
  }

  async function movePack(index: number, delta: number): Promise<void> {
    if (!packState) return
    const target = index + delta
    if (target < 0 || target >= packState.order.length) return
    const order = [...packState.order]
    const [item] = order.splice(index, 1)
    order.splice(target, 0, item)
    setPackState({ ...packState, order })
    try {
      await window.gear.instances.setPackOrder(instance.id, order)
    } catch (error) {
      toast(errorText(error), 'error')
      await loadPackState()
    }
  }

  async function chooseShader(name: string | null): Promise<void> {
    if (!packState) return
    try {
      setPackState({ ...packState, shader: name })
      await window.gear.instances.setShader(instance.id, name)
      toast(name ? `Shader activo: ${name}` : 'Shader desactivado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
      await loadPackState()
    }
  }

  async function toggleFile(type: InstanceContentType, file: InstanceFile): Promise<void> {
    try {
      setBusy(file.name)
      await window.gear.instances.toggleFile(instance.id, type, file.name)
      await loadFiles(type)
      if (type !== 'mods') void loadPackState()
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

  async function renameWorld(name: string, value: string): Promise<void> {
    try {
      const renamed = await window.gear.worlds.rename(instance.id, name, value)
      setRenamingWorld(null)
      await loadWorlds()
      toast(`Mundo renombrado a «${renamed}»`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function duplicateWorld(name: string): Promise<void> {
    try {
      const copy = await window.gear.worlds.duplicate(instance.id, name)
      await loadWorlds()
      toast(`Mundo duplicado: «${copy}»`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function deleteWorld(name: string): Promise<void> {
    try {
      await window.gear.worlds.remove(instance.id, name)
      setDeletingWorld(null)
      await loadWorlds()
      toast('Mundo eliminado', 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  async function exportWorld(name: string): Promise<void> {
    try {
      const path = await window.gear.worlds.export(instance.id, name)
      if (path) toast('Mundo exportado correctamente', 'success')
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

  async function analyze(): Promise<void> {
    try {
      setAnalyzing(true)
      const result = await window.gear.instances.analyzeCrash(instance.id)
      setAnalysis(result)
      if (!result) toast('No hay crash-reports ni logs todavía', 'info')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setAnalyzing(false)
    }
  }

  async function checkUpdates(type: InstanceContentType): Promise<void> {
    try {
      setCheckingUpdates(type)
      const list = await window.gear.instances.checkUpdates(instance.id, type)
      setUpdates((current) => ({ ...current, [type]: list }))
      const label =
        type === 'mods' ? 'mods' : type === 'resourcepacks' ? 'texturas' : 'shaders'
      toast(
        list.length > 0
          ? `${list.length} actualización(es) de ${label}`
          : `Todo actualizado en ${label}`,
        list.length > 0 ? 'success' : 'info'
      )
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setCheckingUpdates(null)
    }
  }

  async function applyUpdate(type: InstanceContentType, update: ModUpdate): Promise<void> {
    try {
      setUpdatingMod(update.fileName)
      await window.gear.instances.applyUpdate(instance.id, type, update)
      await loadFiles(type)
      setUpdates((current) => ({
        ...current,
        [type]: current[type].filter((item) => item.fileName !== update.fileName)
      }))
      if (type === 'mods') {
        await window.gear.instances.modIcons(instance.id).then(setModIcons).catch(() => undefined)
      }
      toast(`«${update.title}» actualizado a ${update.latestVersion}`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setUpdatingMod(null)
    }
  }

  async function applyAllUpdates(type: InstanceContentType): Promise<void> {
    const queue = [...updates[type]]
    for (const update of queue) await applyUpdate(type, update)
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
      <div className="flex min-h-[68vh] flex-col gap-5 lg:flex-row">
        <aside className="flex shrink-0 flex-row gap-1 overflow-x-auto pb-1 lg:w-[198px] lg:flex-col lg:overflow-visible lg:border-r lg:border-white/[0.06] lg:pb-0 lg:pr-4">
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn(
                  'relative flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-[12px] font-semibold transition',
                  active
                    ? 'bg-[var(--accent)]/12 text-white'
                    : 'text-white/40 hover:bg-white/[0.04] hover:text-white/75'
                )}
              >
                <span
                  className={cn(
                    'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition',
                    active ? 'bg-[var(--accent)]' : 'opacity-0'
                  )}
                />
                <Icon
                  size={15}
                  className={active ? 'text-[var(--accent)]' : 'text-white/35'}
                />
                {label}
                {counts[id] > 0 && (
                  <span className="ml-auto rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/40">
                    {counts[id]}
                  </span>
                )}
              </button>
            )
          })}

          <div className="mt-auto hidden flex-col gap-1 border-t border-white/[0.06] pt-3 lg:flex">
            <button
              onClick={onEdit}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-white/40 transition hover:bg-white/[0.04] hover:text-white/75"
            >
              <Settings2 size={14} className="text-white/35" />
              Ajustes
            </button>
            <button
              onClick={() => void window.gear.instances.open(instance.id)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold text-white/40 transition hover:bg-white/[0.04] hover:text-white/75"
            >
              <FolderOpen size={14} className="text-white/35" />
              Abrir carpeta
            </button>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <section
            className="relative overflow-hidden rounded-2xl border border-white/[0.08] p-5"
            style={{
              background: `radial-gradient(120% 150% at 100% 0%, ${instance.color}42 0%, transparent 60%), linear-gradient(115deg, rgba(255,255,255,0.055), rgba(255,255,255,0.01))`
            }}
          >
            {instance.icon ? (
              <img
                src={instance.icon}
                alt=""
                className="pointer-events-none absolute right-4 top-3 h-[76px] w-[76px] rounded-xl object-cover ring-1 ring-white/10"
              />
            ) : (
              <span className="pointer-events-none absolute -right-1 -top-3 select-none text-[92px] leading-none opacity-90 drop-shadow-[0_18px_30px_rgba(0,0,0,0.5)]">
                {instance.emoji}
              </span>
            )}
            <div className="relative max-w-[78%]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="chip border-white/15 bg-white/10 text-white/80">
                  Minecraft {instance.mcVersion}
                </span>
                <span
                  className="chip border-transparent"
                  style={{
                    backgroundColor: `${LOADER_COLOR[instance.loader.type]}20`,
                    color: LOADER_COLOR[instance.loader.type]
                  }}
                >
                  {LOADER_LABEL[instance.loader.type]}
                  {instance.loader.version ? ` ${instance.loader.version}` : ''}
                </span>
                <span className="chip">
                  <Cpu size={10} />
                  {Math.round(instance.ramMb / 1024)} GB
                </span>
              </div>
              <h2 className="mt-3 truncate text-2xl font-bold tracking-tight text-white">
                {instance.name}
              </h2>
              <p className="mt-1 text-[11px] text-white/40">
                {formatPlaytime(instance.playtimeMs)} · última sesión {timeAgo(instance.lastPlayedAt)}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() => (running ? void stop() : void play(instance.id))}
                  className={cn('btn px-4 py-2 text-[11.5px]', running ? 'btn-ghost' : 'btn-primary')}
                >
                  {running ? (
                    <Square size={13} fill="currentColor" />
                  ) : (
                    <Play size={13} fill="currentColor" />
                  )}
                  {running ? 'Detener' : 'Jugar'}
                </button>
                <button
                  onClick={() => void window.gear.instances.open(instance.id)}
                  className="btn btn-ghost px-3.5 py-2 text-[11.5px]"
                >
                  <FolderOpen size={13} />
                  Carpeta
                </button>
                <button onClick={onEdit} className="btn btn-ghost px-3.5 py-2 text-[11.5px]">
                  <Pencil size={13} />
                  Editar
                </button>
              </div>
            </div>
          </section>

          <div className="mt-5">
            {tab === 'overview' && (
              <div className="flex flex-col gap-4">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <StatCard
                    icon={HardDrive}
                    label="Tamaño"
                    value={formatBytes(size)}
                    tone="text-cyan-300"
                  />
                  <StatCard
                    icon={Clock3}
                    label="Tiempo jugado"
                    value={formatPlaytime(instance.playtimeMs)}
                    tone="text-emerald-300"
                  />
                  <StatCard
                    icon={CalendarDays}
                    label="Última sesión"
                    value={timeAgo(instance.lastPlayedAt)}
                    tone="text-amber-300"
                  />
                  <StatCard
                    icon={Cpu}
                    label="Java"
                    value={instance.javaPath ? 'Personalizado' : 'Automático'}
                    tone="text-fuchsia-300"
                  />
                </div>

                <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <h3 className="text-[12.5px] font-semibold text-white/80">Notas</h3>
                      <p className="text-[10.5px] text-white/30">
                        Mods obligatorios, versión de shaders, datos del servidor…
                      </p>
                    </div>
                    <button
                      onClick={() => void saveNotes()}
                      disabled={busy === 'notes'}
                      className="btn btn-ghost px-3 py-1.5 text-[10.5px]"
                    >
                      {busy === 'notes' ? <Loader2 size={11} className="animate-spin" /> : null}
                      Guardar
                    </button>
                  </div>
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    rows={4}
                    placeholder="Escribe aquí lo que quieras recordar de esta instancia…"
                    className="input resize-y text-[11.5px] leading-relaxed"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <QuickCard
                    icon={Package}
                    title={`${files.mods.length} mods`}
                    description="Activa, elimina o añade mods"
                    onClick={() => setTab('mods')}
                  />
                  <QuickCard
                    icon={Layers}
                    title={`${files.resourcepacks.length + files.shaderpacks.length} recursos`}
                    description="Resource packs y shaders"
                    onClick={() => setTab('resources')}
                  />
                  <QuickCard
                    icon={Globe}
                    title={`${worlds.length} mundos`}
                    description="Abre tus partidas y backups"
                    onClick={() => setTab('worlds')}
                  />
                </div>
              </div>
            )}

            {tab === 'mods' && (
              <div className="flex flex-col gap-4">
                <UpdatesPanel
                  label="mods"
                  updates={updates.mods}
                  checking={checkingUpdates === 'mods'}
                  updating={updatingMod}
                  onCheck={() => void checkUpdates('mods')}
                  onApply={(update) => void applyUpdate('mods', update)}
                  onApplyAll={() => void applyAllUpdates('mods')}
                />
                <FileList
                  title="Mods instalados"
                  description="Activa, desactiva o elimina mods de esta instancia."
                  files={files.mods}
                  type="mods"
                  icons={modIcons}
                  busy={busy}
                  onToggle={(file) => void toggleFile('mods', file)}
                  onRemove={(file) => void removeFile('mods', file)}
                  onAdd={() => openStore('mod')}
                  onOpen={() => void window.gear.instances.open(instance.id, 'mods')}
                  onRefresh={() => void loadFiles('mods')}
                />
              </div>
            )}

            {tab === 'resources' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setResourceTab('resourcepacks')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold transition',
                      resourceTab === 'resourcepacks'
                        ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'text-white/40 hover:bg-white/5 hover:text-white/75'
                    )}
                  >
                    <Layers size={13} />
                    Texturas
                    <span className="rounded bg-white/10 px-1 text-[9px] text-white/50">
                      {files.resourcepacks.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setResourceTab('shaderpacks')}
                    className={cn(
                      'flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold transition',
                      resourceTab === 'shaderpacks'
                        ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                        : 'text-white/40 hover:bg-white/5 hover:text-white/75'
                    )}
                  >
                    <Sparkles size={13} />
                    Shaders
                    <span className="rounded bg-white/10 px-1 text-[9px] text-white/50">
                      {files.shaderpacks.length}
                    </span>
                  </button>
                </div>

                {resourceTab === 'resourcepacks' && packState && (
                  <section className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div className="mb-2">
                      <h3 className="text-[12px] font-semibold text-white/80">Orden de carga</h3>
                      <p className="text-[10px] text-white/30">
                        Arriba se aplica primero. Se guarda en options.txt.
                      </p>
                    </div>
                    {packState.order.length === 0 ? (
                      <p className="py-3 text-center text-[10.5px] text-white/30">
                        Activa alguna textura para ordenarla.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {packState.order.map((name, index) => (
                          <div
                            key={name}
                            className="flex items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.03] px-2 py-1.5"
                          >
                            <span className="w-4 text-center text-[9.5px] text-white/30">
                              {index + 1}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-[10.5px] text-white/65">
                              {name}
                            </span>
                            <button
                              onClick={() => void movePack(index, -1)}
                              disabled={index === 0}
                              className="rounded px-1.5 py-0.5 text-white/40 transition hover:bg-white/10 hover:text-white disabled:opacity-20"
                              title="Subir"
                            >
                              ↑
                            </button>
                            <button
                              onClick={() => void movePack(index, 1)}
                              disabled={index === packState.order.length - 1}
                              className="rounded px-1.5 py-0.5 text-white/40 transition hover:bg-white/10 hover:text-white disabled:opacity-20"
                              title="Bajar"
                            >
                              ↓
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {resourceTab === 'shaderpacks' && packState && (
                  <section className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                    <div>
                      <h3 className="text-[12px] font-semibold text-white/80">Shader activo</h3>
                      <p className="text-[10px] text-white/30">
                        Iris cargará este shader al entrar al juego.
                      </p>
                    </div>
                    <select
                      value={packState.shader || ''}
                      onChange={(event) => void chooseShader(event.target.value || null)}
                      className="input h-9 w-full max-w-[280px] text-[11px]"
                    >
                      <option value="">Ninguno</option>
                      {files.shaderpacks
                        .filter((file) => file.enabled)
                        .map((file) => (
                          <option key={file.name} value={file.name}>
                            {file.name}
                          </option>
                        ))}
                    </select>
                  </section>
                )}

                <UpdatesPanel
                  label={resourceTab === 'resourcepacks' ? 'texturas' : 'shaders'}
                  updates={updates[resourceTab]}
                  checking={checkingUpdates === resourceTab}
                  updating={updatingMod}
                  onCheck={() => void checkUpdates(resourceTab)}
                  onApply={(update) => void applyUpdate(resourceTab, update)}
                  onApplyAll={() => void applyAllUpdates(resourceTab)}
                />

                <FileList
                  title={resourceTab === 'resourcepacks' ? 'Resource packs' : 'Shaders'}
                  description={
                    resourceTab === 'resourcepacks'
                      ? 'Texturas y paquetes de recursos.'
                      : 'Paquetes de shaders para Iris/Sodium.'
                  }
                  files={files[resourceTab]}
                  type={resourceTab}
                  icons={modIcons}
                  busy={busy}
                  onToggle={(file) => void toggleFile(resourceTab, file)}
                  onRemove={(file) => void removeFile(resourceTab, file)}
                  onAdd={() => openStore(resourceTab === 'resourcepacks' ? 'resourcepack' : 'shader')}
                  onOpen={() => void window.gear.instances.open(instance.id, resourceTab)}
                  onRefresh={() => void loadFiles(resourceTab)}
                />
              </div>
            )}

            {tab === 'worlds' && (
              <div className="flex flex-col gap-5">
                <section>
                  <SectionHeader
                    title="Mundos"
                    description={`${worlds.length} mundo${worlds.length === 1 ? '' : 's'}`}
                    icon={Globe}
                    actions={
                      <>
                        <button
                          onClick={() => void loadWorlds()}
                          className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                        >
                          <RefreshCw size={12} />
                        </button>
                        <button
                          onClick={() => void window.gear.instances.open(instance.id, 'saves')}
                          className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                        >
                          <FolderOpen size={12} />
                          Carpeta
                        </button>
                      </>
                    }
                  />
                  {worlds.length === 0 ? (
                    <Empty
                      icon={Globe}
                      text="Todavía no hay mundos en esta instancia."
                    />
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {worlds.map((world) => (
                        <div
                          key={world.path}
                          className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5 transition hover:border-emerald-400/30 hover:bg-white/[0.05]"
                        >
                          <div className="flex items-center gap-3">
                            <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-black/30">
                              {world.icon ? (
                                <img
                                  src={world.icon}
                                  alt={world.name}
                                  className="h-full w-full object-cover [image-rendering:pixelated]"
                                />
                              ) : (
                                <Globe size={17} className="text-emerald-300/60" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[11.5px] font-semibold text-white/80">
                                {world.name}
                              </p>
                              <p className="text-[9.5px] text-white/30">Mundo de Minecraft</p>
                            </div>
                            <button
                              onClick={() => void window.gear.app.openPath(world.path)}
                              className="rounded-lg p-1.5 text-white/30 transition hover:bg-white/10 hover:text-white"
                              title="Abrir mundo"
                            >
                              <FolderOpen size={13} />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/[0.05] pt-1.5">
                            <button
                              onClick={() =>
                                setRenamingWorld({ name: world.name, value: world.name })
                              }
                              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] text-white/40 transition hover:bg-white/[0.06] hover:text-white"
                            >
                              <Pencil size={10} />
                              Renombrar
                            </button>
                            <button
                              onClick={() => void duplicateWorld(world.name)}
                              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] text-white/40 transition hover:bg-white/[0.06] hover:text-white"
                            >
                              <Copy size={10} />
                              Duplicar
                            </button>
                            <button
                              onClick={() => void exportWorld(world.name)}
                              className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] text-white/40 transition hover:bg-white/[0.06] hover:text-white"
                            >
                              <Download size={10} />
                              Exportar
                            </button>
                            <button
                              onClick={() => setDeletingWorld(world.name)}
                              className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] text-rose-300/60 transition hover:bg-rose-500/10 hover:text-rose-300"
                            >
                              <Trash2 size={10} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section>
                  <SectionHeader
                    title="Backups de mundos"
                    description="Restaurar crea antes una copia automática."
                    icon={Archive}
                    actions={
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
                    }
                  />
                  {backups.length === 0 ? (
                    <Empty icon={Archive} text="Sin backups todavía." />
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
                              {new Date(backup.createdAt).toLocaleString()} ·{' '}
                              {formatBytes(backup.size)}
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

            {tab === 'servers' && (
              <section>
                <SectionHeader
                  title="Servidores"
                  description={
                    loadingServers
                      ? 'Consultando servidores…'
                      : `${servers.filter((server) => server.online).length}/${servers.length} en línea`
                  }
                  icon={Server}
                  actions={
                    <button
                      onClick={() => void loadServers()}
                      disabled={loadingServers}
                      className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                    >
                      {loadingServers ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <RefreshCw size={12} />
                      )}
                      Actualizar
                    </button>
                  }
                />
                {loadingServers ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.02] py-10 text-[11px] text-white/35">
                    <Loader2 size={16} className="animate-spin text-[var(--accent)]" />
                    Consultando ping y jugadores…
                  </div>
                ) : servers.length === 0 ? (
                  <Empty
                    icon={Server}
                    text="Añade servidores desde Minecraft; GEAR leerá servers.dat automáticamente."
                  />
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {servers.map((server) => (
                      <div
                        key={server.ip}
                        className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5"
                      >
                        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-black/30">
                          {server.icon ? (
                            <img
                              src={server.icon}
                              alt={server.name}
                              className="h-full w-full object-cover [image-rendering:pixelated]"
                            />
                          ) : (
                            <Server size={17} className="text-white/30" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-white/80">
                            <span
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full',
                                server.online ? 'bg-emerald-400' : 'bg-rose-400/70'
                              )}
                            />
                            {server.name || server.ip}
                          </p>
                          <p className="truncate text-[9.5px] text-white/30">{server.ip}</p>
                          <p className="truncate text-[10px] text-white/45">
                            {server.online
                              ? stripColors(server.motd) || 'Sin descripción'
                              : server.error || 'Sin conexión'}
                          </p>
                          <p className="text-[9px] text-white/25">
                            {server.online
                              ? `${server.players?.online ?? 0}/${server.players?.max ?? 0} jugadores · ${
                                  server.ping ?? 0
                                } ms${server.version ? ` · ${server.version}` : ''}`
                              : '—'}
                          </p>
                        </div>
                        <button
                          onClick={() => void quickJoin(server)}
                          disabled={!server.online}
                          className="btn btn-primary shrink-0 px-2.5 py-1.5 text-[10px]"
                        >
                          <Play size={10} fill="currentColor" />
                          Entrar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {tab === 'screenshots' && (
              <section>
                <SectionHeader
                  title="Capturas"
                  description={`${screenshots.length} imagen${screenshots.length === 1 ? '' : 'es'}`}
                  icon={Camera}
                  actions={
                    <>
                      <button
                        onClick={() => void loadScreenshots()}
                        className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                      >
                        <RefreshCw size={12} />
                      </button>
                      <button
                        onClick={() => void window.gear.instances.open(instance.id, 'screenshots')}
                        className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                      >
                        <FolderOpen size={12} />
                        Carpeta
                      </button>
                    </>
                  }
                />
                {screenshots.length === 0 ? (
                  <Empty icon={ImageIcon} text="No hay capturas todavía." />
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {screenshots.map((shot) => (
                      <button
                        key={shot.name}
                        onClick={() => void window.gear.instances.open(instance.id, 'screenshots')}
                        className="group relative overflow-hidden rounded-lg border border-white/[0.07] bg-black/20 text-left"
                        title={shot.name}
                      >
                        <img
                          src={shot.dataUrl}
                          alt={shot.name}
                          className="aspect-video w-full object-cover transition group-hover:scale-[1.03]"
                        />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-2 pb-1 pt-4 text-[9px] text-white/60">
                          {shot.name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

                {tab === 'logs' && (
              <section className="flex flex-col gap-2">
                <SectionHeader
                  title="Log del juego"
                  description={log ? `${log.name} · ${formatBytes(log.size)}` : 'Sin logs todavía'}
                  icon={ScrollText}
                  actions={
                    <>
                      <button
                        onClick={() => void loadLog()}
                        className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                      >
                        <RefreshCw size={12} />
                      </button>
                      <button
                        onClick={() => void window.gear.instances.open(instance.id, 'logs')}
                        className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
                      >
                        <FolderOpen size={12} />
                        Carpeta
                      </button>
                    </>
                  }
                />
                <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-lg bg-rose-400/10 text-rose-300">
                        <Stethoscope size={14} />
                      </span>
                      <div>
                        <h3 className="text-[12px] font-semibold text-white/80">
                          Diagnóstico de crashes
                        </h3>
                        <p className="text-[10px] text-white/30">
                          Analiza el último crash y te dice qué hacer.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={() => void analyze()}
                      disabled={analyzing}
                      className="btn btn-primary px-3 py-1.5 text-[10.5px]"
                    >
                      {analyzing ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Stethoscope size={12} />
                      )}
                      Analizar
                    </button>
                  </div>

                  {analysis && (
                    <div className="mt-3 flex flex-col gap-2">
                      {analysis.findings.map((finding, index) => (
                        <div
                          key={index}
                          className={cn(
                            'rounded-lg border px-3 py-2',
                            finding.severity === 'error'
                              ? 'border-rose-400/20 bg-rose-400/[0.06]'
                              : finding.severity === 'warning'
                                ? 'border-amber-400/20 bg-amber-400/[0.05]'
                                : 'border-sky-400/20 bg-sky-400/[0.05]'
                          )}
                        >
                          <p
                            className={cn(
                              'flex items-center gap-1.5 text-[11px] font-semibold',
                              finding.severity === 'error'
                                ? 'text-rose-200'
                                : finding.severity === 'warning'
                                  ? 'text-amber-200'
                                  : 'text-sky-200'
                            )}
                          >
                            {finding.severity === 'info' ? (
                              <Info size={12} />
                            ) : (
                              <AlertTriangle size={12} />
                            )}
                            {finding.title}
                          </p>
                          <p className="mt-1 text-[10px] leading-relaxed text-white/45">
                            {finding.detail}
                          </p>
                          <p className="mt-1 text-[10px] leading-relaxed text-white/65">
                            <span className="font-semibold">Qué hacer: </span>
                            {finding.action}
                          </p>
                        </div>
                      ))}
                      <p className="text-[9px] text-white/25">
                        {analysis.file} · {new Date(analysis.createdAt).toLocaleString()}
                      </p>
                    </div>
                  )}
                </div>
                {log ? (
                  <pre className="max-h-[46vh] overflow-auto rounded-xl border border-white/10 bg-black/40 p-3 text-[10px] leading-relaxed text-white/55">
                    {log.content || '(vacío)'}
                  </pre>
                ) : (
                  <Empty icon={ScrollText} text="Abre el juego una vez para generar logs/latest.log." />
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {renamingWorld && (
        <Modal
          open
          onClose={() => setRenamingWorld(null)}
          size="md"
          title="Renombrar mundo"
          subtitle={renamingWorld.name}
        >
          <input
            className="input"
            value={renamingWorld.value}
            onChange={(event) =>
              setRenamingWorld({ ...renamingWorld, value: event.target.value })
            }
            maxLength={80}
            autoFocus
          />
          <div className="mt-5 flex justify-end gap-2">
            <button
              onClick={() => setRenamingWorld(null)}
              className="btn btn-ghost px-4 py-2 text-xs"
            >
              Cancelar
            </button>
            <button
              onClick={() => void renameWorld(renamingWorld.name, renamingWorld.value)}
              disabled={!renamingWorld.value.trim()}
              className="btn btn-primary px-4 py-2 text-xs"
            >
              Guardar
            </button>
          </div>
        </Modal>
      )}

      {deletingWorld && (
        <Modal
          open
          onClose={() => setDeletingWorld(null)}
          size="md"
          title="Eliminar mundo"
          subtitle={deletingWorld}
        >
          <p className="text-sm leading-relaxed text-white/60">
            Se borrará la carpeta completa de «{deletingWorld}». Esta acción no se puede deshacer.
            Si quieres conservarlo, crea antes un backup o expórtalo.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              onClick={() => setDeletingWorld(null)}
              className="btn btn-ghost px-4 py-2 text-xs"
            >
              Cancelar
            </button>
            <button
              onClick={() => void deleteWorld(deletingWorld)}
              className="btn btn-danger px-4 py-2 text-xs"
            >
              <Trash2 size={13} />
              Eliminar
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  )
}

function UpdatesPanel({
  label,
  updates,
  checking,
  updating,
  onCheck,
  onApply,
  onApplyAll
}: {
  label: string
  updates: ModUpdate[]
  checking: boolean
  updating: string | null
  onCheck: () => void
  onApply: (update: ModUpdate) => void
  onApplyAll: () => void
}): ReactElement {
  return (
    <section className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-emerald-400/10 text-emerald-300">
            <ArrowUpCircle size={14} />
          </span>
          <div>
            <h3 className="text-[12px] font-semibold text-white/80">
              Actualizaciones de {label}
            </h3>
            <p className="text-[10px] text-white/30">
              {updates.length > 0
                ? `${updates.length} actualización(es) pendiente(s)`
                : 'Comprueba si hay versiones nuevas compatibles'}
            </p>
          </div>
        </div>
        <div className="flex gap-1.5">
          {updates.length > 0 && (
            <button
              onClick={onApplyAll}
              disabled={Boolean(updating)}
              className="btn btn-primary px-3 py-1.5 text-[10.5px]"
            >
              {updating ? <Loader2 size={12} className="animate-spin" /> : null}
              Actualizar todo
            </button>
          )}
          <button
            onClick={onCheck}
            disabled={checking}
            className="btn btn-ghost px-2.5 py-1.5 text-[10.5px]"
          >
            {checking ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Buscar
          </button>
        </div>
      </div>

      {updates.length > 0 && (
        <div className="mt-3 flex flex-col gap-1.5">
          {updates.map((update) => (
            <div
              key={update.fileName}
              className="flex items-center gap-3 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-2"
            >
              <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-black/25">
                {update.iconUrl ? (
                  <img src={update.iconUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Package size={15} className="text-white/30" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold text-white/80">{update.title}</p>
                <p className="text-[9.5px] text-white/35">
                  {update.currentVersion} → <span className="text-emerald-300">{update.latestVersion}</span>
                </p>
              </div>
              <button
                onClick={() => onApply(update)}
                disabled={updating === update.fileName}
                className="btn btn-ghost shrink-0 px-2.5 py-1 text-[10px]"
              >
                {updating === update.fileName ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <ArrowUpCircle size={11} />
                )}
                Actualizar
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  tone
}: {
  icon: LucideIcon
  label: string
  value: string
  tone: string
}): ReactElement {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3">
      <div className="flex items-center gap-1.5">
        <Icon size={12} className={tone} />
        <p className="text-[9px] font-semibold uppercase tracking-wider text-white/30">{label}</p>
      </div>
      <p className="mt-1.5 truncate text-[12.5px] font-semibold text-white/80" title={value}>
        {value}
      </p>
    </div>
  )
}

function QuickCard({
  icon: Icon,
  title,
  description,
  onClick
}: {
  icon: LucideIcon
  title: string
  description: string
  onClick: () => void
}): ReactElement {
  return (
    <button
      onClick={onClick}
      className="group flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-left transition hover:border-[var(--accent)]/30 hover:bg-white/[0.05]"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--accent)]/10 text-[var(--accent)]">
        <Icon size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11.5px] font-semibold text-white/80">{title}</span>
        <span className="block truncate text-[10px] text-white/30">{description}</span>
      </span>
    </button>
  )
}

function SectionHeader({
  title,
  description,
  icon: Icon,
  actions
}: {
  title: string
  description: string
  icon: LucideIcon
  actions?: ReactNode
}): ReactElement {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.05] text-white/40">
          <Icon size={13} />
        </span>
        <div>
          <h3 className="text-[12.5px] font-semibold text-white/80">{title}</h3>
          <p className="text-[10px] text-white/30">{description}</p>
        </div>
      </div>
      {actions && <div className="flex gap-1.5">{actions}</div>}
    </div>
  )
}

function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }): ReactElement {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-white/10 py-8 text-center">
      <Icon size={20} className="text-white/20" />
      <p className="text-[11px] text-white/30">{text}</p>
    </div>
  )
}

function FileList({
  title,
  description,
  files,
  type,
  icons,
  busy,
  onToggle,
  onRemove,
  onAdd,
  onOpen,
  onRefresh
}: {
  title: string
  description: string
  files: InstanceFile[]
  type: InstanceContentType
  icons: Record<string, ModIconInfo>
  busy: string | null
  onToggle: (file: InstanceFile) => void
  onRemove: (file: InstanceFile) => void
  onAdd: () => void
  onOpen: () => void
  onRefresh: () => void
}): ReactElement {
  return (
    <section>
      <SectionHeader
        title={title}
        description={description}
        icon={type === 'mods' ? Package : type === 'shaderpacks' ? Sparkles : Layers}
        actions={
          <>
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
          </>
        }
      />

      {files.length === 0 ? (
        <Empty
          icon={type === 'mods' ? Package : Layers}
          text="No hay archivos todavía. Pulsa «Añadir» para buscar en Modrinth."
        />
      ) : (
        <div className="flex flex-col gap-1.5">
          {files.map((file) => {
            const info = type === 'mods' ? icons[file.name] : undefined
            const icon = file.icon || info?.iconUrl
            return (
              <div
                key={file.name}
                className={cn(
                  'flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 transition hover:bg-white/[0.05]',
                  !file.enabled && 'opacity-45'
                )}
              >
                <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-white/10 bg-black/25">
                  {icon ? (
                    <img src={icon} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Package size={16} className="text-white/30" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[11.5px] font-semibold text-white/80">
                    {info?.title || prettyName(file.name)}
                  </p>
                  <p className="truncate text-[9.5px] text-white/30">
                    {file.name} · {formatBytes(file.size)}
                  </p>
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
            )
          })}
        </div>
      )}
    </section>
  )
}
