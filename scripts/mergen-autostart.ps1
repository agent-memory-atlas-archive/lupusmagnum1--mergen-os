# Mergen OS - oturum acilisinda otomatik baslatma. Kullanicinin Baslangic klasorune bir kisayol koyar veya kaldirir.
# Kayit defteri, zamanlanmis gorev veya servis OLUSTURMAZ; yonetici yetkisi gerekmez.
# Kullanim: mergen-autostart.ps1 -Action install | uninstall | status
param([ValidateSet('install', 'uninstall', 'status')][string]$Action = 'status')
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$launcher = Join-Path $PSScriptRoot 'mergen-launch.ps1'
$lnk = Join-Path ([Environment]::GetFolderPath('Startup')) 'Mergen.lnk'
$regKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\StartupFolder'

function Get-Approved {
  try {
    $bytes = (Get-ItemProperty $regKey -ErrorAction SilentlyContinue)."Mergen.lnk"
    if ($null -eq $bytes) { return $true }
    return ($bytes[0] -eq 2)
  } catch { return $true }
}

if ($Action -eq 'status') {
  $ins = Test-Path -LiteralPath $lnk
  $app = if ($ins) { Get-Approved } else { $false }
  [pscustomobject]@{ installed = $ins; launcher = (Test-Path -LiteralPath $launcher); enabled = $app } | ConvertTo-Json -Compress
  exit 0
}
if ($Action -eq 'uninstall') {
  if (Test-Path -LiteralPath $lnk) { Remove-Item -LiteralPath $lnk -Confirm:$false }
  try { Remove-ItemProperty -Path $regKey -Name 'Mergen.lnk' -ErrorAction SilentlyContinue } catch {}
  Write-Output 'Otomatik baslatma kaldirildi.'
  exit 0
}
if (-not (Test-Path -LiteralPath $launcher)) { Write-Output 'INSTALL FAIL: baslatici bulunamadi'; exit 1 }
$sh = New-Object -ComObject WScript.Shell
$s = $sh.CreateShortcut($lnk)
$s.TargetPath = (Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe')
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$launcher`""
$s.WorkingDirectory = $Root
$s.WindowStyle = 7
$s.Description = 'Mergen OS'
$s.Save()
try {
  Set-ItemProperty -Path $regKey -Name 'Mergen.lnk' -Value ([byte[]](0x02,0,0,0,0,0,0,0,0,0,0,0)) -ErrorAction SilentlyContinue
} catch {}
Write-Output 'Otomatik baslatma kuruldu ve etkinlestirildi (Baslangic klasoru: Mergen.lnk).'
