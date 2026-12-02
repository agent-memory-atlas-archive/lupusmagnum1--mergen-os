# Mergen OS - Windows System Tray Launcher
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = Split-Path -Parent $ScriptDir
$IconPath = Join-Path $RootDir "apps\hud\assets\favicon.ico"

# Tek kopya (2026-10-24): Mergen acilista tepsiyi kendisi baslatir; kullanici Mergen-Tray.vbs'yi de acarsa ikinci simge olmaz
$trayCreated = $false
$trayMutex = New-Object System.Threading.Mutex($true, "Local\MergenOS_Tray_2026", [ref]$trayCreated)
if (-not $trayCreated) { exit }

# Yalniz bu Mergen: port 3000'i dinleyen ve app.js calistiran node (onceki surum penceresiz BUTUN node sureclerini kapatiyordu)
function Get-MergenPid {
    foreach ($l in (netstat -ano -p tcp)) {
        if ($l -match '^\s*TCP\s+\S+:3000\s+0\.0\.0\.0:0\s+\S+\s+(\d+)\s*$') {
            $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($Matches[1])" -ErrorAction SilentlyContinue
            if ($p -and $p.Name -eq 'node.exe' -and $p.CommandLine -match '\bapp\.js') { return [int]$p.ProcessId }
        }
    }
    return $null
}
$LockFile = Join-Path $RootDir "data\mergen.lock"
# Bu klasordeki butun Mergen kopyalari: port sahibi + kilit dosyasindaki PID + klasor icinde calisan tum node ve yan surecler
function Get-MergenPids {
    $ids = [System.Collections.Generic.HashSet[int]]::new()
    $p = Get-MergenPid; if ($p) { [void]$ids.Add($p) }
    try {
        if (Test-Path $LockFile) {
            $l = [int]((Get-Content $LockFile -Raw | ConvertFrom-Json).pid)
            if ($l -gt 0) {
                $q = Get-CimInstance Win32_Process -Filter "ProcessId=$l" -ErrorAction SilentlyContinue
                if ($q) { [void]$ids.Add($l) }
            }
        }
    } catch {}

    # RootDir altinda calisan node ve python yan surecleri (companion, voice vb.)
    try {
        $escaped = [regex]::Escape($RootDir)
        $all = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
            $_.ProcessId -ne $PID -and (
                ($_.CommandLine -and $_.CommandLine -match $escaped) -or
                ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'app\.js')
            )
        }
        foreach ($proc in $all) {
            [void]$ids.Add($proc.ProcessId)
        }
    } catch {}

    return @($ids)
}
function Test-MergenPort {
    try { $tcp = New-Object System.Net.Sockets.TcpClient; $iar = $tcp.BeginConnect("127.0.0.1", 3000, $null, $null)
          $ok = $iar.AsyncWaitHandle.WaitOne(800, $false) -and $tcp.Connected; $tcp.Close(); return $ok } catch { return $false }
}
function Stop-Mergen {
    foreach ($mp in (Get-MergenPids)) {
        try { & taskkill.exe /PID $mp /T /F | Out-Null } catch {}
    }
    # Gercekten kapanana kadar bekle (en cok 15 sn); yoksa yeni kopya eskisiyle ust uste biner
    for ($i = 0; $i -lt 30; $i++) { if (-not (Get-MergenPids) -and -not (Test-MergenPort)) { break }; Start-Sleep -Milliseconds 500 }
    Remove-Item $LockFile -ErrorAction SilentlyContinue
}

function Start-MergenDaemon {
    $portActive = Test-MergenPort
    $pids = Get-MergenPids
    if ($portActive -or ($pids.Count -gt 0)) {
        return # Tek kopya garantisi: zaten bir Mergen calisiyor
    }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "node"
    $psi.Arguments = "app.js"
    $psi.WorkingDirectory = $RootDir
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $psi.CreateNoWindow = $true
    $psi.UseShellExecute = $false
    [System.Diagnostics.Process]::Start($psi) | Out-Null
}

function Open-Url($url) {
    Start-Process $url
}

function Restart-Mergen {
    $notifyIcon.ShowBalloonTip(3000, "Mergen OS", "Mergen yeniden baslatiliyor...", [System.Windows.Forms.ToolTipIcon]::Info)
    Stop-Mergen
    Start-MergenDaemon
    # HUD hazir olunca (en cok 90 sn) one ac; mesaj kutusu yerine HUD'un kendisi acilir
    for ($i = 0; $i -lt 180; $i++) { if (Test-MergenPort) { break }; Start-Sleep -Milliseconds 500; [System.Windows.Forms.Application]::DoEvents() }
    if (Test-MergenPort) { Open-Url "http://127.0.0.1:3000" }
    else { [System.Windows.Forms.MessageBox]::Show("Mergen yeniden baslatildi ama HUD 90 saniyede acilmadi. logs\mergen.log dosyasina bakin.", "Mergen OS", [System.Windows.Forms.MessageBoxButtons]::OK, [System.Windows.Forms.MessageBoxIcon]::Warning) | Out-Null }
}

# Start background daemon if not already running
Start-MergenDaemon

# Context Menu
$contextMenu = New-Object System.Windows.Forms.ContextMenuStrip

$itemHud = $contextMenu.Items.Add("Mergen HUD Ac")
$itemHud.Font = New-Object System.Drawing.Font($itemHud.Font, [System.Drawing.FontStyle]::Bold)
$itemHud.add_Click({ Open-Url "http://127.0.0.1:3000" })

$contextMenu.Items.Add("-") | Out-Null

$itemSetup = $contextMenu.Items.Add("Kurulum ve Model Ayarlari")
$itemSetup.add_Click({ Open-Url "http://127.0.0.1:3000/setup" })

$itemOps = $contextMenu.Items.Add("Canli Butce ve Model Izleme")
$itemOps.add_Click({ Open-Url "http://127.0.0.1:3000/ops" })

$contextMenu.Items.Add("-") | Out-Null

$itemRestart = $contextMenu.Items.Add("Mergeni Yeniden Baslat")
$itemRestart.add_Click({ Restart-Mergen })

$itemExit = $contextMenu.Items.Add("Mergeni Kapat")
$itemExit.add_Click({
    Stop-Mergen
    $notifyIcon.Visible = $false
    $appContext.ExitThread()
    [System.Windows.Forms.Application]::Exit()
})

# Tray Icon
$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
if (Test-Path $IconPath) {
    $notifyIcon.Icon = New-Object System.Drawing.Icon($IconPath)
} else {
    $notifyIcon.Icon = [System.Drawing.SystemIcons]::Application
}
$notifyIcon.ContextMenuStrip = $contextMenu
$notifyIcon.Text = "Mergen OS - Komuta Merkezi"
$notifyIcon.Visible = $true

$notifyIcon.add_DoubleClick({
    Open-Url "http://127.0.0.1:3000"
})

$notifyIcon.ShowBalloonTip(3000, "Mergen OS Aktif", "Mergen arka planda calisiyor. Cift tiklayarak HUD acabilirsiniz.", [System.Windows.Forms.ToolTipIcon]::Info)

# Run message loop with ApplicationContext so it stays resident
$appContext = New-Object System.Windows.Forms.ApplicationContext
[System.Windows.Forms.Application]::Run($appContext)
