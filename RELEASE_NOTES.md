## GEAR 0.4.0

> **Si Smart App Control bloquea el `setup.exe`:** usa **`GEAR-0.4.0-installer.zip`**. Conserva tu
> `GEAR.exe` actual (el que Windows ya permite) y solo actualiza el código. Cierra GEAR antes.
> El `setup.exe` sigue sin firmar; Smart App Control lo bloqueará en instalaciones nuevas.

### Corregido

- **Actualizar sin perder el ejecutable permitido**: el instalador por script conserva tu `GEAR.exe`
  y reemplaza únicamente `resources/app.asar`. Así Smart App Control no vuelve a bloquear GEAR.
- **Instalador in-place** también en el setup NSIS: no duplica la instalación y conserva el exe.
- El actualizador automático solo toca `app.asar`, nunca el ejecutable.

### Nuevo

- **Duplicar instancia** con mods, configs y mundos.
- **Exportar/importar instancia** en ZIP.
- **Backups de mundos**: crear, restaurar y eliminar; antes de restaurar se guarda una copia.
- **Lista blanca de dominios** para enlaces externos.

---

Firma de código: [SignPath Foundation](https://signpath.org/foundation). Privacidad: [PRIVACY.md](../PRIVACY.md).
