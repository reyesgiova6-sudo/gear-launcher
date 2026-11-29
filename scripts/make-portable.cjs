const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const source = path.join(root, 'dist', 'win-unpacked')
const target = path.join(root, 'dist', 'GEAR-portable')

if (!fs.existsSync(source)) {
  console.error('No existe dist/win-unpacked. Ejecuta primero: npm run build && npx electron-builder --dir')
  process.exit(1)
}

fs.rmSync(target, { recursive: true, force: true })
fs.cpSync(source, target, { recursive: true })

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
fs.writeFileSync(path.join(target, 'version.txt'), pkg.version, 'utf8')

// Conserva el binario original de Electron: en equipos con WDAC/AppLocker
// solo se permite ejecutar ese hash, no el .exe reempaquetado.
const electronExe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
if (fs.existsSync(electronExe)) {
  fs.copyFileSync(electronExe, path.join(target, 'GEAR.exe'))
}

for (const icon of ['icon.ico', 'icon.png']) {
  const iconSource = path.join(root, 'build', icon)
  if (fs.existsSync(iconSource)) fs.copyFileSync(iconSource, path.join(target, icon))
}

fs.writeFileSync(
  path.join(target, 'LEEME.txt'),
  [
    'GEAR Launcher — versión portable',
    '',
    '1. Ejecuta GEAR.exe (no necesita instalación).',
    '2. Tus instancias, mods y ajustes se guardan en %APPDATA%\\GEAR.',
    '3. Para desinstalar, borra esta carpeta y %APPDATA%\\GEAR.',
    '',
    'Si Windows bloquea el .exe por una política de Control de Aplicaciones,',
    'usa esta carpeta portable: el ejecutable conserva el binario original de Electron.',
    ''
  ].join('\n'),
  'utf8'
)

console.log(`Portable listo en ${target}`)
