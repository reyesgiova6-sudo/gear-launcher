import { useState } from 'react'
import {
  Boxes,
  Check,
  Home,
  Settings,
  Shirt,
  ShoppingBag,
  Square,
  Terminal,
  UserRound
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useApp, type Page } from '../state/AppContext'
import { cn, errorText } from '../lib/utils'

const NAV: { page: Page; label: string; icon: LucideIcon }[] = [
  { page: 'home', label: 'Inicio', icon: Home },
  { page: 'instances', label: 'Instancias', icon: Boxes },
  { page: 'store', label: 'Tienda', icon: ShoppingBag },
  { page: 'account', label: 'Cuenta', icon: UserRound },
  { page: 'skins', label: 'Skins', icon: Shirt },
  { page: 'console', label: 'Consola', icon: Terminal }
]

// Precarga el chunk al pasar el ratón: la navegación se siente instantánea.
const PREFETCH: Partial<Record<Page, () => Promise<unknown>>> = {
  instances: () => import('../pages/Instances'),
  store: () => import('../pages/Store'),
  account: () => import('../pages/Account'),
  skins: () => import('../pages/Skins'),
  console: () => import('../pages/Console'),
  settings: () => import('../pages/Settings')
}

function prefetch(page: Page): void {
  void PREFETCH[page]?.().catch(() => undefined)
}

export function Sidebar() {
  const { page, navigate, config, activeAccount, refresh, toast, game, stop, appVersion } = useApp()
  const [accountsOpen, setAccountsOpen] = useState(false)
  const running = game.state === 'running' || game.state === 'launching' || game.state === 'preparing'

  return (
    <aside className="relative z-20 flex w-[232px] shrink-0 flex-col gap-1 px-3 pb-3">
      <nav className="flex flex-col gap-1">
        {NAV.map(({ page: target, label, icon: Icon }) => {
          const active = page === target
          return (
            <button
              key={target}
              data-page={target}
              onClick={() => navigate(target)}
              onMouseEnter={() => prefetch(target)}
              onFocus={() => prefetch(target)}
              className={cn(
                'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
                active
                  ? 'bg-white/[0.08] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                  : 'text-white/45 hover:bg-white/[0.04] hover:text-white/80'
              )}
            >
              <span
                className={cn(
                  'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-all',
                  active ? 'bg-[var(--accent)] opacity-100' : 'opacity-0'
                )}
              />
              <Icon
                size={18}
                strokeWidth={2}
                className={active ? 'text-[var(--accent)]' : 'text-white/40 group-hover:text-white/70'}
              />
              {label}
              {target === 'store' && (
                <span className="ml-auto rounded-md bg-[var(--accent)]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--accent)]">
                  new
                </span>
              )}
            </button>
          )
        })}
      </nav>

      <div className="mt-2 h-px bg-white/[0.06]" />

      <button
        data-page="settings"
        onClick={() => navigate('settings')}
        onMouseEnter={() => prefetch('settings')}
        onFocus={() => prefetch('settings')}
        className={cn(
          'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
          page === 'settings'
            ? 'bg-white/[0.08] text-white'
            : 'text-white/45 hover:bg-white/[0.04] hover:text-white/80'
        )}
      >
        <span
          className={cn(
            'absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full transition-all',
            page === 'settings' ? 'bg-[var(--accent)] opacity-100' : 'opacity-0'
          )}
        />
        <Settings
          size={18}
          strokeWidth={2}
          className={page === 'settings' ? 'text-[var(--accent)]' : 'text-white/40 group-hover:text-white/70'}
        />
        Ajustes
      </button>

      <div className="mt-auto flex flex-col gap-2">
        {running && (
          <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.08] px-3 py-2.5">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-semibold text-emerald-200">Minecraft abierto</p>
              <p className="text-[10px] text-emerald-200/50">
                {game.state === 'preparing' ? 'Preparando…' : game.state === 'launching' ? 'Iniciando…' : 'En partida'}
              </p>
            </div>
            <button
              onClick={() => void stop()}
              className="rounded-lg p-1.5 text-emerald-200/60 transition hover:bg-white/10 hover:text-white"
              title="Detener"
            >
              <Square size={13} fill="currentColor" />
            </button>
          </div>
        )}

        <button
          onClick={() => setAccountsOpen((value) => !value)}
          className="glass-2 group flex items-center gap-3 rounded-xl p-2.5 text-left transition hover:bg-white/[0.09]"
        >
          {activeAccount ? (
            <Avatar account={activeAccount} size={34} />
          ) : (
            <div className="grid h-[34px] w-[34px] place-items-center rounded-lg border border-dashed border-white/15 text-white/30">
              <UserRound size={16} />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12.5px] font-semibold text-white/85">
              {activeAccount?.name || 'Sin cuenta'}
            </p>
            <p className="text-[10.5px] text-white/35">
              {activeAccount
                ? activeAccount.type === 'microsoft'
                  ? 'Microsoft · Premium'
                  : 'Offline · Local'
                : 'Inicia sesión para jugar'}
            </p>
          </div>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]/70" />
        </button>

        {accountsOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setAccountsOpen(false)} />
            <div className="absolute bottom-[92px] left-2 right-2 z-50 flex flex-col gap-0.5 rounded-xl border border-white/10 bg-[#0d0d16]/[0.98] p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
              <p className="px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-white/25">
                Cuentas
              </p>
              {config?.accounts.map((account) => (
                <button
                  key={account.id}
                  onClick={async () => {
                    setAccountsOpen(false)
                    if (account.id === activeAccount?.id) return
                    try {
                      await window.gear.accounts.setActive(account.id)
                      await refresh()
                      toast(`Cuenta cambiada a ${account.name}`, 'success')
                    } catch (error) {
                      toast(errorText(error), 'error')
                    }
                  }}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-white/[0.06]"
                >
                  <Avatar account={account} size={26} />
                  <span className="min-w-0 flex-1 truncate text-[11.5px] text-white/75">
                    {account.name}
                  </span>
                  {account.id === activeAccount?.id && (
                    <Check size={13} className="text-[var(--accent)]" />
                  )}
                </button>
              ))}
              {(!config || config.accounts.length === 0) && (
                <p className="px-2 py-2 text-[10.5px] text-white/35">Sin cuentas todavía</p>
              )}
              <div className="my-1 h-px bg-white/[0.06]" />
              <button
                onClick={() => {
                  setAccountsOpen(false)
                  navigate('account')
                }}
                className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] text-white/50 transition hover:bg-white/[0.06] hover:text-white"
              >
                <UserRound size={13} />
                Gestionar cuentas
              </button>
            </div>
          </>
        )}

        <p className="px-1 text-[10px] text-white/20">
          {config?.instances.length || 0} instancias · v{appVersion}
        </p>
      </div>
    </aside>
  )
}

export function Avatar({
  account,
  size = 34
}: {
  account: { name: string; uuid: string; type: string }
  size?: number
}) {
  const [failed, setFailed] = useState(false)

  if (account.type === 'microsoft' && !failed) {
    return (
      <img
        src={`https://mc-heads.net/avatar/${account.uuid}/${size * 2}`}
        width={size}
        height={size}
        alt={account.name}
        className="rounded-lg bg-white/5 object-cover ring-1 ring-white/10"
        style={{ width: size, height: size }}
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <div
      className="grid place-items-center rounded-lg bg-gradient-to-br from-white/20 to-white/5 text-[13px] font-bold text-white/80 ring-1 ring-white/10"
      style={{ width: size, height: size }}
    >
      {account.name.slice(0, 2).toUpperCase()}
    </div>
  )
}
