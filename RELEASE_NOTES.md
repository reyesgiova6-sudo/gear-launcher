## GEAR 1.0.0

### Texturas y shaders

- **Orden de resource packs**: sube/baja cada textura en Recursos → Texturas. Se guarda en
  `options.txt` con el orden real que usa Minecraft.
- **Shader activo**: elige el shader de Iris en Recursos → Shaders o ponlo en «Ninguno».

### Discord Rich Presence

- Muestra **Jugando <instancia>**, la versión y el tiempo.
- Necesita un **Application ID** de Discord: crea una app en
  <https://discord.com/developers/applications>, copia el ID y pégalo en Ajustes → Discord.
- No requiere bot ni permisos.

### Modo extremo de RAM

- Nueva opción **Cerrar GEAR del todo** en Ajustes → Al jugar.
- GEAR arranca Minecraft con un argfile y `cmd start`, y se cierra por completo: el juego sigue
  abierto y libera toda la RAM del launcher.
- No podrás detener el juego desde GEAR ni ver sus logs, y tendrás que abrir GEAR a mano al salir.

### Descargas

- Botón **X** en la tarjeta de progreso para **cancelar** una instalación en curso.

### Pendiente 1.1.0

- Cola con pausar/reanudar.
- Virtualización de listas y caché de iconos.
- i18n ES/EN, dividir `main/index.ts` y delta updates.

### Recordatorio

- Actualizaciones de GEAR: solo cambian `app.asar`, nunca `GEAR.exe`.
- Smart App Control: usa el instalador por script si el `setup.exe` está bloqueado.
- Firma: [SignPath Foundation](https://signpath.org/foundation). Privacidad:
  [PRIVACY.md](https://github.com/reyesgiova6-sudo/gear-launcher/blob/main/PRIVACY.md).
