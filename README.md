<p align="center">
  <img src="build/icon.png" width="128" alt="GEAR Launcher" />
</p>

<h1 align="center">GEAR Launcher</h1>

<p align="center">
  <b>Launcher de Minecraft Java para Windows: rápido, bonito, personalizable y con tienda de mods integrada.</b>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versi%C3%B3n-0.4.0-8b5cf6?style=for-the-badge" alt="Versión" />
  <img src="https://img.shields.io/badge/licencia-MIT-22d3ee?style=for-the-badge" alt="Licencia" />
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-34d399?style=for-the-badge" alt="Windows" />
  <img src="https://img.shields.io/badge/Electron-45-47848F?style=for-the-badge" alt="Electron" />
</p>

<p align="center">
  <a href="https://github.com/reyesgiova6-sudo/gear-launcher/releases/latest">
    <img src="https://img.shields.io/badge/Descargar-%C3%BAltima%20versi%C3%B3n-8b5cf6?style=for-the-badge&logo=github" alt="Descargar" />
  </a>
</p>

---

## Capturas

| Inicio | Skins 3D |
| --- | --- |
| ![Inicio](previews/home.png) | ![Skins](previews/skins.png) |

| Tienda Modrinth | Almacenamiento |
| --- | --- |
| ![Tienda](previews/store.png) | ![Almacenamiento](previews/settings-storage.png) |

## Qué incluye

- **Lanzador completo de Minecraft Java**: versiones, librerías, assets y nativos desde los servidores oficiales de Mojang.
- **Loaders**: Vanilla, Fabric, Quilt, Forge y NeoForge *(Forge/NeoForge desde 1.13)*.
- **Java automático**: detecta JDK/JRE instalados y descarga Temurin 8/17/21 si falta.
- **Cuentas**:
  - Microsoft con **ventana oficial** y selección de cuenta: eliges tu Xbox, autorizas y vuelves al launcher. **Sin Client ID**.
  - Cuenta offline/local para un jugador y servidores sin premium.
- **Skins 3D**:
  - Visor con rotación, zoom y animaciones (quieto, caminar, correr).
  - Capa exterior y capa visibles por separado.
  - Subida de PNG 64×64 arrastrando o con el selector, directo a Mojang.
  - Modelo clásico o slim, descarga y restablecimiento de skin.
- **Tienda Modrinth**:
  - Mods, texturas, shaders, datapacks y modpacks `.mrpack`.
  - Filtros por versión y loader.
  - **Dependencias requeridas automáticas**.
- **Pack de rendimiento en un clic**: Sodium, Lithium, FerriteCore, ImmediatelyFast, Entity Culling, Krypton, ModernFix o Embeddium según el loader.
- **Instancias aisladas**: mods, texturas, shaders, mundos, RAM y argumentos JVM propios.
- **Carpeta de datos configurable**: mueve instancias, versiones, assets y Java a otra unidad con progreso y comprobación de espacio.
- **Actualizaciones automáticas**: descarga la nueva versión y se reinicia sola. No hay que desinstalar ni perder datos.
- **Personalización**: color de acento, fondo, oscurecido, cristal, animaciones y CSS propio.
- **Consola integrada** con la salida del juego en tiempo real.

## Descargar e instalar

