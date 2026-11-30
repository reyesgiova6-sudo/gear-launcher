import { describe, expect, it } from 'vitest'
import { parseNbt } from './nbt'

function tagString(name: string, value: string): Buffer {
  const nameBuffer = Buffer.from(name, 'utf8')
  const valueBuffer = Buffer.from(value, 'utf8')
  return Buffer.concat([
    Buffer.from([8]),
    Buffer.from([(nameBuffer.length >> 8) & 0xff, nameBuffer.length & 0xff]),
    nameBuffer,
    Buffer.from([(valueBuffer.length >> 8) & 0xff, valueBuffer.length & 0xff]),
    valueBuffer
  ])
}

function buildServersDat(): Buffer {
  const entry = Buffer.concat([
    tagString('name', 'Test Server'),
    tagString('ip', 'play.example.com'),
    Buffer.from([0])
  ])
  return Buffer.concat([
    Buffer.from([10, 0, 0]), // raíz compuesta sin nombre
    Buffer.from([9, 0, 7]),
    Buffer.from('servers', 'utf8'),
    Buffer.from([10, 0, 0, 0, 1]), // lista de compuestos, 1 elemento
    entry,
    Buffer.from([0])
  ])
}

describe('parseNbt', () => {
  it('lee una lista de servidores con nombre e IP', () => {
    const parsed = parseNbt(buildServersDat()) as {
      servers: { name: string; ip: string }[]
    }
    expect(parsed.servers).toHaveLength(1)
    expect(parsed.servers[0]).toEqual({ name: 'Test Server', ip: 'play.example.com' })
  })

  it('falla con datos incompletos', () => {
    expect(() => parseNbt(Buffer.from([10, 0, 0, 8]))).toThrow()
  })
})
