## GEAR 0.7.0

### Analizador de crashes

En **Instancia → Logs → Analizar**:

- Falta de RAM (`OutOfMemoryError`).
- `lwjgl.dll` / nativos modernos.
- Conflictos y dependencias de mods.
- Mods duplicados, Java incorrecta, Mixin, GPU y permisos.
- Si no reconoce el error, te dice cómo exportar el diagnóstico.

### Actualizar mods

En **Instancia → Mods → Buscar**:

- Detecta actualizaciones por **SHA-1** contra Modrinth.
- Muestra versión actual → nueva y el icono del mod.
- **Actualizar** uno o **Actualizar todo**.
- Descarga las **dependencias requeridas** que falten y elimina el archivo anterior.
- Prefiere versiones estables; si el mod solo tiene beta para tu Minecraft, ofrece la beta.

### Recordatorio

- Actualizaciones de GEAR: solo cambian `app.asar`, nunca `GEAR.exe`.
- Smart App Control: usa el instalador por script si el `setup.exe` está bloqueado.
- Firma de código: [SignPath Foundation](https://signpath.org/foundation). Privacidad:
  [PRIVACY.md](https://github.com/reyesgiova6-sudo/gear-launcher/blob/main/PRIVACY.md).