Todas las versiones están en **[Releases](https://github.com/reyesgiova6-sudo/gear-launcher/releases/latest)**.
Elige la opción que prefieras; todas comparten datos y actualizaciones.

La **firma de código** de GEAR se gestiona con **[SignPath Foundation](https://signpath.org/foundation)**.
Consulta la **[política de privacidad](PRIVACY.md)**: sin telemetría y sin servidores propios.

### Instalador sin avisos de certificado (recomendado por ahora)

1. Descarga **`GEAR-0.4.0-installer.zip`**.
2. Extráelo y ejecuta **`GEAR-Install.cmd`**.
3. Descarga e instala la última versión en `%LOCALAPPDATA%\Programs\GEAR`, crea accesos directos y
   aparece en **Agregar o quitar programas**.
4. No muestra el aviso de CA raíz y funciona en equipos con WDAC/AppLocker.

### Instalador clásico (setup.exe)

Descarga **`GEAR-0.4.0-setup.exe`** y ejecútalo. Es el instalador NSIS con accesos directos y
desinstalador. Mientras no haya un certificado de firma real configurado, Windows puede mostrar
SmartScreen (“editor desconocido”). Para evitarlo, usa el instalador por script o configura
**SignPath / Azure Trusted Signing** (ver [SIGNING.md](SIGNING.md)).

### Versión portable

Descarga **`GEAR-0.4.0-portable.zip`**, descomprímelo y ejecuta **`GEAR.exe`**. No instala nada.

> Tus datos viven en `%APPDATA%\GEAR` y la carpeta de contenido se puede cambiar desde
> **Ajustes → Almacenamiento**. Instalar o actualizar no borra instancias, mods ni mundos.

### Requisitos

- Windows 10/11 de 64 bits.
- Conexión a Internet la primera vez que juegas.
- Cuenta Microsoft con Minecraft Java para servidores premium.

## Actualizaciones automáticas

> **Si vienes de 0.2.x, instala 0.4.0 una vez a mano.** El actualizador anterior fallaba con
> «Invalid package»; a partir de 0.4.0 las siguientes versiones se aplican solas.

GEAR revisa GitHub Releases al arrancar. Cuando hay una versión nueva:

1. Muestra un aviso con las novedades.
2. Descarga **solo** el `app.asar` verificado por hash SHA-256.
3. Espera a que cierres el launcher, reemplaza el código y vuelve a abrirse solo.
4. **No toca** tus instancias, mods, mundos, cuentas ni ajustes.

Funciona igual en la versión instalada y en la portable. También puedes buscar actualizaciones
manualmente en **Ajustes → Acerca de GEAR**.

> Las actualizaciones de código no cambian Electron. Si una versión futura actualiza Electron o los
> assets base, descarga el ZIP portable o el instalador nuevo; tus datos siguen intactos.

## Rendimiento

GEAR está pensado para no estorbar mientras juegas:

- **Modo bandeja (por defecto)**: al entrar al juego, la ventana se cierra de verdad y el proceso
  de la interfaz desaparece. Se liberan unos **100 MB**; la ventana vuelve sola al cerrar Minecraft
  o desde el icono de la bandeja. Se cambia en **Ajustes → Al jugar**.
- **Carga diferida**: Inicio arranca primero; Tienda, Instancias, Ajustes, Consola y Skins se cargan
  solo al entrar. El visor 3D y Three.js viven en un chunk aparte.
- **Arranque ligero**: las recomendaciones de Modrinth se piden 1,2 s después de mostrar la portada
  y las actualizaciones se comprueban a los 5 s.
- **Medición real** en **Ajustes → Acerca de GEAR**: muestra la RAM del launcher y permite volver a
  medir. Con la ventana abierta ronda **350 MB**; en bandeja, **260 MB**.

> El rendimiento **del juego** no depende del launcher: Minecraft corre en su propia JVM. GEAR aplica
> flags Aikar/G1GC, elige Java adecuado y ofrece el pack de rendimiento (Sodium, Lithium, etc.). El
> consumo del launcher sí baja en modo bandeja, pero Electron mantiene procesos base (GPU y red)
> mientras está en la bandeja; para un consumo mínimo absoluto habría que migrar a Tauri/Qt.

### Si Smart App Control bloquea el setup.exe

Smart App Control (Windows 11) bloquea ejecutables sin firma de un editor conocido. No es SmartScreen
y no se salta con «Más información». Soluciones:

1. **Usa el instalador por script** (`GEAR-0.4.0-installer.zip`). Si ya tienes GEAR instalado,
   conserva tu `GEAR.exe` actual —el que Windows ya permite— y solo actualiza el código (`app.asar`).
   Es la vía recomendada para actualizar.
2. **Desactiva Smart App Control** manualmente en Ajustes → Privacidad y seguridad → Seguridad de
   Windows → Control de aplicaciones y navegador. Es irreversible sin restablecer Windows.
3. La solución definitiva es **firmar el ejecutable** con un certificado de confianza
   (SignPath/Certum/Azure Trusted Signing); ver [SIGNING.md](SIGNING.md).

> El actualizador automático **solo reemplaza `app.asar`**, nunca `GEAR.exe`, así que una vez
> instalada la 0.4.0 las siguientes versiones no vuelven a pasar por Smart App Control.

## Firma y confianza

**No existe un certificado público, gratuito y de confianza inmediata para Windows.** Prism Launcher
firma con **Azure Trusted Signing**, un servicio de pago, usando su propia clave privada; no se puede
reutilizar. Para que el `setup.exe` salga firmado como el de Prism hay que configurar un certificado
real. Las opciones gratuitas legítimas para open source son:

- **SignPath Foundation** — gratis para proyectos open source y con firma reconocida por Windows.
  Recomendada. El workflow ya está preparado; requiere solicitud y aprobación.
- **Certum Open Source** — certificado de firma gratuito para proyectos open source.

También está soportado **Azure Trusted Signing** (la vía de Prism, de pago) con el workflow.

Mientras no haya certificado, el **instalador por script** (`GEAR-Install.cmd`) evita el aviso de
CA raíz y funciona en WDAC. No se instala ningún certificado autofirmado en tu equipo.

Cada release incluye `SHA256SUMS.txt` para verificar la integridad. Instrucciones completas en
**[SIGNING.md](SIGNING.md)**.

> Un certificado autofirmado solo es válido donde se instala su CA y genera justo el aviso que no
> queremos. Por eso **no se usa para distribución**. La versión portable conserva el binario
> original de Electron para funcionar en equipos con WDAC/AppLocker.

## Skins

- **Biblioteca**: guarda varias skins y cámbialas con un clic desde **Skins → Mi biblioteca**.
- **Editor 64×64**: pincel, goma, relleno, cuentagotas, paleta, deshacer/rehacer, cuadrícula y
  edición por **capa base** o **capa exterior**.
- **Arrastra** un PNG de 64×64 sobre el visor o pulsa **Elegir archivo PNG**.
- Elige **brazos clásicos** o **slim** antes de subir.
- Requisitos de Mojang: PNG 64×64, máximo 2 MB.
- Las cuentas Microsoft se actualizan directo en Minecraft.
- Las cuentas offline guardan una **vista previa local** (no se aplica en el juego).

## Carpeta de datos

Por defecto todo vive en `%APPDATA%\GEAR`. Si te quedas sin espacio:

**Ajustes → Almacenamiento → Cambiar…**

- Mueve `instances/`, `data/` (versiones, librerías, assets) y `runtimes/` (Java).
- Comprueba el espacio libre antes de copiar.
- Usa renombrado si es la misma unidad o copia con progreso si es otra.
- `config.json`, logs y caché pequeña se quedan en `%APPDATA%\GEAR`.

## Iniciar sesión con Microsoft

Pulsa **Cuenta → Iniciar sesión con Microsoft**. Se abre una ventana oficial de Microsoft:

- Elige la cuenta de Xbox que tenga Minecraft Java.
- Autoriza y la ventana se cierra sola.
- La contraseña solo se escribe en Microsoft; GEAR nunca la ve.
- Los tokens se guardan cifrados con el almacén del sistema.

GEAR usa el cliente público del launcher oficial de Minecraft, el mismo flujo que usan varios
launchers de código abierto. Si vas a distribuir GEAR a gran escala, registra tu propia aplicación en
Azure y adapta `src/main/core/auth.ts`.

## Desarrollo

```bash
git clone https://github.com/reyesgiova6-sudo/gear-launcher.git
cd gear-launcher
npm install
npm run dev
```

Si npm bloquea el postinstall de Electron:

```bash
node node_modules/electron/install.js
```

### Compilar

```bash
npm run dist:portable    # dist/GEAR-portable/GEAR.exe
npm run release:prepare  # ZIP portable + ZIP instalador + latest.json

# Instalador NSIS (en un PC sin WDAC):
npx electron-builder --win nsis
```

La build portable conserva el binario original de Electron, por lo que funciona incluso en equipos
con **WDAC/AppLocker** que bloquean ejecutables sin firmar. El instalador NSIS necesita un
certificado de code signing para distribuirse sin advertencias. En equipos con WDAC usa
`installer/GEAR-Install.ps1`, que instala la versión portable sin ejecutables nuevos.

### Publicar una actualización

```bash
# 1. Sube la versión en package.json y escribe las notas en RELEASE_NOTES.md
# 2. Genera los assets y el ZIP
npm run release:prepare

# 3. Publica en GitHub (requiere gh autenticado)
npm run release
```

El flujo de GitHub Actions `.github/workflows/release.yml` también publica automáticamente al subir
un tag `v*`.

## Arquitectura

```
src/
├─ main/                     # proceso principal de Electron
│  ├─ core/
│  │  ├─ mojang.ts           # manifiesto, versiones, librerías, assets, nativos
│  │  ├─ loaders.ts          # Fabric/Quilt + instaladores de Forge/NeoForge
│  │  ├─ launch.ts           # argumentos y arranque del juego
│  │  ├─ auth.ts             # OAuth Microsoft, Xbox Live y cuentas offline
│  │  ├─ microsoft-window.ts # ventana oficial y captura del redirect
│  │  ├─ skins.ts            # perfil, texturas, subida y reinicio de skin
│  │  ├─ modrinth.ts         # búsqueda, dependencias y modpacks
│  │  ├─ storage.ts          # migración de carpeta de datos
│  │  ├─ updater.ts          # actualizaciones app.asar desde GitHub
│  │  ├─ java.ts             # detección y descarga de JRE
│  │  ├─ instances.ts        # CRUD de instancias y mods
│  │  ├─ paths.ts            # rutas dinámicas
│  │  └─ store.ts            # configuración persistente
│  └─ ipc.ts                 # puente seguro con la interfaz
├─ preload/                  # API `window.gear`
├─ renderer/                 # React + Tailwind
├─ shared/                   # tipos y contrato de la API
└─ installer/                # instalador por PowerShell para WDAC
```

## Pruebas

```bash
npm run selftest          # Vanilla + Fabric + comando de arranque
npm run selftest:forge    # Forge 1.20.1
npm run selftest:neoforge # NeoForge 1.21.1
npm run selftest:java     # Descarga y verifica un JRE
npm run selftest:perf     # Pack de rendimiento real de Modrinth
npm run selftest:storage  # Migración C: → D: → C:
npm run selftest:skin     # Subida/carga/restablecimiento local
npm run test:msa          # Carga la ventana oficial de Microsoft
npm run smoke             # Abre Minecraft 1.8.9 de verdad
```

Resultados de la última validación en Windows 11:

- Minecraft 1.8.9 arrancó con Java 8 (`Setting user`, LWJGL 2.9.4, OpenAL).
- Vanilla 1.20.1, Fabric 0.20.1, Forge 47.4.0 y NeoForge 21.1.268 instalados.
- Java 8 descargado desde Adoptium y verificado.
- Migración de 674 MB C: → D: → C: con restauración de rutas.
- Pack de rendimiento: 8 mods + Fabric API desde Modrinth.
- Login Microsoft y skins 3D verificados en la build empaquetada.

## Limitaciones

- **Forge/NeoForge antiguos** (1.12.2 y anteriores) usan otro instalador y no están soportados.
- La tienda usa **Modrinth**; CurseForge requiere una API key privada.
- Los datapacks se instalan dentro de un mundo existente.
- Las skins de cuentas offline son solo vista previa local.
- La actualización automática es para Windows y reemplaza `app.asar`; los cambios de Electron
  requieren el ZIP portable nuevo.

## Créditos

- Minecraft es una marca de **Mojang Studios / Microsoft**. GEAR no está afiliado.
- Catálogo de mods: **Modrinth**.
- Java: **Eclipse Adoptium**.
- Visor 3D: **skinview3d** + **three.js**.
- Iconos: **Lucide**.
- Interfaz: **React**, **Tailwind CSS** y **Electron**.

## Licencia

MIT. Consulta [LICENSE](LICENSE).
