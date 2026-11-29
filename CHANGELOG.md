# Changelog

Todas las versiones notables de GEAR Launcher.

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
