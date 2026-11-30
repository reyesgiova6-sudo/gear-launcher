# Changelog

Todas las versiones notables de GEAR Launcher.

## 1.0.1 — 2026-11-30

### Añadido

- Comando interno `--export-launch-plan=<instancia>` para el PoC de **Rust + Tauri**: prepara el
  lanzamiento y escribe el plan (Java, argumentos y carpeta) sin abrir la interfaz.
- Sin cambios visibles para usuarios de la versión Electron.

## 1.0.0 — 2026-11-29

### Añadido

- **Orden de resource packs** en `options.txt`: sube/baja texturas y se guarda el orden real que usa
  Minecraft.
- **Shader activo**: elige el shader que cargará Iris desde la pestaña Shaders; opción «Ninguno».
- **Discord Rich Presence**: muestra la instancia y el tiempo jugado. Requiere pegar el
  **Application ID** de una app de Discord (Ajustes → Discord).
- **Modo extremo de RAM**: cierra GEAR por completo al arrancar Minecraft usando un argfile y
  `cmd start`; el juego sigue abierto sin consumir la RAM del launcher.
- **Cancelar descargas**: botón X en el progreso; aborta la instalación en curso.

### Pendiente para 1.1.0

- Cola de descargas con **pausar/reanudar** (la 1.0.0 cancela, no pausa).
- Virtualizar listas y caché de iconos en disco.
- i18n ES/EN, separar `src/main/index.ts` y actualizaciones delta.

## 0.9.2 — 2026-11-29

### Corregido

- **La tienda ya no duplica contenido**: antes de instalar identifica los proyectos de Modrinth que
  ya están en la instancia (por SHA-1).
- Si el proyecto ya está en la **misma versión**, el botón muestra **Instalado** y no descarga nada.
- Si hay otra versión seleccionada, muestra **Actualizar** y elimina el archivo anterior al instalar
  la nueva.
- Las **dependencias requeridas** también se comprueban: se descargan si faltan y no se duplican.
- El aviso de instalación indica si se instaló o actualizó y cuántas dependencias se añadieron.

## 0.9.1 — 2026-11-29

### Añadido

- **Actualizaciones de resource packs y shaders** por SHA-1 contra Modrinth, igual que los mods.
- **Recursos separado en subpestañas**: Texturas y Shaders, cada una con su lista, contador y panel
  de actualizaciones.
- Actualizar uno o todos; los shaders y texturas no descargan dependencias.

## 0.9.0 — 2026-11-29

### Añadido

- **Gestión de mundos**: renombrar, duplicar, eliminar y exportar a ZIP desde la pestaña Mundos.
- **Icono personalizado por instancia**: sube un PNG/JPG y GEAR lo recorta a 64×64; se usa en la
  tarjeta y en el banner en lugar del emoji.
- Los iconos personalizados se incluyen al exportar/importar la instancia.

## 0.8.0 — 2026-11-29

### Añadido

- **Servidores**: lee `servers.dat` de cada instancia, muestra icono, MOTD, jugadores, ping y
  versión, y permite **Entrar** directamente (quick play en 1.20+/26.x, `--server` en versiones
  anteriores).
- **Grupos de instancias**: campo de grupo en el formulario y filtros por grupo en la biblioteca.
- **Cambio rápido de cuenta** desde el avatar de la barra lateral, con avatares y marca de la cuenta
  activa.

## 0.7.0 — 2026-11-29

### Añadido

- **Analizador de crashes**: lee el último `crash-reports/*.txt` o `latest.log` y detecta falta de RAM,
  `lwjgl.dll`, conflictos/dependencias de mods, duplicados, Java incorrecta, Mixin, problemas de GPU
  y permisos. Muestra qué hacer en la pestaña **Logs**.
- **Actualizaciones de mods**: compara el SHA-1 de cada `.jar` con Modrinth, muestra las versiones
  nuevas compatibles con tu Minecraft/loader y permite actualizar uno o todos.
- **Dependencias**: al actualizar, descarga las dependencias requeridas que falten.
- Prefiere versiones estables; usa beta/alpha solo si el mod no tiene release para esa versión.

## 0.6.0 — 2026-11-29

### Mejorado

- **Ventana de instancia rediseñada**: panel lateral con iconos y contadores, banner de la instancia
  y accesos rápidos.
- **Iconos reales**: mods desde Modrinth (por hash SHA-1), `pack.png` de resource packs y shaders, e
  `icon.png` de los mundos.
- Miniaturas de capturas y log integrado más limpios.
- Acciones más claras: Jugar, Carpeta y Editar siempre visibles.

## 0.5.0 — 2026-11-29

### Añadido

- **Ventana de instancia completa** (estilo Prism): Resumen, Mods, Recursos, Mundos, Capturas,
  Logs y Ajustes.
- **Mods**: activar/desactivar, eliminar y añadir desde Modrinth filtrado por la instancia.
- **Resource packs y shaders**: listar, activar/desactivar, eliminar y añadir.
- **Mundos**: abrir cada mundo y gestionar backups (crear, restaurar, eliminar).
- **Capturas**: miniaturas de las screenshots de la instancia.
- **Logs**: ver `logs/latest.log` sin salir del launcher.
- **Notas** por instancia.

## 0.4.1 — 2026-11-29

### Corregido

- **Carpetas de instancia legibles**: antes se usaba el UUID interno
  (`instances/ca2e8d14-...`). Ahora se usa el nombre, por ejemplo `instances/fabric-26-3`.
- Las instancias existentes se **renombran automáticamente** al arrancar, conservando mods, mundos,
  configs y backups.
