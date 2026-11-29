import { describe, expect, it } from 'vitest'
import { slugify } from './slug'

describe('slugify', () => {
  it('convierte nombres con acentos y espacios', () => {
    expect(slugify('Mi Mundo Épico')).toBe('mi-mundo-epico')
    expect(slugify('Fabric 26.3')).toBe('fabric-26-3')
  })

  it('elimina símbolos y espacios sobrantes', () => {
    expect(slugify('  ¡Hola, mundo!  ')).toBe('hola-mundo')
  })

  it('usa un nombre por defecto si no queda nada', () => {
    expect(slugify('🔥🔥🔥')).toBe('instancia')
    expect(slugify('   ')).toBe('instancia')
  })

  it('limita la longitud', () => {
    expect(slugify('a'.repeat(80)).length).toBe(40)
  })

  it('conserva números y guiones', () => {
    expect(slugify('Forge 1.20.1 - Test')).toBe('forge-1-20-1-test')
  })
})
