/** Lector NBT mínimo para servers.dat (compuesto con listas de compuestos). */
class Reader {
  private offset = 0
  constructor(private readonly buffer: Buffer) {}

  private need(size: number): void {
    if (this.offset + size > this.buffer.length) throw new Error('NBT incompleto')
  }

  u8(): number {
    this.need(1)
    return this.buffer.readUInt8(this.offset++)
  }

  i16(): number {
    this.need(2)
    const value = this.buffer.readInt16BE(this.offset)
    this.offset += 2
    return value
  }

  i32(): number {
    this.need(4)
    const value = this.buffer.readInt32BE(this.offset)
    this.offset += 4
    return value
  }

  i64(): number {
    this.need(8)
    const value = this.buffer.readBigInt64BE(this.offset)
    this.offset += 8
    return Number(value)
  }

  f32(): number {
    this.need(4)
    const value = this.buffer.readFloatBE(this.offset)
    this.offset += 4
    return value
  }

  f64(): number {
    this.need(8)
    const value = this.buffer.readDoubleBE(this.offset)
    this.offset += 8
    return value
  }

  string(): string {
    const length = this.buffer.readUInt16BE(this.offset)
    this.offset += 2
    this.need(length)
    const value = this.buffer.toString('utf8', this.offset, this.offset + length)
    this.offset += length
    return value
  }

  bytes(length: number): Buffer {
    this.need(length)
    const value = this.buffer.subarray(this.offset, this.offset + length)
    this.offset += length
    return value
  }

  readTag(type: number): unknown {
    switch (type) {
      case 1:
        return this.u8()
      case 2:
        return this.i16()
      case 3:
        return this.i32()
      case 4:
        return this.i64()
      case 5:
        return this.f32()
      case 6:
        return this.f64()
      case 7: {
        const length = this.i32()
        return this.bytes(length)
      }
      case 8:
        return this.string()
      case 9: {
        const itemType = this.u8()
        const length = this.i32()
        const list: unknown[] = []
        for (let index = 0; index < length; index++) list.push(this.readTag(itemType))
        return list
      }
      case 10: {
        const compound: Record<string, unknown> = {}
        while (true) {
          const innerType = this.u8()
          if (innerType === 0) break
          const name = this.string()
          compound[name] = this.readTag(innerType)
        }
        return compound
      }
      case 11: {
        const length = this.i32()
        const values: number[] = []
        for (let index = 0; index < length; index++) values.push(this.i32())
        return values
      }
      case 12: {
        const length = this.i32()
        const values: number[] = []
        for (let index = 0; index < length; index++) values.push(this.i64())
        return values
      }
      default:
        throw new Error(`Tipo NBT no soportado: ${type}`)
    }
  }

  readRoot(): unknown {
    const type = this.u8()
    if (type !== 10) throw new Error('La raíz NBT no es un compuesto')
    this.string() // nombre de la raíz
    return this.readTag(10)
  }
}

export function parseNbt(buffer: Buffer): unknown {
  return new Reader(buffer).readRoot()
}
