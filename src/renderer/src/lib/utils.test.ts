import { describe, expect, it } from 'vitest'
import { cn, errorText, formatBytes, formatNumber, formatPlaytime } from './utils'

describe('cn', () => {
  it('junta clases y descarta valores falsos', () => {
    expect(cn('a', false, undefined, 'b', null)).toBe('a b')
  })
})

describe('errorText', () => {
  it('limpia el prefijo de Electron', () => {
    expect(errorText(new Error("Error invoking remote method 'x': Error: falló"))).toBe('falló')
  })

  it('convierte valores desconocidos', () => {
    expect(errorText('boom')).toBe('boom')
  })
})

describe('formatPlaytime', () => {
  it('muestra 0 min por debajo de un minuto', () => {
    expect(formatPlaytime(0)).toBe('0 min')
    expect(formatPlaytime(59_000)).toBe('0 min')
  })

  it('formatea minutos, horas y días', () => {
    expect(formatPlaytime(5 * 60_000)).toBe('5 min')
    expect(formatPlaytime(90 * 60_000)).toBe('1 h 30 min')
    expect(formatPlaytime(26 * 3_600_000)).toBe('1 d 2 h')
  })
})

describe('formatNumber', () => {
  it('abrevia miles y millones', () => {
    expect(formatNumber(999)).toBe('999')
    expect(formatNumber(1_500)).toBe('1.5k')
    expect(formatNumber(2_400_000)).toBe('2.4M')
  })
})

describe('formatBytes', () => {
  it('usa unidades binarias', () => {
    expect(formatBytes(0)).toBe('0 MB')
    expect(formatBytes(1024)).toBe('1 KB')
    expect(formatBytes(1024 ** 3)).toBe('1.00 GB')
  })
})
