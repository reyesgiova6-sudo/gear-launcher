import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Boxes,
  Clock3,
  Download,
  FolderOpen,
  Loader2,
  Play,
  Plus,
  Settings2,
  Sparkles,
  Square,
  UserRound,
  Zap
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { LOADER_COLOR, LOADER_LABEL, type MrProject } from '../../../shared/types'
import {
  cn,
  errorText,
  formatNumber,
  formatPlaytime,
  greeting,
  timeAgo,
  usePersistentState
} from '../lib/utils'

export function HomePage() {
  const { config, instances, activeAccount, game, play, navigate, toast } = useApp()
  const [selectedId, setSelectedId] = usePersistentState<string>('gear:selected-instance', '')
  const selected = instances.find((instance) => instance.id === selectedId) || instances[0]
  const [discover, setDiscover] = useState<MrProject[]>([])
  const [discoverLoading, setDiscoverLoading] = useState(false)
  const [optimizing, setOptimizing] = useState(false)

  useEffect(() => {
    if (!selected) return
    let active = true
    // La portada carga primero; Modrinth se pide después para no competir con el arranque.
    const timer = window.setTimeout(() => {
      setDiscoverLoading(true)
      window.gear.store
        .search({
          query: '',
          type: 'mod',
          mcVersion: selected.mcVersion,
          loader: selected.loader.type === 'vanilla' ? undefined : selected.loader.type,
          sort: 'downloads',
          limit: 6
        })
        .then((result) => {
          if (active) setDiscover(result.hits)
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setDiscoverLoading(false)
        })
    }, 1200)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [selected?.id, selected?.mcVersion, selected?.loader.type])

  const busy = game.state === 'preparing' || game.state === 'launching'
  const busyOther = busy && game.instanceId !== selected.id

  async function optimize(): Promise<void> {
    if (!selected) return
    if (selected.loader.type === 'vanilla') {
      toast('El pack de rendimiento necesita Fabric, Quilt, Forge o NeoForge', 'error')
      return
    }
    try {
      setOptimizing(true)
      const result = await window.gear.store.installPerformance(selected.id)
      if (result.installed.length === 0) {
        toast('No hay mods de rendimiento compatibles con esta versión todavía', 'error')
      } else {
        toast(
          `Pack de rendimiento instalado: ${result.installed.length} archivos. Reinicia el juego.`,
          'success'
        )
      }
    } catch (error) {
      toast(errorText(error), 'error')
    } finally {
      setOptimizing(false)
    }
  }

  if (!selected) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center text-center">
        <div className="relative mb-6 grid h-24 w-24 place-items-center rounded-3xl border border-white/10 bg-white/[0.04]">
          <Boxes size={40} className="text-[var(--accent)]" />
          <div className="absolute inset-0 rounded-3xl bg-[var(--accent)]/20 blur-2xl" />
        </div>
        <h1 className="max-w-md text-3xl font-bold tracking-tight text-white">
          Tu próximo mundo empieza aquí
        </h1>
        <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/45">
          Crea una instancia con la versión y el loader que quieras, y luego instala mods, shaders y
          texturas en un clic desde la tienda.
        </p>
        <button onClick={() => navigate('instances')} className="btn btn-primary mt-7 px-6 py-3">
          <Plus size={17} />
          Crear mi primera instancia
        </button>
      </div>
    )
  }

  const running = game.instanceId === selected.id && (game.state === 'running' || busy)
  const totalPlaytime = instances.reduce((sum, instance) => sum + instance.playtimeMs, 0)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">
            {greeting()}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
            {activeAccount ? activeAccount.name : 'Jugador'}
            <span className="text-white/25">, ¿a qué jugamos?</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => navigate('instances')} className="btn btn-ghost px-3.5 py-2 text-xs">
            <Boxes size={14} />
            {instances.length} instancias
          </button>
        </div>
      </div>

      {!activeAccount && (
        <button
          onClick={() => navigate('account')}
          className="flex items-center gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[0.07] px-4 py-3 text-left transition hover:bg-amber-400/[0.11]"
        >
          <UserRound size={17} className="text-amber-300" />
          <p className="flex-1 text-xs text-amber-100/80">
            No has iniciado sesión. Sin cuenta no podrás entrar a servidores.
          </p>
          <span className="text-[11px] font-semibold text-amber-200">Añadir cuenta →</span>
        </button>
      )}

      <section
        className="relative overflow-hidden rounded-3xl border border-white/[0.09] p-7"
        style={{
          background: `radial-gradient(130% 150% at 100% 0%, ${selected.color}3d 0%, transparent 58%), linear-gradient(115deg, rgba(255,255,255,0.055), rgba(255,255,255,0.012))`
        }}
      >
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-[var(--accent)]/10 blur-3xl" />
        <div className="pointer-events-none absolute right-10 top-1/2 hidden -translate-y-1/2 md:block">
          <div className="relative grid h-48 w-48 place-items-center">
            <div className="absolute inset-0 rounded-full border border-white/[0.07]" />
            <div className="absolute inset-6 rounded-full border border-white/[0.05]" />
            <div className="absolute inset-12 rounded-full border border-white/[0.04]" />
            <span
              className="animate-float-slow select-none text-[92px] leading-none drop-shadow-[0_20px_40px_rgba(0,0,0,0.55)]"
              style={{ animationDuration: '10s' }}
            >
              {selected.emoji}
            </span>
          </div>
        </div>

        <div className="relative max-w-[560px]">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="chip border-white/15 bg-white/10 text-white/80">
              Minecraft {selected.mcVersion}
            </span>
            <span
              className="chip border-transparent"
              style={{
                backgroundColor: `${LOADER_COLOR[selected.loader.type]}20`,
                color: LOADER_COLOR[selected.loader.type]
              }}
            >
              {LOADER_LABEL[selected.loader.type]}
              {selected.loader.version ? ` ${selected.loader.version}` : ''}
            </span>
            <span className="chip">
              <Clock3 size={11} />
              {formatPlaytime(selected.playtimeMs)}
            </span>
          </div>

          <h2 className="text-4xl font-bold leading-tight tracking-tight text-white">{selected.name}</h2>
          <p className="mt-2 text-xs text-white/40">
            Última sesión {timeAgo(selected.lastPlayedAt)} · {selected.ramMb / 1024} GB de RAM
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => void play(selected.id)}
              disabled={busyOther}
              className={cn(
                'btn px-6 py-3 text-[13px]',
                running ? 'btn-ghost' : 'btn-primary',
                (busy || busyOther) && 'cursor-wait'
              )}
            >
              {busy ? (
                <Loader2 size={16} className="animate-spin" />
              ) : running ? (
                <Square size={14} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" />
              )}
              {busy ? 'Preparando…' : running ? 'Detener juego' : 'Jugar ahora'}
            </button>
            <button
              onClick={() => void window.gear.instances.open(selected.id)}
              className="btn btn-ghost px-4 py-3 text-[13px]"
            >
              <FolderOpen size={15} />
              Carpeta
            </button>
            <button
              onClick={() => navigate('instances', { instanceId: selected.id })}
              className="btn btn-ghost px-4 py-3 text-[13px]"
            >
              <Settings2 size={15} />
              Configurar
            </button>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass p-4">
          <div className="flex items-center gap-2 text-white/35">
            <Clock3 size={14} />
            <span className="text-[10.5px] font-semibold uppercase tracking-wider">Tiempo jugado</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-white">{formatPlaytime(totalPlaytime)}</p>
          <p className="mt-0.5 text-[11px] text-white/35">en {instances.length} instancias</p>
        </div>

        <button
          onClick={() => navigate('store', { instanceId: selected.id })}
          className="glass card-hover group p-4 text-left"
        >
          <div className="flex items-center gap-2 text-white/35">
            <Sparkles size={14} className="text-[var(--accent)]" />
            <span className="text-[10.5px] font-semibold uppercase tracking-wider">Tienda</span>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[15px] font-semibold text-white">
            Mods, shaders y texturas
            <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
          </p>
          <p className="mt-0.5 text-[11px] text-white/35">
            Todo el catálogo de Modrinth para {selected.mcVersion}
          </p>
        </button>

        <button
          onClick={() => void optimize()}
          disabled={optimizing}
          className="glass card-hover group p-4 text-left disabled:opacity-70"
        >
          <div className="flex items-center gap-2 text-white/35">
            <Zap size={14} className="text-amber-300" />
            <span className="text-[10.5px] font-semibold uppercase tracking-wider">Optimización</span>
            {optimizing && <Loader2 size={12} className="ml-auto animate-spin text-amber-300" />}
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[15px] font-semibold text-white">
            {optimizing ? 'Instalando mods…' : 'Pack de rendimiento'}
            {!optimizing && <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />}
          </p>
          <p className="mt-0.5 text-[11px] text-white/35">
            {selected.loader.type === 'vanilla'
              ? 'Necesita una instancia con Fabric, Quilt o Forge'
              : `Sodium, Lithium, FerriteCore y más · ${config?.settings.aikarFlags ? 'Aikar activo' : 'Aikar desactivado'}`}
          </p>
        </button>
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[13px] font-semibold text-white/75">Tus instancias</h3>
          <button
            onClick={() => navigate('instances')}
            className="text-[11px] font-medium text-white/35 transition hover:text-white"
          >
            Ver todas →
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {instances.slice(0, 4).map((instance) => (
            <button
              key={instance.id}
              onClick={() => setSelectedId(instance.id)}
              className={cn(
                'group flex items-center gap-3 rounded-xl border p-3 text-left transition',
                instance.id === selected.id
                  ? 'border-[var(--accent)]/40 bg-[var(--accent)]/[0.08]'
                  : 'border-white/[0.07] bg-white/[0.03] hover:bg-white/[0.06]'
              )}
            >
              <div
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-xl"
                style={{ backgroundColor: `${instance.color}22` }}
              >
                {instance.emoji}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-semibold text-white/85">{instance.name}</p>
                <p className="text-[10.5px] text-white/35">
                  {instance.mcVersion} · {LOADER_LABEL[instance.loader.type]}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-[13px] font-semibold text-white/75">Descubre mods</h3>
            <p className="text-[11px] text-white/30">
              Populares para {selected.mcVersion} · vía Modrinth
            </p>
          </div>
          <button
            onClick={() => navigate('store', { instanceId: selected.id })}
            className="text-[11px] font-medium text-white/35 transition hover:text-white"
          >
            Abrir tienda →
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {discoverLoading &&
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="glass h-[74px] animate-pulse" />
            ))}
          {!discoverLoading &&
            discover.map((project) => (
              <button
                key={project.project_id}
                onClick={() => navigate('store', { instanceId: selected.id })}
                className="glass card-hover flex items-center gap-3 p-3 text-left"
              >
                {project.icon_url ? (
                  <img
                    src={project.icon_url}
                    alt=""
                    className="h-11 w-11 rounded-lg object-cover ring-1 ring-white/10"
                  />
                ) : (
                  <div className="grid h-11 w-11 place-items-center rounded-lg bg-white/5 text-white/20">
                    <Download size={17} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-semibold text-white/85">{project.title}</p>
                  <p className="truncate text-[10.5px] text-white/35">{project.description}</p>
                </div>
                <span className="shrink-0 text-[10px] text-white/25">
                  {formatNumber(project.downloads)}
                </span>
              </button>
            ))}
          {!discoverLoading && discover.length === 0 && (
            <div className="glass col-span-full flex items-center gap-3 p-4 text-xs text-white/35">
              <Sparkles size={16} className="text-[var(--accent)]" />
              La tienda sigue disponible aunque no haya recomendaciones para esta versión.
              <button
                onClick={() => navigate('store', { instanceId: selected.id })}
                className="ml-auto text-[11px] font-semibold text-white/60 hover:text-white"
              >
                Explorar →
              </button>
            </div>
          )}
        </div>
      </section>

      <p className="pb-2 text-center text-[10px] text-white/20">
        {selected.ramMb / 1024} GB de RAM para {selected.name} · GEAR Launcher
      </p>
    </div>
  )
}
