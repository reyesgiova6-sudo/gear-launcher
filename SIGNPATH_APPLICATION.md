# Solicitud a SignPath Foundation — texto listo para enviar

SignPath Foundation firma gratis proyectos open source. La solicitud la tiene que enviar el
mantenedor con su cuenta; no se puede automatizar ni hacer desde el repositorio.

## Antes de enviar

- [ ] El repositorio es público y tiene licencia **MIT** (`LICENSE`).
- [ ] Las releases se construyen en **GitHub Actions** públicos.
- [ ] No hay binarios opacos: todo el código está en `src/`.
- [ ] El workflow ya está preparado para firmar `GEAR.exe` y `GEAR-*-setup.exe`.

## Formulario

Entra en **https://signpath.org/foundation** y pulsa **Apply for free signing**.

### Datos que puedes copiar tal cual

**Project name:** GEAR Launcher

**Repository:** https://github.com/reyesgiova6-sudo/gear-launcher

**License:** MIT

**Project description:**

> GEAR is an open-source Minecraft Java launcher for Windows. It is written in TypeScript with
> Electron and React. It manages game instances, Fabric/Quilt/Forge/NeoForge installations, Java
> runtimes, Modrinth content, 3D skins, automatic updates and configurable storage. The project is
> free, has no ads, no telemetry and no paid tier.

**What do you want to sign?**

> The Windows application executable `GEAR.exe` and the NSIS installer `GEAR-<version>-setup.exe`.
> Smart App Control blocks unsigned executables, so both the app and the installer must be signed
> with a publicly trusted Authenticode certificate.

**Build and release process:**

> Releases are built on GitHub Actions (`windows-latest`) from a public tag. `npm run dist:portable`
> produces `GEAR.exe` and the portable ZIP; `scripts/build-nsis.mjs` builds the NSIS installer. The
> workflow uploads `GEAR.exe` for signing before building the installer, then signs the installer.
> Artifacts are published on GitHub Releases with SHA-256 checksums.

**Artifact configurations requested:**

1. `gear-app` — file name `GEAR.exe` — Authenticode, SHA-256, RFC 3161 timestamp.
2. `gear-setup` — file name `GEAR-*-setup.exe` — Authenticode, SHA-256, RFC 3161 timestamp.

## Después de la aprobación

1. Instala la **SignPath GitHub App** en el repositorio.
2. En SignPath crea el proyecto `gear-launcher`, la política `release-signing` y las dos
   configuraciones de artefacto (`gear-app` y `gear-setup`).
3. En GitHub → Settings → Secrets and variables → Actions:
   - Secret: `SIGNPATH_API_TOKEN`
   - Variables:
     - `SIGNPATH_ORGANIZATION_ID`
     - `SIGNPATH_PROJECT_SLUG=gear-launcher`
     - `SIGNPATH_SIGNING_POLICY_SLUG=release-signing`
     - `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG=gear-setup`
     - `SIGNPATH_APP_ARTIFACT_CONFIGURATION_SLUG=gear-app`
4. Publica una release nueva (`v0.4.1` o superior). El workflow firma la app y el instalador.
5. Verifica con:

```powershell
Get-AuthenticodeSignature .\GEAR-0.4.1-setup.exe | Format-List Status, SignerCertificate
Get-AuthenticodeSignature "$env:LOCALAPPDATA\Programs\GEAR\GEAR.exe" | Format-List Status, SignerCertificate
```

Ambos deben salir `Valid` con el certificado de SignPath Foundation.
