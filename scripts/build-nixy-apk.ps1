# Mergen OS - Nixy Mobile APK Build Script
# Usage: powershell -ExecutionPolicy Bypass -File scripts\build-nixy-apk.ps1

Write-Host "=================================================" -ForegroundColor Cyan
Write-Host " MERGEN OS :: Nixy Mobile Companion APK Builder  " -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Cyan

$AppDir = Join-Path $PSScriptRoot "..\apps\nixy_mobile"

# 1. Check Flutter
$FlutterCmd = Get-Command flutter -ErrorAction SilentlyContinue
if (-not $FlutterCmd) {
    Write-Host "[!] Flutter SDK bulunamadı." -ForegroundColor Yellow
    Write-Host "    Flutter SDK'yı indirmek için: https://docs.flutter.dev/get-started/install/windows" -ForegroundColor Gray
    Write-Host "    Veya GitHub Actions bulut derleyicisini kullanabilirsiniz (.github/workflows/build-nixy-apk.yml)." -ForegroundColor Gray
    exit 1
}

# 2. Check Java
$JavaCmd = Get-Command java -ErrorAction SilentlyContinue
if (-not $JavaCmd) {
    Write-Host "[!] Java SDK (JDK 17) bulunamadı." -ForegroundColor Yellow
    Write-Host "    Yüklemek için: winget install Microsoft.OpenJDK.17" -ForegroundColor Gray
    exit 1
}

Push-Location $AppDir
try {
    Write-Host "[*] Bağımlılıklar yükleniyor (flutter pub get)..." -ForegroundColor Cyan
    flutter pub get

    Write-Host "[*] Testler doğrulanıyor (flutter test)..." -ForegroundColor Cyan
    flutter test

    Write-Host "[*] Release APK derleniyor (flutter build apk --release)..." -ForegroundColor Cyan
    flutter build apk --release

    $ApkPath = Join-Path $AppDir "build\app\outputs\flutter-apk\app-release.apk"
    if (Test-Path $ApkPath) {
        $FileSizeMB = [math]::Round((Get-Item $ApkPath).Length / 1MB, 2)
        Write-Host "=================================================" -ForegroundColor Green
        Write-Host " [✔] APK Başarıyla Derlendi!" -ForegroundColor Green
        Write-Host " Konum: $ApkPath" -ForegroundColor White
        Write-Host " Boyut: $FileSizeMB MB" -ForegroundColor White
        Write-Host "=================================================" -ForegroundColor Green
    }
}
finally {
    Pop-Location
}
