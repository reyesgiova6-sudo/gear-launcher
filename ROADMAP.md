# Roadmap de GEAR

Las mejoras se publican por lotes. **0.3.0** ya está completo; lo siguiente va en 0.4.0/0.5.0.

## 0.3.0 — completado

### Robustez

- [x] **Actualizador a prueba de fallos**: escribe el ASAR con `original-fs`, valida la cabecera,
      comprueba permisos y PowerShell, espera al script y hace rollback si la versión nueva no arranca.
- [x] **Tests con Vitest** (versiones, utilidades, validación y ASAR) y CI en cada push.
- [x] **Validación IPC con zod** en ajustes, cuentas, instancias, skins, Modrinth y almacenamiento.
- [x] **Error Boundary** con pantalla de recuperación.
- [x] **Descargas reanudables** con `Range` y reintentos exponenciales.
- [x] **Diagnóstico exportable** (ZIP con logs y config sin tokens).

### Rendimiento y acabado

- [x] **Fuentes auto-hospedadas** (sin Google Fonts).
- [x] **Precarga de páginas** al pasar el ratón por el menú.
- [x] **Notificación de bandeja** al cerrar Minecraft.
- [x] **Sandbox del renderer** activado.
- [x] **ESLint + Prettier**.
- [x] **Minecraft 26.x / 1.21.9+**: nativos modernos de LWJGL en el classpath.
- [x] **Instalador in-place**: actualiza sin duplicar la instalación.

### Skins

- [x] **Biblioteca de skins** con varias guardadas y cambio en un clic.
- [x] **Editor 64×64** con pincel, goma, relleno, cuentagotas, paleta, deshacer/rehacer y capas
      base/exterior.

### Distribución

- [x] Manifiestos **winget** y **scoop** generados en cada release.

## 0.4.0 — completado

- [x] **Smart App Control**: el instalador por script conserva el `GEAR.exe` ya permitido y solo
      actualiza `app.asar`.
- [x] **Duplicar instancia**.
- [x] **Exportar/importar instancia** en ZIP.
- [x] **Backups de mundos** con crear, restaurar y eliminar.
- [x] **Lista blanca de dominios** en enlaces externos.

## 0.5.0 — completado

- [x] **Ventana de instancia** con Resumen, Mods, Recursos, Mundos, Capturas, Logs y Ajustes.
- [x] Activar/desactivar y eliminar mods, resource packs y shaders.
- [x] Añadir contenido desde Modrinth filtrado por instancia y tipo.
- [x] Mundos: abrir cada mundo y backups con restaurar.
- [x] Capturas y logs dentro del launcher.
- [x] Notas por instancia.

## 0.6.0 — completado

- [x] **Panel lateral** con iconos y contadores en la ventana de instancia.
- [x] **Iconos reales** de mods (Modrinth), resource packs/shaders (`pack.png`) y mundos (`icon.png`).
- [x] Banner de instancia, tarjetas de resumen y accesos rápidos.

## 0.7.0 — completado

- [x] **Analizador de crashes** con diagnósticos accionables.
- [x] **Actualizar mods** por SHA-1 contra Modrinth, con dependencias.
- [x] Preferencia por versiones estables.

## 0.8.0 — completado

- [x] **Servidores** con ping, MOTD, jugadores y quick play.
- [x] **Grupos de instancias** con filtros.
- [x] **Cambio rápido de cuenta** desde la barra lateral.

## 0.9.0 — completado

- [x] **Gestión de mundos**: renombrar, duplicar, eliminar y exportar.
- [x] **Icono personalizado por instancia**.

## 0.9.1 — completado

- [x] **Actualizaciones de texturas y shaders** por SHA-1.
- [x] **Subpestañas Texturas / Shaders** dentro de Recursos.

## 0.9.2 — completado

- [x] **Tienda sin duplicados**: detecta instalado, muestra Instalado/Actualizar y reemplaza el archivo.
- [x] **Dependencias** comprobadas para no duplicarlas.

## 1.0.0 — completado (parcial)

- [x] **Orden de resource packs** en `options.txt`.
- [x] **Shader activo** en Iris.
- [x] **Discord Rich Presence** configurable.
- [x] **Modo extremo** de RAM con `cmd start` + argfile.
- [x] **Cancelar descargas** activas.

## 1.1.0 — Pendiente

- [ ] **Cola de descargas** con pausar/reanudar.
- [ ] **Virtualizar listas** y cachear iconos/avatares.
- [ ] **i18n ES/EN** y atajos.
- [ ] **Separar `src/main/index.ts`**.
- [ ] **Actualizaciones delta** y canal beta.

## Ideas a evaluar

- Migración a **Tauri 2** si se busca bajar de ~260 MB en bandeja.
- Firma **SignPath Foundation / Certum** para el `setup.exe`.
- Perfiles de JVM por instancia y recomendación de RAM según el equipo.
