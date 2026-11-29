import AdmZip from 'adm-zip'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const noGh = process.argv.includes('--no-gh')

const asar = path.join(root, 'dist', 'win-unpacked', 'resources', 'app.asar')
const portable = path.join(root, 'dist', 'GEAR-portable')

if (!fs.existsSync(asar)) {
  console.error('No existe dist/win-unpacked/resources/app.asar.')
  console.error('Ejecuta primero: npm run dist:portable')
  process.exit(1)
}
if (!fs.existsSync(portable)) {
  console.error('No existe dist/GEAR-portable. Ejecuta primero: npm run dist:portable')
  process.exit(1)
}

const releaseDir = path.join(root, 'dist', 'release')
fs.mkdirSync(releaseDir, { recursive: true })

const targetAsar = path.join(releaseDir, 'app.asar')
fs.copyFileSync(asar, targetAsar)

const buffer = fs.readFileSync(targetAsar)
const sha256 = createHash('sha256').update(buffer).digest('hex')
const notes = fs.readFileSync(path.join(root, 'RELEASE_NOTES.md'), 'utf8').trim()

const latest = {
  version,
  notes,
  file: 'app.asar',
  sha256,
  size: buffer.length
}
const latestFile = path.join(releaseDir, 'latest.json')
fs.writeFileSync(latestFile, JSON.stringify(latest, null, 2), 'utf8')

const zipPath = path.join(root, 'dist', `GEAR-${version}-portable.zip`)
if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true })
const zip = new AdmZip()
zip.addLocalFolder(portable)
zip.writeZip(zipPath)

const installerZip = path.join(root, 'dist', `GEAR-${version}-installer.zip`)
if (fs.existsSync(installerZip)) fs.rmSync(installerZip, { force: true })
const installer = new AdmZip()
installer.addLocalFolder(path.join(root, 'installer'))
installer.writeZip(installerZip)

const setupPath = path.join(root, 'dist', `GEAR-${version}-setup.exe`)
const checksumFiles = [targetAsar, zipPath, installerZip]
if (fs.existsSync(setupPath)) checksumFiles.push(setupPath)
const sums = checksumFiles
  .map((file) => `${createHash('sha256').update(fs.readFileSync(file)).digest('hex')}  ${path.basename(file)}`)
  .join('\n')
const sumsFile = path.join(releaseDir, 'SHA256SUMS.txt')
fs.writeFileSync(sumsFile, `${sums}\n`, 'utf8')

console.log(`Versión: ${version}`)
console.log(`app.asar: ${(buffer.length / 1024).toFixed(1)} KB · sha256 ${sha256.slice(0, 16)}…`)
console.log(`ZIP portable: ${zipPath}`)
console.log(`ZIP instalador: ${installerZip}`)
if (fs.existsSync(setupPath)) console.log(`Instalador: ${setupPath}`)
console.log(`latest.json: ${latestFile}`)
console.log(`SHA256SUMS: ${sumsFile}`)

if (noGh) process.exit(0)

let ghAvailable = false
try {
  execFileSync('gh', ['--version'], { stdio: 'ignore' })
  ghAvailable = true
} catch {
  ghAvailable = false
}

if (!ghAvailable) {
  console.log('\nGitHub CLI (gh) no está instalado. Sube los assets manualmente:')
  console.log(`  gh release create v${version} "${targetAsar}" "${latestFile}" "${zipPath}" "${installerZip}" "${sumsFile}" --title "GEAR ${version}" --notes-file RELEASE_NOTES.md`)
  process.exit(0)
}

try {
  const assets = [targetAsar, latestFile, zipPath, installerZip, sumsFile]
  if (fs.existsSync(setupPath)) assets.push(setupPath)
  execFileSync(
    'gh',
    [
      'release',
      'create',
      `v${version}`,
      ...assets,
      '--title',
      `GEAR ${version}`,
      '--notes-file',
      'RELEASE_NOTES.md'
    ],
    { cwd: root, stdio: 'inherit' }
  )
} catch (error) {
  console.error('\nNo se pudo crear el release. ¿Está gh autenticado?')
  console.error(String(error))
  process.exit(1)
}
