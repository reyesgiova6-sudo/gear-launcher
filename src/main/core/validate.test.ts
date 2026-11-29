import { describe, expect, it } from 'vitest'
import {
  createInstanceSchema,
  folderSchema,
  offlineNameSchema,
  parseInput,
  safeFileNameSchema,
  settingsPatchSchema,
  skinUploadSchema
} from './validate'

describe('parseInput', () => {
  it('acepta un parche de ajustes válido', () => {
    expect(parseInput(settingsPatchSchema, { playBehavior: 'tray' })).toEqual({
      playBehavior: 'tray'
    })
  })

  it('rechaza un comportamiento desconocido', () => {
    expect(() => parseInput(settingsPatchSchema, { playBehavior: 'otro' })).toThrow(/Datos inválidos/)
  })

  it('rechaza RAM fuera de rango', () => {
    expect(() => parseInput(settingsPatchSchema, { defaultRamMb: 10 })).toThrow(/Datos inválidos/)
  })

  it('normaliza el nombre offline', () => {
    expect(parseInput(offlineNameSchema, '  Steve_01 ')).toBe('Steve_01')
  })

  it('rechaza nombres offline inválidos', () => {
    expect(() => parseInput(offlineNameSchema, 'ab')).toThrow(/Datos inválidos/)
    expect(() => parseInput(offlineNameSchema, 'steve!')).toThrow(/Datos inválidos/)
  })

  it('bloquea path traversal en nombres de archivo', () => {
    expect(() => parseInput(safeFileNameSchema, '../evil.jar')).toThrow(/Datos inválidos/)
    expect(() => parseInput(safeFileNameSchema, '..\\evil.jar')).toThrow(/Datos inválidos/)
    expect(parseInput(safeFileNameSchema, 'sodium-0.6.jar')).toBe('sodium-0.6.jar')
  })

  it('solo permite subcarpetas conocidas', () => {
    expect(parseInput(folderSchema, 'mods')).toBe('mods')
    expect(() => parseInput(folderSchema, '../../Windows')).toThrow(/Datos inválidos/)
  })

  it('limita las skins a 2 MB', () => {
    const small = new Uint8Array(64 * 64 * 4)
    expect(parseInput(skinUploadSchema, { accountId: 'a', bytes: small, variant: 'classic' })).toBeTruthy()
    const huge = new Uint8Array(2 * 1024 * 1024 + 1)
    expect(() =>
      parseInput(skinUploadSchema, { accountId: 'a', bytes: huge, variant: 'slim' })
    ).toThrow(/Datos inválidos/)
  })

  it('valida la creación de instancias', () => {
    const input = { name: 'Mi mundo', mcVersion: '1.21.4', loader: 'fabric' }
    expect(parseInput(createInstanceSchema, input)).toMatchObject(input)
    expect(() => parseInput(createInstanceSchema, { ...input, loader: 'paper' })).toThrow(
      /Datos inválidos/
    )
    expect(() => parseInput(createInstanceSchema, { ...input, name: '' })).toThrow(/Datos inválidos/)
  })
})
