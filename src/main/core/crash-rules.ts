import type { CrashFinding } from '../../shared/types'

interface Rule {
  pattern: RegExp
  severity: CrashFinding['severity']
  title: string
  detail: string
  action: string
}

const RULES: Rule[] = [
  {
    pattern: /OutOfMemoryError|Java heap space/i,
    severity: 'error',
    title: 'Se quedó sin memoria (RAM)',
    detail: 'La instancia agotó la memoria asignada a la JVM.',
    action:
      'Sube la RAM de la instancia a 4–6 GB en Ajustes, cierra otros programas y evita shaders muy pesados.'
  },
  {
    pattern: /Failed to locate library: lwjgl\.dll|UnsatisfiedLinkError[^\n]*lwjgl/i,
    severity: 'error',
    title: 'Faltan las librerías nativas de LWJGL',
    detail: 'El juego no encontró lwjgl.dll para tu versión de Minecraft.',
    action:
      'Actualiza GEAR a 0.3.0 o superior. En 26.x/1.21.9+ los nativos se cargan desde el classpath.'
  },
  {
    pattern: /ModResolutionException|Incompatible mod set|requires[^\n]*which is missing/i,
    severity: 'error',
    title: 'Conflicto o dependencia de mods',
    detail: 'Hay un mod que necesita otro que no está instalado, o versiones incompatibles.',
    action:
      'Abre la pestaña Mods, revisa las dependencias y usa «Añadir» para instalar la versión compatible.'
  },
  {
    pattern: /Duplicate mods|duplicate mod|Found duplicate/i,
    severity: 'warning',
    title: 'Mods duplicados',
    detail: 'Hay dos copias del mismo mod cargadas a la vez.',
    action: 'En Mods, elimina una de las copias (suelen terminar en -1.jar o (1).jar).'
  },
  {
    pattern: /UnsupportedClassVersionError|class file version/i,
    severity: 'error',
    title: 'Versión de Java incorrecta',
    detail: 'El mod o Minecraft se compiló para otra versión de Java.',
    action:
      'En Ajustes elige Java 21 para 1.20.5–1.21.4 y Java 25 para 26.x; o deja que GEAR lo detecte.'
  },
  {
    pattern: /NoSuchMethodError|NoClassDefFoundError/i,
    severity: 'warning',
    title: 'Mod incompatible con esta versión',
    detail: 'Un mod llama a código que no existe en tu versión de Minecraft o del loader.',
    action: 'Actualiza ese mod o instala la versión para tu Minecraft/loader.'
  },
  {
    pattern: /Mixin apply failed|MixinTransformerError|MixinException/i,
    severity: 'error',
    title: 'Un mod falló al aplicar Mixin',
    detail: 'Un mod intentó parchear código de Minecraft y no pudo.',
    action:
      'Desactiva el mod que aparece en el log, actualízalo o busca una versión compatible con tu loader.'
  },
  {
    pattern: /GLFW error|Pixel format not accelerated|Failed to create window|WGL/i,
    severity: 'warning',
    title: 'Problema gráfico',
    detail: 'La tarjeta gráfica o los drivers no pudieron crear el contexto de OpenGL.',
    action:
      'Actualiza los drivers de la GPU, fuerza la GPU dedicada en Windows y prueba sin shaders.'
  },
  {
    pattern: /AccessDeniedException|Permission denied|Acceso denegado/i,
    severity: 'warning',
    title: 'Permisos o antivirus',
    detail: 'Un archivo no se pudo leer/escribir por permisos.',
    action:
      'Añade la carpeta de GEAR y la de datos a las exclusiones del antivirus y evita OneDrive para instancias.'
  },
  {
    pattern: /Exception in thread "main"|Game crashed/i,
    severity: 'info',
    title: 'El juego terminó con un error',
    detail: 'Hay una excepción al arrancar, pero no coincide con un patrón conocido.',
    action: 'Revisa el final del log y prueba a desactivar los últimos mods que instalaste.'
  }
]

export function diagnoseCrash(content: string): CrashFinding[] {
  const findings: CrashFinding[] = []
  for (const rule of RULES) {
    if (!rule.pattern.test(content)) continue
    findings.push({
      severity: rule.severity,
      title: rule.title,
      detail: rule.detail,
      action: rule.action
    })
    if (findings.length >= 4) break
  }
  if (findings.length === 0) {
    findings.push({
      severity: 'info',
      title: 'No se detectó un patrón conocido',
      detail: 'El archivo no coincide con los errores más comunes.',
      action:
        'Copia el final del log o exporta el diagnóstico desde Ajustes → Avanzado y compártelo en GitHub.'
    })
  }
  return findings
}
