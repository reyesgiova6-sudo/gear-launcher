## GEAR 0.3.0

> **Si vienes de 0.2.x, instala esta versión una vez a mano.** El actualizador de 0.2.x tenía un bug
> de Electron (`Invalid package`) que impedía descargar la actualización. A partir de 0.3.0 las
> siguientes se aplican solas.

### Corregido

- **Actualizador automático reparado**: escribe el ASAR con `original-fs`, valida el paquete, espera
  al script, hace rollback si la versión nueva no arranca y nunca cierra GEAR si falta PowerShell.
- **Minecraft 26.x / 1.21.9+**: los nativos de LWJGL se cargan desde el classpath; ya no crashea con
  `Failed to locate library: lwjgl.dll`.
- **Instalador in-place**: actualiza la copia existente sin pedir carpeta ni duplicar la instalación.

### Nuevo

- **Biblioteca de skins** con varias skins guardadas y cambio en un clic.
- **Editor de skins 64×64**: pincel, goma, relleno, cuentagotas, paleta, deshacer/rehacer y capas
  base/exterior.
- Diagnóstico exportable, manifiestos winget/scoop, tests, CI, validación IPC, Error Boundary,
  fuentes locales y sandbox del renderer.
