# Firma de GEAR Launcher

## Lo importante

- **No existe un certificado de firma de código gratuito, público y confiable al instante.**
- **Smart App Control comprueba `GEAR.exe` al abrirlo**, no solo el instalador. Por eso hay que
  firmar **la app y el setup**; firmar solo el instalador no evita el bloqueo.
- **No se puede reutilizar el certificado de Prism Launcher**: su clave privada es secreta. Prism firma
  con **Azure Trusted Signing** (un servicio de pago) desde su propia cuenta de Azure.
- Un certificado **autofirmado** es gratis, pero Windows no lo reconoce en otros equipos y, si se
  instala como CA raíz, muestra exactamente el aviso de seguridad que no queremos para usuarios nuevos.
  Por eso **GEAR no lo instala por defecto**.
- Para que el `setup.exe` salga firmado y sin advertencias como Prism, hay que usar un certificado
  real. Las opciones gratuitas legítimas para open source son **SignPath Foundation** y **Certum
  Open Source**; ambas requieren solicitud y verificación.

El repositorio ya trae el flujo preparado para las tres vías, incluida la firma de `GEAR.exe`.
La solicitud de SignPath, con el texto listo para copiar, está en
**[SIGNPATH_APPLICATION.md](SIGNPATH_APPLICATION.md)**.

---

## Opción 1 — SignPath Foundation (gratis para open source, recomendada)

[SignPath Foundation](https://signpath.org/foundation) firma proyectos open source gratis y la
firma es reconocida por Windows. Requiere repositorio público, licencia de código abierto y revisión.

1. Solicita acceso en <https://signpath.org/foundation> con el repositorio
   `reyesgiova6-sudo/gear-launcher`.
2. Instala la **SignPath GitHub App** en el repositorio.
3. En SignPath crea:
   - Proyecto: `gear-launcher`
   - Política de firma: `release-signing`
   - Configuración de artefacto `gear-app` para **`GEAR.exe`**
   - Configuración de artefacto `gear-setup` para **`GEAR-*-setup.exe`**
4. En GitHub → **Settings → Secrets and variables → Actions**:
   - Secret: `SIGNPATH_API_TOKEN`
   - Variables: `SIGNPATH_ORGANIZATION_ID`, `SIGNPATH_PROJECT_SLUG`,
     `SIGNPATH_SIGNING_POLICY_SLUG`, `SIGNPATH_ARTIFACT_CONFIGURATION_SLUG` (setup) y
     `SIGNPATH_APP_ARTIFACT_CONFIGURATION_SLUG` (app).
5. El workflow `.github/workflows/release.yml` firma **`GEAR.exe` antes de crear el portable y el
   instalador**, y después firma el `setup.exe`. Así Smart App Control acepta tanto la app como el
   instalador. La firma queda ligada a la identidad verificada de SignPath Foundation.

## Opción 2 — Azure Trusted Signing (la que usa Prism, de pago)

Prism Launcher usa este servicio. La firma es de confianza y se integra con GitHub Actions.

1. Crea una cuenta de **Azure Trusted Signing** y completa la validación de identidad.
2. Crea un **Certificate Profile** de tipo Public Trust.
3. Crea una aplicación/Service Principal con el rol
   **Trusted Signing Certificate Profile Signer**.
4. En GitHub guarda:
   - Secrets: `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`
   - Variables: `AZURE_TRUSTED_SIGNING_ENDPOINT`, `AZURE_TRUSTED_SIGNING_ACCOUNT`,
     `AZURE_TRUSTED_SIGNING_PROFILE`
5. El workflow firma solo el `setup.exe` (no la versión portable) con `azure/trusted-signing-action`.

> Azure Trusted Signing no es gratis de forma indefinida; consulta el precio actual. Es la vía
> exacta que usa Prism.

## Opción 3 — Certum Open Source (certificado gratis)

1. Solicita el **Open Source Code Signing** en <https://certum.eu>.
2. Verifica tu identidad y el repositorio.
3. Firma el instalador con SimplySign o un PFX:

```powershell
powershell -File scripts/sign-windows.ps1 `
  -Path dist/GEAR-0.2.1-setup.exe `
  -PfxPath C:\ruta\certificado.pfx `
  -Password "TU_PASSWORD"
```

También puedes guardar el PFX en GitHub Secrets (`WINDOWS_CERT_PFX_BASE64` y
`WINDOWS_CERT_PASSWORD`) y el workflow lo usará si no hay SignPath/Azure configurado.

## Opción 4 — Autofirmado (solo desarrollo, sin aviso de CA)

El script crea el certificado **sin instalarlo como de confianza**, así que no aparece el aviso de
CA raíz:

```powershell
npm run sign:cert   # crea certs/gear-dev.pfx sin tocar el almacén de confianza
npm run sign        # firma dist/GEAR-*-setup.exe
```

En otros equipos aparecerá como editor desconocido. Solo para probar el flujo de firma. Si quieres
confiar en él únicamente en tu PC de desarrollo:

```powershell
powershell -File scripts/make-dev-cert.ps1 -Trust
```

Ese `-Trust` sí muestra el aviso de CA raíz; **no lo uses para distribución**.

## Verificar una firma

```powershell
Get-AuthenticodeSignature .\GEAR-0.2.1-setup.exe | Format-List Status, SignerCertificate
```

- `Valid`: firmado y confiable.
- `UnknownError` / `NotTrusted`: firmado, pero el certificado no es de confianza.
- `NotSigned`: sin firma Authenticode.

## Checksums (siempre gratis)

Cada release incluye `SHA256SUMS.txt`:

```powershell
Get-FileHash .\GEAR-0.2.1-setup.exe -Algorithm SHA256
```

## Instalador sin avisos mientras no haya certificado

Si aún no tienes SignPath/Azure/Certum, la opción sin aviso de CA es el **instalador por script**:

- `GEAR-0.2.1-installer.zip` → `GEAR-Install.cmd`.
- Descarga la última versión portable, la instala en `%LOCALAPPDATA%\Programs\GEAR`, crea accesos
  directos y un desinstalador.
- Funciona en equipos con WDAC/AppLocker y no muestra el aviso de certificado raíz.

## Sobre la versión portable

La versión portable conserva el **binario original de Electron**, que es el que permite ejecutarla
en equipos con WDAC/AppLocker. Firmar ese `.exe` cambiaría su hash y podría bloquearlo. Por eso solo
se firma el **instalador**.

## Resumen

| Vía | Coste | Confianza pública | Automatizable |
| --- | --- | --- | --- |
| SignPath Foundation | Gratis (open source) | Sí | Sí, GitHub Actions |
| Azure Trusted Signing | De pago (la de Prism) | Sí | Sí, GitHub Actions |
| Certum Open Source | Gratis (open source) | Sí | Manual / PFX |
| Autofirmado | Gratis | No | Local |
| Instalador por script | Gratis | Sin aviso de CA | Sí |
| SHA-256 | Gratis | Integridad, no identidad | Sí |

