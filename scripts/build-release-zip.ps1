# Mergen OS — Clean GitHub Release Packager
# Exports the sanitized `public` branch into a ready-to-install ZIP + SHA-256 checksum.
param(
  [string]$Branch = "public",
  [string]$Version = "3.0.0"
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$DistDir = Join-Path $Root "dist"
New-Item -ItemType Directory -Force -Path $DistDir | Out-Null

$ZipName = "Mergen-OS-v$Version-win64.zip"
$ZipPath = Join-Path $DistDir $ZipName
$ShaPath = "$ZipPath.sha256"

if (Test-Path $ZipPath) { Remove-Item $ZipPath -Force }
if (Test-Path $ShaPath) { Remove-Item $ShaPath -Force }

Write-Host "Packaging clean '$Branch' branch into $ZipPath ..."
git archive --format=zip --prefix="Mergen-OS-v$Version/" -o $ZipPath $Branch

$Hash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToLower()
"$Hash  $ZipName" | Set-Content -Path $ShaPath -Encoding ASCII

$SizeMB = [Math]::Round((Get-Item $ZipPath).Length / 1MB, 2)
Write-Host "READY: $ZipPath ($SizeMB MB)"
Write-Host "SHA256: $Hash"
