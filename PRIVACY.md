# Política de privacidad de GEAR Launcher

Última actualización: 29 de noviembre de 2026

GEAR Launcher es una aplicación de escritorio para Windows. **No tiene servidores propios, no incluye
telemetría, no muestra publicidad y no vende datos.**

## Qué datos se guardan y dónde

Todo se guarda **en tu equipo**:

- `config.json`: cuentas, ajustes y lista de instancias.
- Los tokens de Microsoft se guardan **cifrados** con el almacén seguro de Windows (DPAPI a través de
  `safeStorage` de Electron).
- Instancias, mods, mundos, versiones, librerías, assets y Java en la carpeta de datos que elijas
  (`%APPDATA%\GEAR` por defecto).
- Logs locales del launcher y del juego.

Nada de esto se envía a GEAR ni a terceros.

## Conexiones a terceros

Solo se realizan las peticiones necesarias para que el launcher funcione:

- **Microsoft / Xbox Live**: inicio de sesión y tokens de Minecraft.
- **Mojang / Minecraft Services**: perfil, skins y capas.
- **Modrinth**: búsqueda y descarga de mods, shaders, texturas y modpacks.
- **GitHub**: comprobación y descarga de actualizaciones.
- **mc-heads.net**: avatar de la cuenta a partir de su UUID.

Cada servicio aplica su propia política de privacidad. GEAR no comparte datos entre ellos.

## Diagnóstico

El ZIP de diagnóstico se genera **solo cuando tú lo pides** desde Ajustes. Incluye logs, versión y
configuración **sin tokens ni contraseñas**. No se sube automáticamente a ningún sitio.

## Eliminación de datos

Puedes borrar `%APPDATA%\GEAR` y la carpeta de contenido que hayas elegido. También puedes usar el
desinstalador; tus datos no se borran automáticamente para que no pierdas instancias ni mundos.

## Contacto

Para cualquier duda sobre privacidad, abre un issue en
<https://github.com/reyesgiova6-sudo/gear-launcher/issues>.
