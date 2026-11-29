import { useState } from 'react'
import {
  ArrowRight,
  Check,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  Trash2,
  UserPlus,
  WifiOff
} from 'lucide-react'
import { useApp } from '../state/AppContext'
import { Avatar } from '../components/Sidebar'
import { cn, errorText, timeAgo } from '../lib/utils'

type Mode = 'microsoft' | 'offline'

export function AccountPage() {
  const { config, activeAccount, refresh, toast, navigate } = useApp()
  const [mode, setMode] = useState<Mode>('microsoft')
  const [authBusy, setAuthBusy] = useState(false)
  const [offlineName, setOfflineName] = useState('')

  async function startMicrosoft(): Promise<void> {
    try {
      setAuthBusy(true)
      const account = await window.gear.accounts.microsoft()
      await refresh()
      toast(`Sesión iniciada como ${account.name}`, 'success')
    } catch (error) {
      const message = errorText(error)
      if (/cancel/i.test(message)) toast('Inicio de sesión cancelado', 'info')
      else toast(message, 'error')
    } finally {
      setAuthBusy(false)
    }
  }

  async function createOffline(): Promise<void> {
    try {
      const account = await window.gear.accounts.offline(offlineName)
      await refresh()
      setOfflineName('')
      toast(`Cuenta local "${account.name}" creada`, 'success')
    } catch (error) {
      toast(errorText(error), 'error')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/30">Perfil</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">Cuentas</h1>
        <p className="mt-1 text-xs text-white/35">
          Usa tu cuenta de Microsoft para servidores premium o una cuenta local para probar.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
        <section className="glass flex flex-col p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-white/80">Tus cuentas</h2>
            <span className="chip">{config?.accounts.length || 0}</span>
          </div>

          {config?.accounts.length ? (
            <div className="flex flex-col gap-2">
              {config.accounts.map((account) => {
                const active = account.id === activeAccount?.id
                return (
                  <div
                    key={account.id}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border px-3 py-3 transition',
                      active
                        ? 'border-[var(--accent)]/35 bg-[var(--accent)]/[0.07]'
                        : 'border-white/[0.07] bg-white/[0.025]'
                    )}
                  >
                    <Avatar account={account} size={38} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-white/85">
                        {account.name}
                        {active && <Check size={12} className="text-[var(--accent)]" />}
                      </p>
                      <p className="text-[10.5px] text-white/35">
                        {account.type === 'microsoft' ? 'Microsoft · Premium' : 'Offline · Local'} ·
                        añadida {timeAgo(account.addedAt)}
                      </p>
                    </div>
                    {!active && (
                      <button
                        onClick={async () => {
                          try {
                            await window.gear.accounts.setActive(account.id)
                            await refresh()
                            toast(`Ahora juegas como ${account.name}`, 'success')
                          } catch (error) {
                            toast(errorText(error), 'error')
                          }
                        }}
                        className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[10.5px] font-semibold text-white/55 transition hover:bg-white/10 hover:text-white"
                      >
                        Usar
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          await window.gear.accounts.remove(account.id)
                          await refresh()
                          toast('Cuenta eliminada', 'success')
                        } catch (error) {
                          toast(errorText(error), 'error')
                        }
                      }}
                      className="rounded-lg p-1.5 text-rose-300/40 transition hover:bg-rose-500/10 hover:text-rose-300"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-12 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.03]">
                <UserPlus size={22} className="text-white/25" />
              </div>
              <p className="text-sm font-medium text-white/55">Sin cuentas todavía</p>
              <p className="max-w-[260px] text-[11px] text-white/30">
                Añade una cuenta para guardar tu skin y entrar a servidores.
              </p>
            </div>
          )}

          {activeAccount && (
            <div className="mt-4 overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-br from-white/[0.05] to-transparent p-4">
              <div className="flex items-center gap-4">
                <img
                  src={`https://mc-heads.net/body/${activeAccount.uuid}/right`}
                  alt={activeAccount.name}
                  className="h-28 w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
                  onError={(event) => {
                    ;(event.target as HTMLImageElement).style.display = 'none'
                  }}
                />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-white/25">
                    Vista previa
                  </p>
                  <p className="mt-1 text-lg font-bold text-white">{activeAccount.name}</p>
                  <p className="mt-0.5 text-[11px] text-white/35">
                    {activeAccount.type === 'microsoft'
                      ? 'Skin cargada desde Mojang'
                      : 'Skin de Steve por defecto'}
                  </p>
                  <a
                    href={`https://es.namemc.com/profile/${activeAccount.name}`}
                    onClick={(event) => {
                      event.preventDefault()
                      void window.gear.app.openExternal(`https://namemc.com/profile/${activeAccount.name}`)
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    Ver skins <ArrowRight size={11} />
                  </a>
                  <button
                    onClick={() => navigate('skins')}
                    className="mt-2 ml-3 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[10.5px] font-semibold text-white/65 transition hover:bg-white/10 hover:text-white"
                  >
                    Ver en 3D
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="glass flex flex-col p-5">
          <div className="mb-4 flex rounded-xl border border-white/[0.07] bg-black/25 p-1">
            <button
              onClick={() => setMode('microsoft')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold transition',
                mode === 'microsoft'
                  ? 'bg-white/10 text-white'
                  : 'text-white/40 hover:text-white/70'
              )}
            >
              <ShieldCheck size={14} />
              Microsoft
            </button>
            <button
              onClick={() => setMode('offline')}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-semibold transition',
                mode === 'offline' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
              )}
            >
              <WifiOff size={14} />
              Offline
            </button>
          </div>

          {mode === 'microsoft' ? (
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] leading-relaxed text-white/45">
                Se abrirá la ventana oficial de Microsoft. Elige la cuenta de Xbox con Minecraft Java,
                autoriza el acceso y la ventana se cerrará sola: volverás aquí con la sesión iniciada.
              </p>

              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] px-3 py-2.5">
                <ShieldCheck size={15} className="mt-0.5 shrink-0 text-emerald-300/80" />
                <p className="text-[10.5px] leading-relaxed text-emerald-100/60">
                  La contraseña se escribe únicamente en los servidores de Microsoft. GEAR nunca la ve
                  ni la guarda; solo recibe un token de acceso cifrado.
                </p>
              </div>

              <button
                onClick={() => void startMicrosoft()}
                disabled={authBusy}
                className="btn btn-primary w-full py-3 text-xs"
              >
                {authBusy ? <Loader2 size={15} className="animate-spin" /> : <LogIn size={15} />}
                {authBusy ? 'Esperando en la ventana de Microsoft…' : 'Iniciar sesión con Microsoft'}
              </button>

              <p className="text-center text-[10px] leading-relaxed text-white/25">
                Se abre una ventana aparte. Si no la ves, revisa la barra de tareas.
              </p>

              <details className="mt-1 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
                <summary className="cursor-pointer list-none text-[11px] font-semibold text-white/55">
                  ¿Problemas para iniciar sesión?
                </summary>
                <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-4 text-[10.5px] leading-relaxed text-white/40">
                  <li>La cuenta debe tener Minecraft Java comprado y un perfil de Xbox creado.</li>
                  <li>Si es una cuenta infantil, un adulto debe añadirla a su grupo familiar.</li>
                  <li>Cierra la ventana, espera unos segundos y vuelve a intentarlo.</li>
                  <li>Desactiva VPN, proxy o bloqueadores que interfieran con Microsoft.</li>
                  <li>También puedes jugar con una cuenta offline desde la pestaña Offline.</li>
                </ul>
              </details>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-[11.5px] leading-relaxed text-white/45">
                Las cuentas offline no validan contra Mojang. Sirven para jugar en un solo jugador y
                en servidores sin modo online. No podrás entrar a servidores premium.
              </p>
              <div>
                <label className="label">Nombre de jugador</label>
                <input
                  value={offlineName}
                  onChange={(event) => setOfflineName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void createOffline()
                  }}
                  placeholder="Steve"
                  maxLength={16}
                  className="input"
                />
                <p className="mt-1.5 text-[10px] text-white/25">3–16 caracteres: letras, números y _</p>
              </div>
              <button onClick={() => void createOffline()} className="btn btn-primary w-full py-2.5 text-xs">
                <UserPlus size={14} />
                Crear cuenta local
              </button>

              <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-400/15 bg-amber-400/[0.05] px-3 py-2.5">
                <KeyRound size={14} className="mt-0.5 shrink-0 text-amber-300/70" />
                <p className="text-[10.5px] leading-relaxed text-amber-100/60">
                  Tu UUID se genera localmente a partir del nombre. Dos jugadores con el mismo
                  nombre tendrán el mismo UUID.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[10.5px] leading-relaxed text-white/30">
        Los tokens se guardan cifrados con el almacén seguro del sistema (DPAPI en Windows) y nunca
        salen de esta computadora. GEAR no envía credenciales a ningún servidor propio.
      </div>
    </div>
  )
}
