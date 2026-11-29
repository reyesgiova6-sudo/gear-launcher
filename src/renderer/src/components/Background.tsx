import { useApp } from '../state/AppContext'

export function Background() {
  const { backgroundUrl, config } = useApp()
  const dim = config?.settings.backgroundDim ?? 0.55

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[#07070c]" />

      {backgroundUrl && (
        <img
          src={backgroundUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          style={{ opacity: 1 - dim * 0.65 }}
        />
      )}

      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(160deg, rgba(7,7,12,${0.35 + dim * 0.4}) 0%, rgba(7,7,12,${0.5 + dim * 0.35}) 45%, rgba(7,7,12,${0.75 + dim * 0.2}) 100%)`
        }}
      />

      <div className="absolute -left-40 -top-40 h-[520px] w-[520px] animate-float-slow rounded-full bg-[var(--accent)]/[0.16] blur-[130px]" />
      <div
        className="absolute -bottom-52 right-[-6rem] h-[560px] w-[560px] animate-float-slow rounded-full bg-cyan-400/[0.09] blur-[140px]"
        style={{ animationDelay: '-6s' }}
      />
      <div className="absolute left-1/2 top-1/3 h-[380px] w-[380px] rounded-full bg-fuchsia-500/[0.05] blur-[120px]" />

      <div className="absolute inset-0 bg-grid-faint bg-[length:46px_46px] opacity-[0.5] [mask-image:radial-gradient(ellipse_at_50%_30%,black,transparent_75%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,transparent_20%,#07070c_90%)] opacity-70" />
    </div>
  )
}
