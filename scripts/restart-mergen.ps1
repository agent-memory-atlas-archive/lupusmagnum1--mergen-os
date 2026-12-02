# Mergen'i yeniden baslatir (kullanici karari 2026-11-01: gelistirme asistanina yeniden baslatma icin kalici izin).
# Yalniz bu klasordeki Mergen'i durdurur: 3000 portunun sahibi + kilit dosyasindaki PID + "node app.js"; alt surecleriyle (/T).
# Tepsi betigiyle (mergen_tray.ps1) ayni baslatma bicimi: gizli pencere, calisma klasoru depo koku.
# Kullanim: powershell -NoProfile -ExecutionPolicy Bypass -File scripts/restart-mergen.ps1
param([switch]$Force)
$ErrorActionPreference = 'SilentlyContinue'
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$LockFile = Join-Path $RootDir 'data\mergen.lock'

function Test-MergenPort {
    try { $tcp = New-Object System.Net.Sockets.TcpClient; $iar = $tcp.BeginConnect('127.0.0.1', 3000, $null, $null)
          $ok = $iar.AsyncWaitHandle.WaitOne(800, $false) -and $tcp.Connected; $tcp.Close(); return $ok } catch { return $false }
}
function Get-MergenPids {
    $ids = [System.Collections.Generic.HashSet[int]]::new()
    $c = Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object -First 1
    if ($c -and $c.OwningProcess -gt 0) { [void]$ids.Add([int]$c.OwningProcess) }
    if (Test-Path $LockFile) { try { $l = [int]((Get-Content $LockFile -Raw | ConvertFrom-Json).pid); if ($l -gt 0 -and (Get-Process -Id $l)) { [void]$ids.Add($l) } } catch {} }
    Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match '(^|\s|")app\.js("|\s|$)' } | ForEach-Object { [void]$ids.Add([int]$_.ProcessId) }
    return @($ids)
}

function Test-ActiveRender {
    # 1. Aktif ffmpeg sureci kontrolu
    $ff = Get-Process -Name 'ffmpeg' -ErrorAction SilentlyContinue
    if ($ff) { return $true }

    # 2. Aktif Python render sureci kontrolu (studio.py veya longform.py render)
    try {
        $py = Get-CimInstance Win32_Process -Filter "Name LIKE 'python%'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match '(studio\.py|longform\.py)\s+render' }
        if ($py) { return $true }
    } catch {}

    # 3. Port aciksa /api/jobs kontrolu
    if (Test-MergenPort) {
        try {
            $resp = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/jobs' -TimeoutSec 2 -ErrorAction Stop
            if ($resp -and $resp.running) {
                foreach ($j in $resp.running) {
                    if ($j.kind -eq 'render' -or $j.kind -eq 'edit' -or $j.kind -eq 'video' -or $j.tool -match 'render|video') { return $true }
                }
            }
        } catch {}
    }

    # 4. Node render-guard kontrolu (SQLite content / pipeline_jobs ve dahili kontroller)
    $guardFile = Join-Path $RootDir 'services\core\render-guard.js'
    if (Test-Path $guardFile) {
        try {
            & node $guardFile | Out-Null
            if ($LASTEXITCODE -ne 0) { return $true }
        } catch {}
    }

    return $false
}

if (-not $Force -and (Test-ActiveRender)) {
    [Console]::Error.WriteLine("Suren video render isi var; Mergen yeniden baslatilamaz.")
    Write-Output "Suren video render isi var; Mergen yeniden baslatilamaz."
    exit 2
}

$old = Get-MergenPids
foreach ($id in $old) { & taskkill.exe /PID $id /T /F | Out-Null }
for ($i = 0; $i -lt 30; $i++) { if (-not (Test-MergenPort) -and -not (Get-MergenPids)) { break }; Start-Sleep -Milliseconds 500 }
Remove-Item $LockFile

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = 'node'; $psi.Arguments = 'app.js'; $psi.WorkingDirectory = $RootDir
$psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden; $psi.CreateNoWindow = $true; $psi.UseShellExecute = $false
$p = [System.Diagnostics.Process]::Start($psi)
for ($i = 0; $i -lt 180; $i++) { if (Test-MergenPort) { break }; Start-Sleep -Milliseconds 500 }
if (Test-MergenPort) { "Mergen yeniden baslatildi (durdurulan: $($old -join ', '); yeni PID $($p.Id)); HUD hazir." }
else { "Mergen baslatildi (PID $($p.Id)) ama HUD 90 sn icinde acilmadi; logs\mergen.log dosyasina bakin."; exit 1 }
