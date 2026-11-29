import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SIZE = 256
const SS = 4 // supersampling

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)
  return Buffer.concat([length, body, crc])
}

function encodePng(width, height, rgba) {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v))
const mix = (a, b, t) => a + (b - a) * t
const smooth = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function roundedRect(x, y, size, radius) {
  const cx = Math.abs(x - size / 2) - (size / 2 - radius)
  const cy = Math.abs(y - size / 2) - (size / 2 - radius)
  const dx = Math.max(cx, 0)
  const dy = Math.max(cy, 0)
  return Math.hypot(dx, dy) + Math.min(Math.max(cx, cy), 0) - radius
}

function sample(px, py) {
  // background
  const bg = roundedRect(px, py, SIZE, 58)
  if (bg > 0) return [0, 0, 0, 0]

  const t = clamp((px + py) / (SIZE * 2), 0, 1)
  let r = mix(139, 34, t)
  let g = mix(92, 211, t)
  let b = mix(246, 238, t)
  let alpha = 255

  // subtle top highlight
  const highlight = clamp(1 - py / (SIZE * 0.55), 0, 1) * 26
  r = clamp(r + highlight, 0, 255)
  g = clamp(g + highlight, 0, 255)
  b = clamp(b + highlight, 0, 255)

  // gear
  const dx = px - SIZE / 2
  const dy = py - SIZE / 2
  const dist = Math.hypot(dx, dy)
  const angle = Math.atan2(dy, dx)
  const teeth = 8
  const toothWave = Math.pow(Math.max(0, Math.cos(angle * teeth)), 0.42)
  const outer = 62 + 24 * toothWave
  const hole = 27

  const inGear = dist < outer && dist > hole
  if (inGear) {
    r = 255
    g = 255
    b = 255
  }

  // inner shadow ring of the gear hole
  if (dist <= hole && dist > hole - 3) {
    r = 245
    g = 245
    b = 250
  }

  if (dist < hole) {
    // hole shows background but slightly darkened
    const innerT = clamp((px + py) / (SIZE * 2), 0, 1)
    r = mix(30, 20, innerT)
    g = mix(28, 26, innerT)
    b = mix(60, 48, innerT)
  }

  return [r, g, b, alpha]
}

const rgba = Buffer.alloc(SIZE * SIZE * 4)
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    let r = 0
    let g = 0
    let b = 0
    let a = 0
    for (let sy = 0; sy < SS; sy++) {
      for (let sx = 0; sx < SS; sx++) {
        const [sr, sg, sb, sa] = sample(x + (sx + 0.5) / SS, y + (sy + 0.5) / SS)
        r += sr * sa
        g += sg * sa
        b += sb * sa
        a += sa
      }
    }
    const samples = SS * SS
    const alpha = a / samples
    const index = (y * SIZE + x) * 4
    if (alpha > 0) {
      rgba[index] = Math.round(r / a)
      rgba[index + 1] = Math.round(g / a)
      rgba[index + 2] = Math.round(b / a)
      rgba[index + 3] = Math.round(alpha)
    }
  }
}

const png = encodePng(SIZE, SIZE, rgba)

// Windows .ico with an embedded PNG (Vista+)
const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(1, 4)
const entry = Buffer.alloc(16)
entry[0] = 0
entry[1] = 0
entry[2] = 0
entry[3] = 0
entry.writeUInt16LE(1, 4)
entry.writeUInt16LE(32, 6)
entry.writeUInt32LE(png.length, 8)
entry.writeUInt32LE(22, 12)
const ico = Buffer.concat([header, entry, png])

mkdirSync(join(root, 'build'), { recursive: true })
writeFileSync(join(root, 'build', 'icon.png'), png)
writeFileSync(join(root, 'build', 'icon.ico'), ico)
mkdirSync(join(root, 'resources'), { recursive: true })
writeFileSync(join(root, 'resources', 'icon.png'), png)
console.log(`icon.png ${(png.length / 1024).toFixed(1)} KB · icon.ico ${(ico.length / 1024).toFixed(1)} KB`)
