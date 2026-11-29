import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const version = pkg.version
const payload = path.join(root, 'dist', 'GEAR-portable')
const output = path.join(root, 'dist', `GEAR-${version}-setup.exe`)
const buildDir = path.join(root, 'dist', 'nsis-build')

if (!fs.existsSync(path.join(payload, 'GEAR.exe'))) {
  console.error('No existe dist/GEAR-portable. Ejecuta primero: npm run dist:portable')
  process.exit(1)
}

function findMakensis() {
  if (process.env.MAKENSIS_PATH && fs.existsSync(process.env.MAKENSIS_PATH)) {
    return process.env.MAKENSIS_PATH
  }
  const candidates = [
    path.join(process.env.LOCALAPPDATA || '', 'electron-builder', 'Cache'),
    'C:\\Program Files (x86)\\NSIS',
    'C:\\Program Files\\NSIS'
  ]
  for (const base of candidates) {
    if (!base || !fs.existsSync(base)) continue
    const stack = [base]
    let guard = 0
    while (stack.length && guard++ < 2000) {
      const dir = stack.pop()
      let entries = []
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true })
      } catch {
        continue
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name)
        if (entry.isFile() && entry.name.toLowerCase() === 'makensis.exe') return full
        if (entry.isDirectory() && !entry.name.startsWith('.')) stack.push(full)
      }
    }
  }
  return null
}

const makensis = findMakensis()
if (!makensis) {
  console.error('No se encontró makensis.exe. Instala NSIS o define MAKENSIS_PATH.')
  process.exit(1)
}

const versionParts = version.split('.').map((part) => Number(part) || 0)
while (versionParts.length < 4) versionParts.push(0)
const fileVersion = versionParts.slice(0, 4).join('.')

const nsi = `Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

Name "GEAR Launcher"
OutFile "${output.replace(/\\/g, '\\\\')}"
InstallDir "$LOCALAPPDATA\\Programs\\GEAR"
InstallDirRegKey HKCU "Software\\GEAR" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "GEAR Launcher"

VIProductVersion "${fileVersion}"
VIAddVersionKey "ProductName" "GEAR Launcher"
VIAddVersionKey "FileDescription" "Instalador de GEAR Launcher"
VIAddVersionKey "FileVersion" "${version}"
VIAddVersionKey "ProductVersion" "${version}"
VIAddVersionKey "LegalCopyright" "GEAR Launcher"

!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\\GEAR.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir GEAR Launcher"
!define MUI_FINISHPAGE_LINK "github.com/reyesgiova6-sudo/gear-launcher"
!define MUI_FINISHPAGE_LINK_LOCATION "https://github.com/reyesgiova6-sudo/gear-launcher"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "English"

Section "GEAR Launcher" SecMain
  SetShellVarContext current
  nsExec::Exec 'cmd /c tasklist /FI "IMAGENAME eq GEAR.exe" /NH | findstr /I "GEAR.exe"'
  Pop $0
  \${If} $0 == 0
    MessageBox MB_OK|MB_ICONSTOP "GEAR está abierto. Ciérralo y ejecuta de nuevo el instalador para actualizar en el mismo sitio."
    Abort
  \${EndIf}
  SetOutPath "$INSTDIR"
  IfFileExists "$INSTDIR\\GEAR.exe" keep_exe install_new
  keep_exe:
    File /r /x GEAR.exe "${payload.replace(/\\/g, '\\\\')}\\*.*"
    Goto files_done
  install_new:
    File /r "${payload.replace(/\\/g, '\\\\')}\\*.*"
  files_done:

  WriteUninstaller "$INSTDIR\\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\\GEAR"
  CreateShortcut "$SMPROGRAMS\\GEAR\\GEAR.lnk" "$INSTDIR\\GEAR.exe" "" "$INSTDIR\\icon.ico" 0
  CreateShortcut "$DESKTOP\\GEAR.lnk" "$INSTDIR\\GEAR.exe" "" "$INSTDIR\\icon.ico" 0

  WriteRegStr HKCU "Software\\GEAR" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "DisplayName" "GEAR Launcher"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "DisplayVersion" "${version}"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "Publisher" "GEAR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "DisplayIcon" "$INSTDIR\\GEAR.exe"
  WriteRegStr HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "UninstallString" "$INSTDIR\\Uninstall.exe"
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "NoModify" 1
  WriteRegDWORD HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$SMPROGRAMS\\GEAR\\GEAR.lnk"
  RMDir "$SMPROGRAMS\\GEAR"
  Delete "$DESKTOP\\GEAR.lnk"
  DeleteRegKey HKCU "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\GEAR"
  DeleteRegKey HKCU "Software\\GEAR"
  RMDir /r "$INSTDIR"
SectionEnd
`

fs.mkdirSync(buildDir, { recursive: true })
const scriptPath = path.join(buildDir, 'GEAR.nsi')
fs.writeFileSync(scriptPath, nsi, 'utf8')

console.log(`Compilando instalador con ${makensis}…`)
execFileSync(makensis, ['/V2', scriptPath], { stdio: 'inherit', cwd: buildDir })
if (!fs.existsSync(output)) {
  console.error('makensis terminó pero no se creó el instalador.')
  process.exit(1)
}
console.log(`Instalador listo: ${output} (${(fs.statSync(output).size / 1024 ** 2).toFixed(1)} MB)`)