- Si ya existe una carpeta con ese nombre, se añade `-2`, `-3`… sin sobrescribir nada.

## 0.4.0 — 2026-11-29

### Corregido

- **Smart App Control**: el instalador por script conserva tu `GEAR.exe` actual (el que Windows ya
  permite) y solo actualiza el código (`app.asar`), evitando el bloqueo del ejecutable nuevo.
- **Instalador NSIS**: actualiza en el mismo sitio y conserva el ejecutable existente.
- El actualizador automático nunca reemplaza `GEAR.exe`, así que no vuelve a pasar por SAC.

### Añadido

- **Duplicar instancia** con sus mods, configs y mundos.
- **Exportar/importar instancia** en un ZIP con metadatos.
- **Backups de mundos**: crear, listar, restaurar y borrar, con copia automática antes de restaurar.
- **Lista blanca de dominios** para abrir enlaces externos de forma segura.

> Smart App Control sigue bloqueando el `setup.exe` sin firmar en instalaciones nuevas. Para eso
> hace falta firma real (SignPath/Certum); el instalador por script es la alternativa.

## 0.3.0 — 2026-11-29

### Corregido (importante)

- **El actualizador automático ya funciona**: Electron interceptaba `fs` en rutas `.asar` y la
  descarga fallaba con «Invalid package». Ahora se escribe con `original-fs`, se valida la cabecera
  del ASAR y se comprueba el hash antes de tocar nada.
- **Nunca se cierra GEAR si el script no arrancó**: handshake con el actualizador, permisos de
  escritura, PowerShell y detección de WDAC/AppLocker.
- **Rollback automático**: si la versión nueva no arranca en 6 s, se restaura la anterior y se crea
  `Recuperar-GEAR.cmd`.
- **Minecraft 26.x / 1.21.9+**: los nativos modernos de LWJGL se cargan desde el classpath. Antes
  fallaba con `Failed to locate library: lwjgl.dll`.
- **El instalador actualiza en el mismo sitio**: ya no pregunta carpeta ni crea una segunda copia;
  detecta la instalación existente.

### Añadido

- **Biblioteca de skins**: guarda varias skins, cámbialas con un clic y bórralas.
- **Editor de skins 64×64**: pincel, goma, relleno, cuentagotas, tamaños de pincel, paleta,
  deshacer/rehacer, cuadrícula y edición por **capa base / capa exterior**.
- **Diagnóstico exportable** en Ajustes → Avanzado (ZIP con logs y configuración sin tokens).
- **Manifiestos winget y scoop** generados en cada release.
- Tests con **Vitest**, validación IPC con **zod**, **Error Boundary** y CI en cada push.
- Fuentes locales (sin Google Fonts), precarga de páginas y sandbox del renderer.
- ESLint + Prettier.

## 0.2.2 — 2026-11-29

### Añadido

- **Modo bandeja**: al jugar, la ventana se destruye para liberar la memoria de Chromium (~100 MB) y
  se recrea sola al cerrar Minecraft. Icono de bandeja con Abrir, Detener Minecraft y Salir.
- Selector **Ajustes → Al jugar**: Cerrar a bandeja, Minimizar o Mantener abierto.
- Medición de **RAM del launcher** en Ajustes → Acerca de GEAR.
- Autoprueba `npm run selftest:tray` que mide el ciclo de ventana y el ahorro real.

### Mejorado

- **Carga diferida** de Instancias, Tienda, Cuenta, Ajustes, Consola y Skins.
- Las recomendaciones de Modrinth se piden después del primer render.
- El cierre de la ventana ya no retiene el proceso de la interfaz.

## 0.2.1 — 2026-11-29

### Añadido

- **Instalador NSIS** (`GEAR-0.2.1-setup.exe`) además del portable.
- **Instalador por PowerShell** para equipos con WDAC/AppLocker.
- **Firma Authenticode** con certificado local y flujo para SignPath/Certum.
- `SHA256SUMS.txt` en cada release.

### Mejorado

- Las notas de actualización se renderizan con Markdown.
- Descargar skin usa la copia recién subida (sin esperar la propagación de Mojang).
- Primera actualización automática real desde 0.2.0.

### Corregido

- Nombre del ZIP en la release y algunos textos.

## 0.2.0 — 2026-11-29

### Añadido

- **Skins 3D**: visor con rotación, zoom, capas y animaciones (quieto, caminar, correr).
- **Subida de skins**: selector o arrastrar y soltar PNG 64×64, modelo clásico/slim, directo a Mojang.
- **Descarga y restablecimiento** de skin desde el launcher.
- **Actualizaciones automáticas**: descarga `app.asar` desde GitHub Releases, verifica SHA-256 y se
  reinicia sin desinstalar ni perder datos.
- **Carpeta de datos configurable** con migración entre discos, progreso y comprobación de espacio.
- **Inicio de sesión Microsoft sin Client ID**, con ventana oficial y selección de cuenta.
- **Pack de rendimiento** con dependencias automáticas desde Modrinth.
- Comprobación manual de actualizaciones en Ajustes.

### Mejorado

- Flujo de Microsoft corregido (`scope` al canjear el código y ticket Xbox correcto).
- Sesión de Microsoft limpia en cada intento.
- Rutas dinámicas para instancias, versiones, assets y Java.
- README, capturas y publicación en GitHub.

## 0.1.0

- Lanzador base de Minecraft Java.
- Vanilla, Fabric, Quilt, Forge y NeoForge.
- Detección y descarga de Java.
- Tienda Modrinth y modpacks.
- Instancias aisladas y personalización.
