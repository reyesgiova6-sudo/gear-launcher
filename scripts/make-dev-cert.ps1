param(
  [string]$OutputDir = "",
  [string]$Password = "gear-dev",
  [switch]$Trust
)

$ErrorActionPreference = "Stop"
if (-not $OutputDir) {
  $OutputDir = Join-Path $PSScriptRoot "..\certs"
}
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null

$subject = "CN=GEAR Launcher (Development), O=GEAR, C=ES"
$existing = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
  Where-Object { $_.Subject -eq $subject -and $_.NotAfter -gt (Get-Date).AddMonths(6) } |
  Sort-Object NotAfter -Descending |
  Select-Object -First 1

if ($existing) {
  $cert = $existing
  Write-Host "Usando certificado existente: $($cert.Thumbprint)"
} else {
  $cert = New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject $subject `
    -KeyUsage DigitalSignature `
    -FriendlyName "GEAR Dev Code Signing" `
    -CertStoreLocation Cert:\CurrentUser\My `
    -NotAfter (Get-Date).AddYears(3) `
    -KeyExportPolicy Exportable
  Write-Host "Certificado creado: $($cert.Thumbprint)"
}

$pfxPath = Join-Path $OutputDir "gear-dev.pfx"
$cerPath = Join-Path $OutputDir "gear-dev.cer"
$secure = ConvertTo-SecureString -String $Password -Force -AsPlainText

Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $secure -Force | Out-Null
Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null

if ($Trust) {
  Write-Host "ATENCION: vas a instalar el certificado como de confianza para el usuario actual."
  Write-Host "Solo hazlo en un equipo de desarrollo. Para distribucion publica usa SignPath o Azure Trusted Signing."
  Import-Certificate -FilePath $cerPath -CertStoreLocation Cert:\CurrentUser\Root | Out-Null
  Import-Certificate -FilePath $cerPath -CertStoreLocation Cert:\CurrentUser\TrustedPublisher | Out-Null
  Write-Host "Certificado marcado como de confianza (CurrentUser)."
} else {
  Write-Host "Certificado NO instalado como de confianza (no se mostrara ninguna advertencia de CA)."
  Write-Host "Para confiar solo en este PC: scripts\make-dev-cert.ps1 -Trust"
}

Write-Host ""
Write-Host "  PFX:  $pfxPath"
Write-Host "  CER:  $cerPath"
Write-Host "  Pass: $Password"
Write-Host ""
Write-Host "IMPORTANTE: este certificado es para desarrollo local."
Write-Host "Para distribuir publicamente necesitas un certificado OV/EV, SignPath o Azure Trusted Signing."
