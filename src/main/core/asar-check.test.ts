import { describe, expect, it } from 'vitest'
import { isLoadableAsar } from './asar-check'

function makeAsar(header: unknown): Buffer {
  const json = JSON.stringify(header)
  const jsonLength = Buffer.byteLength(json)
  const padded = jsonLength + ((4 - (jsonLength % 4)) % 4)
  const innerPayload = 4 + padded

  const inner = Buffer.alloc(4 + innerPayload)
  inner.writeUInt32LE(innerPayload, 0)
  inner.writeUInt32LE(jsonLength, 4)
  inner.write(json, 8)

  const outer = Buffer.alloc(8 + inner.length)
  outer.writeUInt32LE(4, 0)
  outer.writeUInt32LE(inner.length, 4)
  inner.copy(outer, 8)
  return outer
}

const validHeader = {
  files: {
    'package.json': { size: 1, offset: '0' },
    out: { files: { main: { files: { 'index.js': { size: 1, offset: '1' } } } } }
  }
}

describe('isLoadableAsar', () => {
  it('acepta un asar con package.json y out/main/index.js', () => {
    expect(isLoadableAsar(makeAsar(validHeader))).toBe(true)
  })

  it('rechaza un buffer que no es asar', () => {
    expect(isLoadableAsar(Buffer.from('no soy un asar'))).toBe(false)
  })

  it('rechaza un asar sin punto de entrada', () => {
    expect(
      isLoadableAsar(makeAsar({ files: { 'package.json': { size: 1, offset: '0' } } }))
    ).toBe(false)
  })

  it('rechaza una cabecera JSON corrupta', () => {
    const buffer = Buffer.alloc(32)
    buffer.writeUInt32LE(4, 0)
    buffer.writeUInt32LE(24, 4)
    buffer.writeUInt32LE(16, 8)
    buffer.writeUInt32LE(12, 12)
    buffer.write('{ roto', 16)
    expect(isLoadableAsar(buffer)).toBe(false)
  })

  it('rechaza una cabecera que se sale del archivo', () => {
    const buffer = Buffer.alloc(12)
    buffer.writeUInt32LE(4, 0)
    buffer.writeUInt32LE(999, 4)
    expect(isLoadableAsar(buffer)).toBe(false)
  })
})
