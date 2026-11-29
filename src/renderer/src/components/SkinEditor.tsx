import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { Eraser, Grid3X3, PaintBucket, Pencil, Pipette, Redo2, RotateCcw, Undo2 } from 'lucide-react'
import { Modal } from './Modal'
import { cn } from '../lib/utils'

const SIZE = 64
const BASE_REGIONS: [number, number, number, number][] = [
  [0, 0, 32, 16],
  [16, 16, 40, 32],
  [40, 16, 56, 32],
  [0, 16, 16, 32],
  [16, 48, 32, 64],
  [32, 48, 48, 64]
]
const OUTER_REGIONS: [number, number, number, number][] = [
  [32, 0, 64, 16],
  [16, 32, 40, 48],
  [40, 32, 56, 48],
  [0, 32, 16, 48],
  [0, 48, 16, 64],
  [48, 48, 64, 64]
]
const PALETTE = [
  '#ffffff',
  '#000000',
  '#8b5cf6',
  '#22d3ee',
  '#34d399',
  '#f59e0b',
  '#f472b6',
  '#ef4444',
  '#3b82f6',
  '#a3e635',
  '#78350f',
  '#f5d0a9'
]

type Tool = 'pencil' | 'eraser' | 'fill' | 'picker'
type Layer = 'base' | 'outer'

