import { Background } from './components/Background'
import { Sidebar } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { ProgressPill } from './components/ProgressPill'
import { Toasts } from './components/Toasts'
import { UpdateUI } from './components/UpdateUI'
import { Logo } from './components/Logo'
import { useApp } from './state/AppContext'
import { HomePage } from './pages/Home'
import { lazy, Suspense } from 'react'

// Cada página se carga solo al entrar: el arranque queda más ligero.
const InstancesPage = lazy(() =>
  import('./pages/Instances').then((module) => ({ default: module.InstancesPage }))
)
const StorePage = lazy(() =>
  import('./pages/Store').then((module) => ({ default: module.StorePage }))
)
const AccountPage = lazy(() =>
  import('./pages/Account').then((module) => ({ default: module.AccountPage }))
)
const SettingsPage = lazy(() =>
  import('./pages/Settings').then((module) => ({ default: module.SettingsPage }))
)
const ConsolePage = lazy(() =>
  import('./pages/Console').then((module) => ({ default: module.ConsolePage }))
)
const SkinsPage = lazy(() =>
  import('./pages/Skins').then((module) => ({ default: module.SkinsPage }))
)

function PageFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-3 text-white/35">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[var(--accent)]" />
        <span className="text-[11px]">Cargando…</span>
      </div>
    </div>
  )
}

function CurrentPage({ page }: { page: string }) {
  switch (page) {
    case 'home':
      return <HomePage />
    case 'instances':
      return <InstancesPage />
    case 'store':
      return <StorePage />
    case 'account':
      return <AccountPage />
    case 'skins':
      return <SkinsPage />
    case 'console':
      return <ConsolePage />
    case 'settings':
      return <SettingsPage />
    default:
      return <HomePage />
  }
}

export default function App() {
  const { config, page } = useApp()

  if (!config) {
    return (
      <div className="grid h-screen w-screen place-items-center overflow-hidden bg-[#07070c]">
        <div className="flex flex-col items-center gap-4">
          <Logo size={54} className="animate-pulse" />
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-bold tracking-[0.3em] text-white/70">GEAR</span>
            <span className="text-[10px] tracking-[0.2em] text-white/25">CARGANDO…</span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden">
      <Background />

      <div className="relative z-10 flex h-full min-h-0 flex-col">
        <TitleBar />
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pr-6">
            <div className="mx-auto max-w-[1200px] animate-fade-up pt-3">
              <Suspense fallback={<PageFallback />}>
                <CurrentPage page={page} />
              </Suspense>
            </div>
          </main>
        </div>
      </div>

      {config.settings.customCss && <style>{config.settings.customCss}</style>}
      <ProgressPill />
      <Toasts />
      <UpdateUI />
    </div>
  )
}
