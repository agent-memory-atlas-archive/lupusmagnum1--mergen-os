# Mergen OS - baslatici. Mergen calismiyorsa baslatir (kucultulmus konsol; Ctrl+C ile temiz kapanir), hazir olunca
# HUD'i kenarsiz tam ekran uygulama penceresinde acar (Microsoft Edge "app" modu; ayri profil). Yeni bagimlilik yok.
# Kullanim: mergen-launch.ps1 [-NoWindow] [-DryRun]
#   -NoWindow : yalniz Mergen'i baslatir, pencere acmaz.   -DryRun : hicbir sey baslatmaz; ne yapacagini yazar.
# Tam ekrandan cikis: F11. Pencereyi kapatma: Alt+F4 (Mergen arka planda calismaya devam eder).
param([switch]$NoWindow, [switch]$DryRun)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Base = 'http://127.0.0.1:3000'
$Url = "$Base/?full=1"
function Test-Up { try { return ((Invoke-WebRequest -UseBasicParsing -Uri "$Base/api/status" -TimeoutSec 3).StatusCode -eq 200) } catch { return $false } }
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
$npm = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
$profileDir = Join-Path $env:LOCALAPPDATA 'Mergen\app-profile'
$up = Test-Up
if ($DryRun) {
  [pscustomobject]@{ root = (Test-Path -LiteralPath (Join-Path $Root 'app.js')); npm = [bool]$npm; edge = [bool]$edge; running = $up; wouldStart = (-not $up); wouldOpenWindow = (-not $NoWindow) } | ConvertTo-Json -Compress
  exit 0
}
if (-not (Test-Path -LiteralPath (Join-Path $Root 'app.js'))) { Write-Output 'LAUNCH FAIL: app.js bulunamadi'; exit 1 }
if (-not $up) {
  if (-not $npm) { Write-Output 'LAUNCH FAIL: npm bulunamadi'; exit 1 }
  $logs = Join-Path $Root 'logs'; if (-not (Test-Path -LiteralPath $logs)) { New-Item -ItemType Directory -Path $logs | Out-Null }
  $cmd = "title Mergen (Ctrl+C ile temiz kapat) && cd /d `"$Root`" && npm start >> `"$logs\mergen-console.log`" 2>&1"
  Start-Process -FilePath $env:ComSpec -ArgumentList '/c', $cmd -WindowStyle Minimized | Out-Null
  $deadline = (Get-Date).AddSeconds(120)
  do { Start-Sleep -Seconds 2; $up = Test-Up } while (-not $up -and (Get-Date) -lt $deadline)
  if (-not $up) { Write-Output 'LAUNCH FAIL: Mergen 120 sn icinde hazir olmadi (logs\mergen-console.log)'; exit 1 }
  Write-Output 'Mergen baslatildi.'
} else { Write-Output 'Mergen zaten calisiyor.' }
if ($NoWindow) { exit 0 }
if (-not $edge) { Write-Output 'LAUNCH WARN: Microsoft Edge bulunamadi; pencere acilamadi. Tarayicida acin: ' + $Url; exit 0 }
Start-Process -FilePath $edge -ArgumentList "--app=$Url", '--start-fullscreen', "--user-data-dir=`"$profileDir`"", '--no-first-run', '--no-default-browser-check' | Out-Null
Write-Output 'Tam ekran pencere acildi.'