function inside(x: number, y: number, layer: Layer): boolean {
  const regions = layer === 'base' ? BASE_REGIONS : OUTER_REGIONS
  return regions.some(([x1, y1, x2, y2]) => x >= x1 && x < x2 && y >= y1 && y < y2)
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const value = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const number = Number.parseInt(value, 16)
  return [(number >> 16) & 255, (number >> 8) & 255, number & 255]
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

interface Props {
  open: boolean
  initial?: string
  initialSlim?: boolean
  accountName?: string
  onClose: () => void
  onSave: (bytes: Uint8Array, slim: boolean, name: string) => Promise<void>
}

export function SkinEditor({
  open,
  initial,
  initialSlim,
  accountName,
  onClose,
  onSave
}: Props): ReactElement {
  const canvas = useRef<HTMLCanvasElement>(null)
  const pixels = useRef<Uint8ClampedArray>(new Uint8ClampedArray(SIZE * SIZE * 4))
  const drawing = useRef(false)
  const [tool, setTool] = useState<Tool>('pencil')
  const [layer, setLayer] = useState<Layer>('base')
  const [color, setColor] = useState('#8b5cf6')
  const [brush, setBrush] = useState(1)
  const [slim, setSlim] = useState(Boolean(initialSlim))
  const [showGrid, setShowGrid] = useState(true)
  const [name, setName] = useState(accountName ? `Skin de ${accountName}` : 'Mi skin')
  const [saving, setSaving] = useState(false)
  const history = useRef<Uint8ClampedArray[]>([])
  const future = useRef<Uint8ClampedArray[]>([])
  const [, force] = useState(0)

  const reset = useCallback(() => {
    pixels.current = new Uint8ClampedArray(SIZE * SIZE * 4)
    history.current = []
    future.current = []
    force((value) => value + 1)
  }, [])

  const render = useCallback(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, SIZE, SIZE)
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels.current), SIZE, SIZE), 0, 0)

    if (showGrid) {
      context.save()
      context.strokeStyle = 'rgba(255,255,255,0.12)'
      context.lineWidth = 0.5
      for (let index = 8; index < SIZE; index += 8) {
        context.beginPath()
        context.moveTo(index + 0.5, 0)
        context.lineTo(index + 0.5, SIZE)
        context.stroke()
        context.beginPath()
        context.moveTo(0, index + 0.5)
        context.lineTo(SIZE, index + 0.5)
        context.stroke()
      }
      context.restore()
    }

    context.save()
    context.strokeStyle = 'rgba(139,92,246,0.9)'
    context.lineWidth = 0.7
    for (const [x1, y1, x2, y2] of layer === 'base' ? BASE_REGIONS : OUTER_REGIONS) {
      context.strokeRect(x1 + 0.5, y1 + 0.5, x2 - x1 - 1, y2 - y1 - 1)
    }
    context.restore()
  }, [layer, showGrid])

  useEffect(() => {
    if (!open) return
    setSlim(Boolean(initialSlim))
    setName(accountName ? `Skin de ${accountName}` : 'Mi skin')
    reset()
    if (!initial) {
      render()
      return
    }
    const image = new Image()
    image.onload = () => {
      const offscreen = document.createElement('canvas')
      offscreen.width = SIZE
      offscreen.height = SIZE
      const context = offscreen.getContext('2d')
      if (!context) return
      context.clearRect(0, 0, SIZE, SIZE)
      context.drawImage(image, 0, 0, SIZE, SIZE)
      pixels.current = context.getImageData(0, 0, SIZE, SIZE).data
      history.current = []
      future.current = []
      render()
      force((value) => value + 1)
    }
    image.src = initial
  }, [open, initial, initialSlim, accountName, reset, render])

  useEffect(() => {
    render()
  }, [render])

  function pushHistory(): void {
    history.current.push(new Uint8ClampedArray(pixels.current))
    if (history.current.length > 40) history.current.shift()
    future.current = []
    force((value) => value + 1)
  }

  function undo(): void {
    const previous = history.current.pop()
    if (!previous) return
    future.current.push(new Uint8ClampedArray(pixels.current))
    pixels.current = previous
    render()
    force((value) => value + 1)
  }

  function redo(): void {
    const next = future.current.pop()
    if (!next) return
    history.current.push(new Uint8ClampedArray(pixels.current))
    pixels.current = next
    render()
    force((value) => value + 1)
  }

  function setPixel(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return
    if (!inside(x, y, layer)) return
    const [r, g, b] = hexToRgb(color)
    const data = pixels.current
    for (let dy = 0; dy < brush; dy++) {
      for (let dx = 0; dx < brush; dx++) {
        const px = x + dx
        const py = y + dy
        if (px >= SIZE || py >= SIZE || !inside(px, py, layer)) continue
        const index = (py * SIZE + px) * 4
        if (tool === 'eraser') {
          data[index] = 0
          data[index + 1] = 0
          data[index + 2] = 0
          data[index + 3] = 0
        } else {
          data[index] = r
          data[index + 1] = g
          data[index + 2] = b
          data[index + 3] = 255
        }
      }
    }
  }

  function floodFill(x: number, y: number): void {
    if (!inside(x, y, layer)) return
    const data = pixels.current
    const start = (y * SIZE + x) * 4
    const target = [data[start], data[start + 1], data[start + 2], data[start + 3]]
    const [r, g, b] = hexToRgb(color)
    const replacement = [r, g, b, 255]
    if (target.every((value, index) => value === replacement[index])) return

    const stack: [number, number][] = [[x, y]]
    const visited = new Uint8Array(SIZE * SIZE)
    while (stack.length) {
      const [cx, cy] = stack.pop()!
      if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE) continue
      const key = cy * SIZE + cx
      if (visited[key] || !inside(cx, cy, layer)) continue
      visited[key] = 1
      const index = key * 4
      if (
        data[index] !== target[0] ||
        data[index + 1] !== target[1] ||
        data[index + 2] !== target[2] ||
        data[index + 3] !== target[3]
      ) {
        continue
      }
      data[index] = replacement[0]
      data[index + 1] = replacement[1]
      data[index + 2] = replacement[2]
      data[index + 3] = replacement[3]
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1])
    }
  }

  function pick(x: number, y: number): void {
    const index = (y * SIZE + x) * 4
    const data = pixels.current
    if (data[index + 3] === 0) return
    setColor(rgbToHex(data[index], data[index + 1], data[index + 2]))
  }

  function position(event: React.PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = event.currentTarget.getBoundingClientRect()
    return [
      Math.floor(((event.clientX - rect.left) / rect.width) * SIZE),
      Math.floor(((event.clientY - rect.top) / rect.height) * SIZE)
    ]
  }

  function down(event: React.PointerEvent<HTMLCanvasElement>): void {
    const [x, y] = position(event)
    if (tool === 'picker') {
      pick(x, y)
      return
    }
    pushHistory()
    drawing.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    if (tool === 'fill') floodFill(x, y)
    else setPixel(x, y)
    render()
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>): void {
    if (!drawing.current) return
    const [x, y] = position(event)
    setPixel(x, y)
    render()
  }

  function clearLayer(): void {
    pushHistory()
    const data = pixels.current
    const regions = layer === 'base' ? BASE_REGIONS : OUTER_REGIONS
    for (const [x1, y1, x2, y2] of regions) {
      for (let y = y1; y < y2; y++) {
        for (let x = x1; x < x2; x++) {
          const index = (y * SIZE + x) * 4
          data[index] = 0
          data[index + 1] = 0
          data[index + 2] = 0
          data[index + 3] = 0
        }
      }
    }
    render()
  }

  async function save(): Promise<void> {
    const offscreen = document.createElement('canvas')
    offscreen.width = SIZE
    offscreen.height = SIZE
    const context = offscreen.getContext('2d')
    if (!context) return
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels.current), SIZE, SIZE), 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => offscreen.toBlob(resolve, 'image/png'))
    if (!blob) return
    const bytes = new Uint8Array(await blob.arrayBuffer())
    try {
      setSaving(true)
      await onSave(bytes, slim, name.trim() || 'Mi skin')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Crear skin" subtitle="Editor 64×64 con capas">
      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="flex flex-1 flex-col items-center gap-2">
          <canvas
            ref={canvas}
            width={SIZE}
            height={SIZE}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={() => {
              drawing.current = false
            }}
            onPointerLeave={() => {
              drawing.current = false
            }}
            className="aspect-square w-full max-w-[460px] touch-none cursor-crosshair rounded-xl border border-white/10 bg-[repeating-conic-gradient(#1a1a24_0%_25%,#101018_0%_50%)] bg-[length:16px_16px] [image-rendering:pixelated]"
          />
          <p className="text-[10px] text-white/30">
            Capa {layer === 'base' ? 'base' : 'exterior'} · pincel {brush}px · clic y arrastra
          </p>
        </div>

        <div className="flex w-full flex-col gap-3 lg:w-[250px]">
          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                ['pencil', 'Pincel', Pencil],
                ['eraser', 'Goma', Eraser],
                ['fill', 'Relleno', PaintBucket],
                ['picker', 'Cuentagotas', Pipette]
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                onClick={() => setTool(value)}
                title={label}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-lg border py-2 text-[9px] font-semibold transition',
                  tool === value
                    ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-white'
                    : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:text-white/70'
                )}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(['base', 'outer'] as const).map((value) => (
              <button
                key={value}
                onClick={() => setLayer(value)}
                className={cn(
                  'rounded-lg border py-2 text-[10.5px] font-semibold transition',
                  layer === value
                    ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-white'
                    : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:text-white/70'
                )}
              >
                {value === 'base' ? 'Capa base' : 'Capa exterior'}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="h-9 w-10 cursor-pointer rounded-lg border border-white/10 bg-transparent"
            />
            <input
              value={color}
              onChange={(event) => setColor(event.target.value)}
              className="input h-9 flex-1 font-mono text-[11px]"
            />
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {PALETTE.map((value) => (
              <button
                key={value}
                onClick={() => setColor(value)}
                style={{ backgroundColor: value }}
                className="aspect-square rounded-md ring-1 ring-white/15 transition hover:scale-110"
              />
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => setBrush((value) => (value === 3 ? 1 : value + 1))}
              className="rounded-lg border border-white/[0.07] bg-white/[0.03] py-2 text-[10.5px] text-white/60 hover:text-white"
            >
              Pincel {brush}px
            </button>
            <button
              onClick={() => setShowGrid((value) => !value)}
              className={cn(
                'flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[10.5px] transition',
                showGrid
                  ? 'border-[var(--accent)]/40 bg-[var(--accent)]/10 text-white'
                  : 'border-white/[0.07] bg-white/[0.03] text-white/40'
              )}
            >
              <Grid3X3 size={12} /> Cuadrícula
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={undo}
              disabled={history.current.length === 0}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] py-2 text-[10.5px] text-white/60 hover:text-white disabled:opacity-30"
            >
              <Undo2 size={12} /> Deshacer
            </button>
            <button
              onClick={redo}
              disabled={future.current.length === 0}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] py-2 text-[10.5px] text-white/60 hover:text-white disabled:opacity-30"
            >
              <Redo2 size={12} /> Rehacer
            </button>
          </div>

          <button
            onClick={clearLayer}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] py-2 text-[10.5px] text-white/45 hover:text-white"
          >
            <RotateCcw size={12} /> Vaciar capa
          </button>

          <div className="grid grid-cols-2 gap-1.5">
            {(['classic', 'slim'] as const).map((value) => (
              <button
                key={value}
                onClick={() => setSlim(value === 'slim')}
                className={cn(
                  'rounded-lg border py-2 text-[10.5px] font-semibold transition',
                  slim === (value === 'slim')
                    ? 'border-[var(--accent)]/50 bg-[var(--accent)]/15 text-white'
                    : 'border-white/[0.07] bg-white/[0.03] text-white/40 hover:text-white/70'
                )}
              >
                {value === 'classic' ? 'Clásica' : 'Slim'}
              </button>
            ))}
          </div>

          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="Nombre de la skin"
            className="input h-9 text-[11px]"
          />

          <button onClick={() => void save()} disabled={saving} className="btn btn-primary py-2.5 text-xs">
            {saving ? 'Guardando…' : 'Guardar en biblioteca'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
