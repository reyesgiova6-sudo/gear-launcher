import { describe, expect, it } from 'vitest'
import { diagnoseCrash } from './crash-rules'

describe('diagnoseCrash', () => {
  it('detecta falta de RAM', () => {
    const findings = diagnoseCrash('java.lang.OutOfMemoryError: Java heap space')
    expect(findings[0].title).toMatch(/sin memoria/i)
    expect(findings[0].action).toMatch(/RAM/i)
  })

  it('detecta el fallo de LWJGL', () => {
    const findings = diagnoseCrash(
      'java.lang.UnsatisfiedLinkError: Failed to locate library: lwjgl.dll'
    )
    expect(findings[0].title).toMatch(/LWJGL/i)
    expect(findings[0].action).toMatch(/Actualiza GEAR/i)
  })

  it('detecta conflictos de mods', () => {
    const findings = diagnoseCrash(
      'net.fabricmc.loader.impl.FormattedException: ModResolutionException: requires fabric-api'
    )
    expect(findings[0].title).toMatch(/dependencia|conflicto/i)
  })

  it('detecta Java incorrecta', () => {
    const findings = diagnoseCrash('java.lang.UnsupportedClassVersionError: class file version 65')
    expect(findings[0].title).toMatch(/Java/i)
  })

  it('devuelve un diagnóstico genérico si no hay patrón', () => {
    const findings = diagnoseCrash('todo bien pero algo falló')
    expect(findings[0].severity).toBe('info')
  })

  it('no repite más de cuatro hallazgos', () => {
    const findings = diagnoseCrash(
      'OutOfMemoryError Failed to locate library: lwjgl.dll ModResolutionException UnsupportedClassVersionError Mixin apply failed'
    )
    expect(findings.length).toBeLessThanOrEqual(4)
  })
})
