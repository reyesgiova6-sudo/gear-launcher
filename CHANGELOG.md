# Changelog

Todas las versiones notables de GEAR Launcher.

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
