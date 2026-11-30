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

## 0.7.0 — Lote 5

- [ ] **Modo extremo**: cerrar GEAR al jugar y reabrir al salir con un vigilante ligero.
- [ ] **Virtualizar listas** y cachear iconos/avatares en disco.
- [ ] **Varias cuentas** con cambio rápido en la barra lateral.
- [ ] **Actualizar mods instalados** (detección por hash + última versión compatible).
- [ ] **Lista de servidores** con ping, MOTD y jugadores online.
- [ ] **Galería de capturas** a pantalla completa y gestión avanzada de shaders.
- [ ] **i18n ES/EN**, atajos de teclado y accesibilidad.
- [ ] **Crash reporter local opcional** con consentimiento.
- [ ] **Separar `src/main/index.ts`** en módulos.
- [ ] **Actualizaciones delta** y **canal beta/estable**.

## Ideas a evaluar

- Migración a **Tauri 2** si se busca bajar de ~260 MB en bandeja.
- Firma **SignPath Foundation / Certum** para el `setup.exe`.
- Perfiles de JVM por instancia y recomendación de RAM según el equipo.
