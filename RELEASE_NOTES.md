## GEAR 0.9.2

### Tienda sin duplicados

- Al abrir un proyecto, GEAR detecta si ya está instalado en la instancia (por SHA-1 en Modrinth).
- **Instalado**: misma versión, botón desactivado y no descarga nada.
- **Actualizar**: hay otra versión seleccionada; descarga la nueva y elimina el archivo anterior.
- **Instalar**: no estaba instalado.
- Las **dependencias requeridas** se descargan si faltan y tampoco se duplican.
- El aviso final indica si se instaló o actualizó y cuántas dependencias se añadieron.

### Recordatorio

- Actualizaciones de GEAR: solo cambian `app.asar`, nunca `GEAR.exe`.
- Smart App Control: usa el instalador por script si el `setup.exe` está bloqueado.
- Firma: [SignPath Foundation](https://signpath.org/foundation). Privacidad:
  [PRIVACY.md](https://github.com/reyesgiova6-sudo/gear-launcher/blob/main/PRIVACY.md).
