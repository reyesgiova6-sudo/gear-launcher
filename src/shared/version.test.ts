import { describe, expect, it } from 'vitest'
import { compareVersions, versionParts } from './version'

describe('versionParts', () => {
  it('quita la v y separa los números', () => {
    expect(versionParts('v0.2.10')).toEqual([0, 2, 10])
  })

  it('trata los sufijos como números', () => {
    expect(versionParts('1.21.4-pre1')).toEqual([1, 21, 4, 0])
  })
})

describe('compareVersions', () => {
  it('detecta la versión mayor', () => {
    expect(compareVersions('0.3.0', '0.2.9')).toBeGreaterThan(0)
    expect(compareVersions('0.2.9', '0.3.0')).toBeLessThan(0)
  })

  it('compara números, no texto', () => {
    expect(compareVersions('0.2.10', '0.2.9')).toBeGreaterThan(0)
  })

  it('ignora el prefijo v', () => {
    expect(compareVersions('v0.2.2', '0.2.2')).toBe(0)
  })

  it('considera iguales las versiones con distinto relleno', () => {
    expect(compareVersions('1.2', '1.2.0')).toBe(0)
  })
})
