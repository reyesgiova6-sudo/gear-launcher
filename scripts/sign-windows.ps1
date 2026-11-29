param(
  [Parameter(Mandatory = $true)][string[]]$Path,
  [string]$PfxPath = "",
  [string]$Password = "gear-dev",
  [string]$TimestampServer = "http://timestamp.digicert.com"
)

$ErrorActionPreference = "Stop"

if (-not $PfxPath) {
  $PfxPath = Join-Path $PSScriptRoot "..\certs\gear-dev.pfx"
}

if (Test-Path -LiteralPath $PfxPath) {
  $secure = ConvertTo-SecureString -String $Password -Force -AsPlainText
  $cert = Import-PfxCertificate -FilePath $PfxPath -CertStoreLocation Cert:\CurrentUser\My -Password $secure -Exportable
} else {
  $cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert |
    Sort-Object NotAfter -Descending |
    Select-Object -First 1
}

if (-not $cert) {
  throw "No hay certificado de firma. Ejecuta scripts/make-dev-cert.ps1 o configura un PFX."
}

foreach ($file in $Path) {
  if (-not (Test-Path -LiteralPath $file)) {
    throw "No existe el archivo a firmar: $file"
  }
  Write-Host "Firmando $file ..."
  try {
    Set-AuthenticodeSignature -FilePath $file -Certificate $cert -HashAlgorithm SHA256 -TimestampServer $TimestampServer | Out-Null
  } catch {
    Write-Host "No se pudo usar el timestamp; se firma sin sello de tiempo." -ForegroundColor Yellow
    Set-AuthenticodeSignature -FilePath $file -Certificate $cert -HashAlgorithm SHA256 | Out-Null
  }
  $signature = Get-AuthenticodeSignature -FilePath $file
  Write-Host "  Estado: $($signature.Status) - $($signature.SignerCertificate.Subject)"
  if ($signature.Status -eq "NotSigned") {
    throw "El archivo no quedó firmado: $file"
  }
}
