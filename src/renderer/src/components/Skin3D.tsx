import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import {
  IdleAnimation,
  RunningAnimation,
  SkinViewer,
  WalkingAnimation,
  type PlayerAnimation
} from 'skinview3d'

export type SkinAnimation = 'idle' | 'walk' | 'run' | 'none'

export interface SkinViewerHandle {
  resetCamera: () => void
}

interface Props {
  skin: string
  cape?: string | null
  slim: boolean
  outerLayer: boolean
  animation: SkinAnimation
  autoRotate: boolean
}

const ANIMATIONS: Record<Exclude<SkinAnimation, 'none'>, () => PlayerAnimation> = {
  idle: () => new IdleAnimation(),
  walk: () => new WalkingAnimation(),
  run: () => new RunningAnimation()
}

export const Skin3D = forwardRef<SkinViewerHandle, Props>(function Skin3D(
  { skin, cape, slim, outerLayer, animation, autoRotate },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<SkinViewer | null>(null)
  const [failed, setFailed] = useState(false)

  useImperativeHandle(ref, () => ({
    resetCamera: () => viewerRef.current?.resetCameraPose()
  }))

  // Inicializa el visor una sola vez
  useEffect(() => {
    const canvas = canvasRef.current
    const host = hostRef.current
    if (!canvas || !host) return
    let disposed = false

    try {
      const viewer = new SkinViewer({
        canvas,
        width: host.clientWidth || 520,
        height: host.clientHeight || 540,
        fov: 45,
        zoom: 0.7,
        enableControls: true,
        pixelRatio: 'match-device'
      })
      viewer.controls.enablePan = false
      viewer.controls.enableZoom = true
      viewer.controls.zoomSpeed = 0.8
      viewer.controls.minDistance = 18
      viewer.controls.maxDistance = 110
      viewer.autoRotateSpeed = 0.7
      viewer.background = null
      viewerRef.current = viewer

      const resize = new ResizeObserver(() => {
        if (disposed) return
        const width = host.clientWidth
        const height = host.clientHeight
        if (width > 0 && height > 0) viewer.setSize(width, height)
      })
      resize.observe(host)

      return () => {
        disposed = true
        resize.disconnect()
        viewer.dispose()
        viewerRef.current = null
      }
    } catch (error) {
      console.error('[skin] no se pudo iniciar WebGL', error)
      setFailed(true)
      return
    }
  }, [])

  // Textura / modelo
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !skin) return
    void viewer
      .loadSkin(skin, { model: slim ? 'slim' : 'default' })
      .catch(() => setFailed(true))
  }, [skin, slim])

  // Capa
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    if (cape) void viewer.loadCape(cape).catch(() => undefined)
    else viewer.loadCape(null)
  }, [cape])

  useEffect(() => {
    viewerRef.current?.playerObject.skin.setOuterLayerVisible(outerLayer)
  }, [outerLayer])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.autoRotate = autoRotate
  }, [autoRotate])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.animation = animation === 'none' ? null : ANIMATIONS[animation]()
  }, [animation])

  return (
    <div ref={hostRef} className="relative h-full w-full">
      {failed ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
          <img src={skin} alt="Skin" className="h-40 w-40 object-contain [image-rendering:pixelated]" />
          <p className="text-[11px] text-white/35">Vista 3D no disponible en este equipo</p>
        </div>
      ) : (
        <canvas ref={canvasRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      )}
      <div className="pointer-events-none absolute bottom-6 left-1/2 h-6 w-40 -translate-x-1/2 rounded-[50%] bg-black/40 blur-xl" />
    </div>
  )
})
