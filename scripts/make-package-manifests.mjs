import fs from 'node:fs'
import path from 'node:path'

const root = path.join(import.meta.dirname, '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const sumsPath = path.join(root, 'dist', 'release', 'SHA256SUMS.txt')

if (!fs.existsSync(sumsPath)) {
  console.error('No existe dist/release/SHA256SUMS.txt. Ejecuta primero: npm run release:prepare')
  process.exit(1)
}

const sums = Object.fromEntries(
  fs
    .readFileSync(sumsPath, 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const [hash, file] = line.trim().split(/\s+/)
      return [file, hash]
    })
)

const setup = `GEAR-${version}-setup.exe`
const portable = `GEAR-${version}-portable.zip`
if (!sums[setup] || !sums[portable]) {
  console.error(`Faltan ${setup} o ${portable} en SHA256SUMS.txt`)
  process.exit(1)
}

const repo = 'https://github.com/reyesgiova6-sudo/gear-launcher'
const out = path.join(root, 'dist', 'packaging')
fs.mkdirSync(path.join(out, 'winget'), { recursive: true })
fs.mkdirSync(path.join(out, 'scoop'), { recursive: true })

const winget = `# yaml-language-server: $schema=https://aka.ms/winget-manifest.singleton.1.6.0.schema.json
PackageIdentifier: reyesgiova6.GEAR
PackageVersion: ${version}
PackageName: GEAR Launcher
Publisher: reyesgiova6
PublisherUrl: ${repo}
License: MIT
LicenseUrl: ${repo}/blob/main/LICENSE
ShortDescription: Launcher de Minecraft Java optimizado, con skins 3D y tienda Modrinth.
Description: GEAR es un launcher de Minecraft Java para Windows con instancias, Fabric/Quilt/Forge/NeoForge, skins 3D, tienda de mods y actualizaciones automaticas.
Moniker: gear
Tags:
  - minecraft
  - launcher
  - gaming
PackageUrl: ${repo}
Installers:
  - Architecture: x64
    InstallerType: nullsoft
    InstallerUrl: ${repo}/releases/download/v${version}/${setup}
    InstallerSha256: ${sums[setup].toUpperCase()}
ManifestType: singleton
ManifestVersion: 1.6.0
`

const scoop = {
  version,
  description: 'Launcher de Minecraft Java optimizado, con skins 3D y tienda Modrinth.',
  homepage: repo,
  license: 'MIT',
  url: `${repo}/releases/download/v${version}/${portable}`,
  hash: sums[portable],
  extract_dir: '',
  shortcuts: [['GEAR.exe', 'GEAR Launcher']],
  checkver: { github: repo },
  autoupdate: {
    url: `${repo}/releases/download/v$version/GEAR-$version-portable.zip`,
    hash: { url: `${repo}/releases/download/v$version/SHA256SUMS.txt` }
  }
}

fs.writeFileSync(path.join(out, 'winget', 'reyesgiova6.GEAR.yaml'), winget, 'utf8')
fs.writeFileSync(
  path.join(out, 'scoop', 'gear.json'),
  JSON.stringify(scoop, null, 2) + '\n',
  'utf8'
)

console.log(`Manifiestos listos en ${out}`)
console.log(`· winget: reyesgiova6.GEAR.yaml`)
console.log(`· scoop: gear.json`)
