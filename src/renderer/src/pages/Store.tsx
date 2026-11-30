import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  Heart,
  Loader2,
  Package,
  Search,
  ShoppingBag,
  Sparkles
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Modal } from '../components/Modal'
import { Combobox } from '../components/Combobox'
import { Markdown } from '../components/Markdown'
import {
  CONTENT_LABEL,
  type ContentType,
  type Instance,
  type InstalledContent,
  type MrProject,
  type MrProjectDetail,
  type MrVersion,
  type WorldInfo
} from '../../../shared/types'
import { cn, errorText, formatNumber, timeAgo, usePersistentState } from '../lib/utils'

type Sort = 'relevance' | 'downloads' | 'follows' | 'newest' | 'updated'
const TABS: ContentType[] = ['mod', 'resourcepack', 'shader', 'datapack', 'modpack']
const SORTS: { value: Sort; label: string }[] = [
  { value: 'relevance', label: 'Relevancia' },
  { value: 'downloads', label: 'Más descargados' },
  { value: 'follows', label: 'Más seguidos' },
  { value: 'newest', label: 'Novedades' },
  { value: 'updated', label: 'Actualizados' }
]

export function StorePage() {
  const { instances, toast, focusInstanceId, focusType } = useApp()
  const [tab, setTab] = usePersistentState<ContentType>('gear:store-tab', 'mod')
  const [targetId, setTargetId] = usePersistentState<string>('gear:store-instance', '')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<Sort>('relevance')
  const [results, setResults] = useState<MrProject[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [detail, setDetail] = useState<MrProject | null>(null)
  const requestId = useRef(0)

  useEffect(() => {
    if (focusInstanceId) setTargetId(focusInstanceId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusInstanceId])

  useEffect(() => {
    if (focusType) setTab(focusType)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusType])

  const target: Instance | undefined =
    instances.find((instance) => instance.id === targetId) || instances[0]

  const loader =
    target && target.loader.type !== 'vanilla' && tab === 'mod' ? target.loader.type : undefined

  const search = useCallback(
    async (mode: 'reset' | 'more') => {
      const id = ++requestId.current
      if (mode === 'reset') setLoading(true)
      else setLoadingMore(true)
      try {
        const data = await window.gear.store.search({
          query,
          type: tab,
          mcVersion: target?.mcVersion,
          loader,
          offset: mode === 'more' ? results.length : 0,
          limit: 20,
          sort
        })
        if (id !== requestId.current) return
        setResults((current) => (mode === 'more' ? [...current, ...data.hits] : data.hits))
        setTotal(data.total_hits)
      } catch (error) {
        if (id === requestId.current) toast(errorText(error), 'error')
      } finally {
        if (id === requestId.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [query, tab, target?.mcVersion, loader, sort, results.length, toast]
  )

  useEffect(() => {
    const timer = setTimeout(() => void search('reset'), 320)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tab, sort, target?.id, target?.mcVersion, loader])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Modrinth</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Tienda</h1>
          <p className="mt-1 text-xs text-white/35">
            Mods, texturas, shaders, datapacks y modpacks. Instalación en un clic.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2">
          <Package size={14} className="text-white/35" />
          <div className="text-left">
            <p className="text-[9px] font-semibold uppercase tracking-wider text-white/25">Instalando en</p>
            <p className="max-w-[170px] truncate text-[11.5px] font-medium text-white/70">
              {target ? `${target.name} · ${target.mcVersion}` : 'Sin instancia'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-white/[0.07] bg-black/25 p-1">
          {TABS.map((option) => (
            <button
              key={option}
              onClick={() => setTab(option)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition',
                tab === option
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] shadow-[0_6px_20px_-8px_var(--accent)]'
                  : 'text-white/40 hover:text-white/75'
              )}
            >
              {CONTENT_LABEL[option]}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px] flex-1">
          <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-white/25" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Buscar en ${CONTENT_LABEL[tab].toLowerCase()}…`}
            className="input pl-9"
          />
        </div>

        <div className="relative">
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as Sort)}
            className="input w-[165px] appearance-none pr-8 text-[11.5px]"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown size={14} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/30" />
        </div>

        {instances.length > 1 && (
          <Combobox
            className="w-[210px]"
            value={target?.id || ''}
            onChange={(value) => setTargetId(value)}
            options={instances.map((instance) => ({
              value: instance.id,
              label: instance.name,
              hint: instance.mcVersion
            }))}
            placeholder="Instancia destino"
            searchPlaceholder="Buscar instancia…"
          />
        )}
      </div>

      <div className="flex items-center justify-between text-[11px] text-white/30">
        <p>
          {loading ? 'Buscando…' : `${formatNumber(total)} resultados`}
          {target ? ` para ${target.mcVersion}` : ''}
          {loader ? ` · ${loader}` : ''}
        </p>
        {!target && (
          <p className="text-amber-200/70">Crea una instancia para instalar contenido</p>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {loading &&
          Array.from({ length: 9 }).map((_, index) => (
            <div key={index} className="glass h-[132px] animate-pulse" />
          ))}

        {!loading &&
          results.map((project) => (
            <button
              key={project.project_id}
              data-action="open-project"
              onClick={() => setDetail(project)}
              className="glass card-hover flex flex-col p-3.5 text-left"
            >
              <div className="flex items-start gap-3">
                {project.icon_url ? (
                  <img
                    src={project.icon_url}
                    alt=""
                    className="h-12 w-12 shrink-0 rounded-xl object-cover ring-1 ring-white/10"
                    loading="lazy"
                  />
                ) : (
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/5">
                    <Package size={20} className="text-white/25" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[13px] font-bold text-white/90">{project.title}</h3>
                  <p className="truncate text-[10.5px] text-white/35">por {project.author}</p>
                  <p className="mt-1 flex items-center gap-2 text-[10px] text-white/25">
                    <Download size={10} />
                    {formatNumber(project.downloads)}
                    <Heart size={10} />
                    {formatNumber(project.follows)}
                  </p>
                </div>
              </div>

              <p className="mt-2.5 line-clamp-2 text-[11.5px] leading-relaxed text-white/45">
                {project.description}
              </p>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {project.categories.slice(0, 3).map((category) => (
                  <span key={category} className="chip py-0.5 text-[9.5px]">
                    {category}
                  </span>
                ))}
              </div>
            </button>
          ))}
      </div>

      {!loading && results.length === 0 && (
        <div className="glass flex flex-col items-center justify-center gap-2 py-16 text-center">
          <ShoppingBag size={28} className="text-white/15" />
          <p className="text-sm font-medium text-white/55">Sin resultados</p>
          <p className="max-w-sm text-[11px] text-white/30">
            Prueba otra búsqueda o cambia la versión de la instancia. Algunos mods solo existen para
            versiones concretas.
          </p>
        </div>
      )}

      {!loading && results.length > 0 && results.length < total && (
        <div className="flex justify-center pb-2">
          <button
            onClick={() => void search('more')}
            disabled={loadingMore}
            className="btn btn-ghost px-5 py-2.5 text-xs"
          >
            {loadingMore ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Cargar más
          </button>
        </div>
      )}

      {detail && (
        <ProjectDetailModal
          project={detail}
          target={target}
          type={tab}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  )
}

function ProjectDetailModal({
  project,
  target,
  type,
  onClose
}: {
  project: MrProject
  target: Instance | undefined
  type: ContentType
  onClose: () => void
}) {
  const { toast, refresh, navigate } = useApp()
  const [full, setFull] = useState<MrProjectDetail | null>(null)
  const [versions, setVersions] = useState<MrVersion[]>([])
  const [versionsLoading, setVersionsLoading] = useState(true)
  const [versionId, setVersionId] = useState('')
  const [worlds, setWorlds] = useState<WorldInfo[]>([])
  const [world, setWorld] = useState('')
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState<InstalledContent[]>([])

  const installedType =
    type === 'mod' ? 'mods' : type === 'resourcepack' ? 'resourcepacks' : type === 'shader' ? 'shaderpacks' : null

  useEffect(() => {
    if (!target || !installedType) {
      setInstalled([])
      return
    }
    let active = true
    window.gear.instances
      .installed(target.id, installedType)
      .then((list) => {
        if (active) setInstalled(list)
      })
      .catch(() => {
        if (active) setInstalled([])
      })
    return () => {
      active = false
    }
  }, [target?.id, installedType])

  useEffect(() => {
    let active = true
    window.gear.store
      .project(project.slug || project.project_id)
      .then((data) => {
        if (active) setFull(data)
      })
      .catch(() => undefined)

    const loader =
      target && target.loader.type !== 'vanilla' && type === 'mod' ? target.loader.type : undefined

    setVersionsLoading(true)
    window.gear.store
      .versions(project.slug || project.project_id, { mcVersion: target?.mcVersion, loader })
      .then((list) => {
        if (!active) return
        setVersions(list)
        setVersionId(list[0]?.id || '')
      })
      .catch((error) => {
        if (active) toast(errorText(error), 'error')
      })
      .finally(() => {
        if (active) setVersionsLoading(false)
      })

    if (type === 'datapack' && target) {
      window.gear.instances
        .worlds(target.id)
        .then((list) => {
          if (!active) return
          setWorlds(list)
          setWorld(list[0]?.name || '')
        })
        .catch(() => undefined)
    }

    return () => {
      active = false
    }
  }, [project.slug, project.project_id, target?.id, target?.mcVersion, target?.loader.type, type, toast])

  const selectedVersion = versions.find((version) => version.id === versionId)
  const current = installed.find((item) => item.projectId === project.project_id)
  const installedSelected = Boolean(current && current.versionId === versionId)
  const vanillaMod = type === 'mod' && target?.loader.type === 'vanilla'

  async function install(): Promise<void> {
    if (!target) {
      toast('Primero crea una instancia', 'error')
      return
    }
    if (!versionId) {
      toast('No hay una versión compatible', 'error')
      return
    }
    if (type === 'datapack' && !world) {
      toast('Elige un mundo para el datapack', 'error')
      return
    }
    try {
      setInstalling(true)
      if (type === 'modpack') {
        const result = await window.gear.store.installModpack(versionId, project.title)
        await refresh()
        toast('Modpack instalado. Pulsa Jugar para descargar el resto.', 'success')
        onClose()
        navigate('instances', { instanceId: result.instanceId })
        return
      }
      const files = await window.gear.store.install({
        instanceId: target.id,
        versionId,
        type,
        worldName: type === 'datapack' ? world : undefined
      })
      if (installedType) {
        setInstalled(await window.gear.instances.installed(target.id, installedType).catch(() => []))
      }
      if (files.length === 0) {
        toast(`Ya estaba instalado en ${target.name}`, 'info')
        return
      }
      toast(
        files.length > 1
          ? `${files[0]} ${current ? 'actualizado' : 'instalado'} (+${files.length - 1} dependencias) en ${target.name}`
          : `${files[0]} ${current ? 'actualizado' : 'instalado'} en ${target.name}`,
        'success'
      )
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setInstalling(false)
    }
  }

  const banner = full?.gallery?.find((image) => image.featured)?.url || full?.gallery?.[0]?.url

  return (
    <Modal
      open
      onClose={onClose}
      size="full"
      title={project.title}
      subtitle={`por ${project.author} · ${CONTENT_LABEL[type]}`}
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {banner && (
            <img
              src={banner}
              alt=""
              className="mb-4 max-h-[240px] w-full rounded-xl object-cover ring-1 ring-white/10"
            />
          )}

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="chip">
              <Download size={11} />
              {formatNumber(project.downloads)} descargas
            </span>
            <span className="chip">
              <Heart size={11} />
              {formatNumber(project.follows)}
            </span>
            <span className="chip">Actualizado {timeAgo(project.date_modified)}</span>
            {project.categories.slice(0, 4).map((category) => (
              <span key={category} className="chip text-[var(--accent)]">
                {category}
              </span>
            ))}
          </div>

          {full ? (
            <Markdown>{full.body}</Markdown>
          ) : (
            <div className="flex items-center gap-2 py-6 text-xs text-white/30">
              <Loader2 size={14} className="animate-spin" />
              Cargando descripción…
            </div>
          )}
        </div>

        <aside className="flex h-fit flex-col gap-3 lg:sticky lg:top-0">
          <div className="glass-2 flex flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              {project.icon_url ? (
                <img
                  src={project.icon_url}
                  alt=""
                  className="h-12 w-12 rounded-xl object-cover ring-1 ring-white/10"
                />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-white/5">
                  <Package size={20} className="text-white/25" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold text-white/90">{project.title}</p>
                <p className="text-[10.5px] text-white/35">
                  {target ? `para ${target.name}` : 'sin instancia'}
                </p>
              </div>
            </div>

            {type === 'datapack' && (
              <div>
                <label className="label">Mundo</label>
                {worlds.length === 0 ? (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-100/75">
                    <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                    No hay mundos guardados. Entra al juego una vez para crear uno.
                  </p>
                ) : (
                  <Combobox
                    value={world}
                    onChange={setWorld}
                    options={worlds.map((item) => ({ value: item.name, label: item.name }))}
                    searchPlaceholder="Buscar mundo…"
                  />
                )}
              </div>
            )}

            <div>
              <label className="label">Versión</label>
              {versionsLoading ? (
                <div className="flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-[11px] text-white/30">
                  <Loader2 size={12} className="animate-spin" />
                  Buscando versiones compatibles…
                </div>
              ) : versions.length === 0 ? (
                <p className="rounded-lg border border-rose-400/20 bg-rose-400/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-rose-100/70">
                  Sin versiones compatibles con {target?.mcVersion || 'tu instancia'}
                  {target && target.loader.type !== 'vanilla' ? ` · ${target.loader.type}` : ''}.
                </p>
              ) : (
                <Combobox
                  value={versionId}
                  onChange={setVersionId}
                  options={versions.map((version) => ({
                    value: version.id,
                    label: version.version_number,
                    hint: version.version_type
                  }))}
                  searchPlaceholder="Buscar versión…"
                />
              )}
              {selectedVersion && (
                <p className="mt-1.5 text-[10px] text-white/25">
                  {selectedVersion.game_versions.slice(0, 3).join(', ')}
                  {selectedVersion.game_versions.length > 3 ? '…' : ''} ·{' '}
                  {selectedVersion.loaders.slice(0, 2).join(', ')}
                </p>
              )}
              {current && (
                <p className="mt-1 flex items-center gap-1.5 text-[10px] text-emerald-300/80">
                  <Check size={11} />
                  Instalado: {current.versionNumber}
                  {installedSelected ? ' (esta versión)' : ''}
                </p>
              )}
            </div>

            {vanillaMod && (
              <p className="flex items-start gap-1.5 rounded-lg border border-amber-400/20 bg-amber-400/[0.07] px-2.5 py-2 text-[10.5px] leading-relaxed text-amber-100/75">
                <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                Esta instancia es Vanilla: los mods no se cargarán. Crea una instancia con Fabric,
                Quilt o Forge.
              </p>
            )}

            <button
              onClick={() => void install()}
              disabled={installing || versions.length === 0 || !target || vanillaMod || installedSelected}
              className="btn btn-primary w-full py-2.5 text-xs"
            >
              {installedSelected ? (
                <Check size={14} />
              ) : installing ? (
                <Loader2 size={14} className="animate-spin" />
              ) : type === 'modpack' ? (
                <Package size={14} />
              ) : (
                <Download size={14} />
              )}
              {installedSelected
                ? 'Instalado'
                : type === 'modpack'
                  ? 'Instalar como instancia'
                  : current
                    ? 'Actualizar'
                    : 'Instalar'}
            </button>

            {type === 'modpack' && (
              <p className="text-[10px] leading-relaxed text-white/30">
                Se creará una instancia nueva con el loader y la versión que pida el pack. La primera
                vez que juegues se descargará todo lo necesario.
              </p>
            )}

            <button
              onClick={() =>
                void window.gear.app.openExternal(
                  `https://modrinth.com/${type === 'modpack' ? 'modpack' : type}/${project.slug}`
                )
              }
              className="btn btn-ghost w-full py-2 text-[11px]"
            >
              <ExternalLink size={13} />
              Ver en Modrinth
            </button>
          </div>

          <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[10px] leading-relaxed text-white/25">
            Contenido descargado directamente desde la API oficial de Modrinth. Respeta las licencias
            de cada autor.
          </div>
        </aside>
      </div>
    </Modal>
  )
}
