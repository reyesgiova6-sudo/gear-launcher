$ErrorActionPreference = "Stop"
$setup = Get-ChildItem (Join-Path $PSScriptRoot "..\dist") -Filter "GEAR-*-setup.exe" -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending |
  Select-Object -First 1
if (-not $setup) {
  throw "No hay instalador en dist/. Ejecuta npm run dist:setup primero."
}
& (Join-Path $PSScriptRoot "sign-windows.ps1") -Path $setup.FullName
