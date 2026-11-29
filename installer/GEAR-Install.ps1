param(
  [string]$InstallDir = "$env:LOCALAPPDATA\Programs\GEAR",
  [string]$ZipPath = "",
  [switch]$NoShortcuts,
  [switch]$NoRegistry,
  [switch]$NoLaunch,
  [switch]$ForceExe
)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ProgressPreference = 'SilentlyContinue'
$repo = 'reyesgiova6-sudo/gear-launcher'

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "  $Message" -ForegroundColor Cyan
}

Write-Host ""
Write-Host "  ============================================" -ForegroundColor Magenta
Write-Host "        GEAR Launcher - Instalador" -ForegroundColor White
Write-Host "  ============================================" -ForegroundColor Magenta

try {
  if (-not $ZipPath) {
    Write-Step 'Buscando la ultima version en GitHub...'
    $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases/latest" -Headers @{ 'User-Agent' = 'GEAR-Installer' } -TimeoutSec 60
    $asset = $release.assets | Where-Object { $_.name -like '*-portable.zip' } | Select-Object -First 1
    if (-not $asset) { throw 'No se encontro el ZIP portable en la ultima release.' }
    $ZipPath = Join-Path $env:TEMP ("GEAR-" + $release.tag_name + ".zip")
    $size = [math]::Round($asset.size / 1MB, 1)
    Write-Step "Descargando $($asset.name) ($size MB)..."
    Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $ZipPath -UseBasicParsing -TimeoutSec 1800
  }

  if (-not (Test-Path -LiteralPath $ZipPath)) {
    throw "No existe el ZIP: $ZipPath"
  }

  $temp = Join-Path $env:TEMP ("GEAR-extract-" + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $temp | Out-Null
  try {
    Write-Step 'Extrayendo archivos...'
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $temp -Force

    $entries = @(Get-ChildItem -LiteralPath $temp)
    if ($entries.Count -eq 1 -and $entries[0].PSIsContainer -and (Test-Path (Join-Path $entries[0].FullName 'GEAR.exe'))) {
      $sourcePath = $entries[0].FullName
    } else {
      $sourcePath = $temp
    }
    if (-not (Test-Path (Join-Path $sourcePath 'GEAR.exe'))) {
      throw 'El ZIP no contiene GEAR.exe.'
    }

    Write-Step "Instalando en $InstallDir..."
    New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
    Get-Process -Name GEAR -ErrorAction SilentlyContinue |
      Where-Object { $_.Path -and $_.Path.StartsWith($InstallDir, [StringComparison]::OrdinalIgnoreCase) } |
      Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 600

    # Conserva el GEAR.exe existente: si Smart App Control ya lo permite, reemplazarlo por otro
    # ejecutable sin firmar haría que Windows lo bloqueara. Solo se actualiza el código (app.asar).
    $existingExe = Join-Path $InstallDir 'GEAR.exe'
    $backupExe = $null
    if ((Test-Path -LiteralPath $existingExe) -and -not $ForceExe) {
      $backupExe = Join-Path $env:TEMP ('GEAR-exe-' + [guid]::NewGuid().ToString('N') + '.exe')
      Copy-Item -LiteralPath $existingExe -Destination $backupExe -Force
      Write-Step 'Conservando el ejecutable actual para evitar bloqueos de Windows...'
    }

    Get-ChildItem -LiteralPath $InstallDir -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    Copy-Item -Path (Join-Path $sourcePath '*') -Destination $InstallDir -Recurse -Force

    if ($backupExe -and (Test-Path -LiteralPath $backupExe)) {
      Copy-Item -LiteralPath $backupExe -Destination $existingExe -Force
      Remove-Item -LiteralPath $backupExe -Force -ErrorAction SilentlyContinue
    } else {
      $sac = (Get-ItemProperty -Path 'HKLM:\SYSTEM\CurrentControlSet\Control\CI\Policy' -Name 'VerifiedAndReputablePolicyState' -ErrorAction SilentlyContinue).VerifiedAndReputablePolicyState
      if ($sac -eq 1) {
        Write-Host ""
        Write-Host "  Aviso: Smart App Control esta activado y GEAR.exe no esta firmado." -ForegroundColor Yellow
        Write-Host "  Si Windows lo bloquea, usa una version firmada o desactiva SAC manualmente." -ForegroundColor Yellow
      }
    }

    $version = 'desconocida'
    $versionFile = Join-Path $InstallDir 'version.txt'
    if (Test-Path -LiteralPath $versionFile) {
      $version = (Get-Content -LiteralPath $versionFile -Raw).Trim()
    }

    $exe = Join-Path $InstallDir 'GEAR.exe'
    $icon = Join-Path $InstallDir 'icon.ico'
    if (-not (Test-Path -LiteralPath $icon)) { $icon = $exe }

    if (-not $NoShortcuts) {
      Write-Step 'Creando accesos directos...'
      $shell = New-Object -ComObject WScript.Shell

      $desktop = [Environment]::GetFolderPath('Desktop')
      $desktopLink = Join-Path $desktop 'GEAR.lnk'
      $shortcut = $shell.CreateShortcut($desktopLink)
      $shortcut.TargetPath = $exe
      $shortcut.WorkingDirectory = $InstallDir
      $shortcut.IconLocation = "$icon,0"
      $shortcut.Description = 'GEAR Launcher - Minecraft Java'
      $shortcut.Save()

      $startDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'GEAR'
      New-Item -ItemType Directory -Force -Path $startDir | Out-Null
      $startLink = Join-Path $startDir 'GEAR.lnk'
      $shortcut = $shell.CreateShortcut($startLink)
      $shortcut.TargetPath = $exe
      $shortcut.WorkingDirectory = $InstallDir
      $shortcut.IconLocation = "$icon,0"
      $shortcut.Description = 'GEAR Launcher - Minecraft Java'
      $shortcut.Save()
    }

    $uninstallPs1 = @"
`$ErrorActionPreference = 'SilentlyContinue'
`$installDir = '$($InstallDir.Replace("'", "''"))'
Remove-Item -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'GEAR.lnk') -Force
`$startDir = Join-Path ([Environment]::GetFolderPath('Programs')) 'GEAR'
Remove-Item -LiteralPath (Join-Path `$startDir 'GEAR.lnk') -Force
Remove-Item -LiteralPath `$startDir -Force
Remove-Item -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GEAR' -Recurse -Force
Start-Process -WindowStyle Hidden -FilePath 'powershell.exe' -ArgumentList @('-NoProfile','-Command',"Start-Sleep -Seconds 2; Remove-Item -LiteralPath '`$installDir' -Recurse -Force")
"@
    Set-Content -LiteralPath (Join-Path $InstallDir 'Uninstall.ps1') -Value $uninstallPs1 -Encoding UTF8
    $uninstallCmd = "@echo off`r`npowershell.exe -NoProfile -ExecutionPolicy Bypass -File `"%~dp0Uninstall.ps1`"`r`n"
    Set-Content -LiteralPath (Join-Path $InstallDir 'Uninstall.cmd') -Value $uninstallCmd -Encoding ASCII

    Write-Step 'Registrando en Agregar o quitar programas...'
    if (-not $NoRegistry) {
      $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\GEAR'
      New-Item -Path $key -Force | Out-Null
      Set-ItemProperty -Path $key -Name 'DisplayName' -Value 'GEAR Launcher'
      Set-ItemProperty -Path $key -Name 'DisplayVersion' -Value $version
      Set-ItemProperty -Path $key -Name 'Publisher' -Value 'GEAR'
      Set-ItemProperty -Path $key -Name 'InstallLocation' -Value $InstallDir
      Set-ItemProperty -Path $key -Name 'DisplayIcon' -Value $exe
      Set-ItemProperty -Path $key -Name 'UninstallString' -Value ('"' + (Join-Path $InstallDir 'Uninstall.cmd') + '"')
      Set-ItemProperty -Path $key -Name 'NoModify' -Value 1 -Type DWord
      Set-ItemProperty -Path $key -Name 'NoRepair' -Value 1 -Type DWord
    }

    Write-Host ""
    Write-Host "  GEAR $version instalado correctamente." -ForegroundColor Green
    Write-Host "  Carpeta: $InstallDir" -ForegroundColor Gray
    Write-Host "  Tus datos siguen en %APPDATA%\GEAR" -ForegroundColor Gray

    if (-not $NoLaunch) {
      Start-Process -FilePath $exe -WorkingDirectory $InstallDir
    }
  } finally {
    Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
  }
} catch {
  Write-Host ""
  Write-Host "  ERROR: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "  Si el problema persiste, usa el ZIP portable manualmente." -ForegroundColor Yellow
  Read-Host 'Pulsa Enter para cerrar'
  exit 1
}
