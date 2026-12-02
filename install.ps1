# Mergen OS - one-click installer for Windows (install/1). Lansman kapisi G2 (docs/LAUNCH-PLAN.md), 2026-11-06.
# Double-click Install-Mergen.cmd, or: powershell -ExecutionPolicy Bypass -File install.ps1 [-Yes] [-WithPython] [-NoShortcut] [-NoLaunch] [-DryRun] [-Import <package folder>]
#
# What it does (all inside this folder and the current user's profile; NO administrator rights, NO registry, NO services, NO firewall):
#   1. Node.js 24+: uses the installed one, otherwise downloads the pinned portable Node into .\runtime\node and verifies its SHA-256
#      against nodejs.org's SHASUMS256.txt (nothing is installed system-wide).
#   2. npm ci (exact versions from package-lock.json).
#   3. .env from .env.example (only if .env does not exist; never overwritten), logs\ folder.
#   4. Optional: Python virtual environment for voice/video (studio\.venv) - asked, default No.
#   5. Desktop + Start menu shortcuts "Mergen OS" -> start-mergen.cmd (current user only).
#   5b. Optional -Import: restores a moving package made by scripts\migrate-export.js (docs/MIGRATION.md); keys only if the package has them (encrypted; the import script asks for that package passphrase).
#   6. Starts Mergen OS and opens the welcome page (http://localhost:3000/welcome).
# Keys and accounts are never asked here: the welcome page guides you and every connection needs your own approval.
param([switch]$Yes, [switch]$WithPython, [switch]$NoShortcut, [switch]$NoLaunch, [switch]$DryRun, [switch]$PortableNode, [string]$Import)   # PortableNode: kurulu Node olsa da tasinabilir kopya
$ErrorActionPreference = 'Stop'
$NodeVersion = '24.21.0'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root
$plan = New-Object System.Collections.ArrayList

function Say($m, $c = 'Gray') { Write-Host $m -ForegroundColor $c }
function Step($m) { Say ''; Say "==> $m" 'Cyan' }
function Ask($q, $def) {
  if ($Yes) { return $def }
  $d = if ($def) { 'Y/n' } else { 'y/N' }
  $a = Read-Host "$q [$d]"
  if ([string]::IsNullOrWhiteSpace($a)) { return $def }
  return $a -match '^(y|yes|e|evet)$'
}
function Do-Or-Plan($desc, [scriptblock]$action) {
  if ($DryRun) { [void]$plan.Add($desc); Say "   (dry run) $desc" 'DarkGray'; return }
  & $action
}

Say 'Mergen OS installer' 'Green'
Say "Folder: $Root"
if (-not (Test-Path (Join-Path $Root 'app.js'))) { Say 'app.js not found: run this file from the Mergen OS folder.' 'Red'; exit 1 }
if ([Environment]::OSVersion.Platform -ne 'Win32NT') { Say 'Windows 10/11 is required.' 'Red'; exit 1 }
if (-not [Environment]::Is64BitOperatingSystem) { Say '64-bit Windows is required.' 'Red'; exit 1 }

# ---- 1. Node.js
Step 'Node.js'
$nodeExe = $null
$local = Join-Path $Root 'runtime\node\node.exe'
if (Test-Path $local) { $nodeExe = $local }
elseif (-not $PortableNode) {
  # start-mergen.cmd ile ayni sira: Program Files\nodejs, sonra PATH'teki node (PATH'te eski bir surum one gecebilir)
  $cands = @((Join-Path $env:ProgramFiles 'nodejs\node.exe')) + @(Get-Command node -All -ErrorAction SilentlyContinue | ForEach-Object { $_.Source })
  $old = $null
  foreach ($c in ($cands | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique)) {
    $v = (& $c -v) -replace '^v', ''
    if ([int]($v.Split('.')[0]) -ge 24) { $nodeExe = $c; Say "Using installed Node.js $v ($c)"; break } else { $old = $v }
  }
  if (-not $nodeExe -and $old) { Say "Installed Node.js $old is too old (24+ needed); a portable copy will be used for Mergen OS only." 'Yellow' }
}
if (-not $nodeExe) {
  $zipName = "node-v$NodeVersion-win-x64.zip"
  $base = "https://nodejs.org/dist/v$NodeVersion"
  Say "Portable Node.js $NodeVersion will be downloaded from nodejs.org into runtime\node (about 36 MB)."
  if (-not (Ask 'Download it now?' $true)) { Say 'Cannot continue without Node.js 24+. Install it from nodejs.org and run this again.' 'Red'; exit 1 }
  Do-Or-Plan "download $base/$zipName, verify SHA-256 from SHASUMS256.txt, extract to runtime\node" {
    $tmp = Join-Path $env:TEMP ("mergen-node-" + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $zip = Join-Path $tmp $zipName
    Invoke-WebRequest -UseBasicParsing -Uri "$base/$zipName" -OutFile $zip
    $sums = (Invoke-WebRequest -UseBasicParsing -Uri "$base/SHASUMS256.txt").Content
    $line = ($sums -split "`n") | Where-Object { $_ -match [regex]::Escape($zipName) + '\s*$' } | Select-Object -First 1
    if (-not $line) { throw 'SHASUMS256.txt does not list the Node.js archive; stopping.' }
    $expected = ($line.Trim() -split '\s+')[0].ToLower()
    $actual = (Get-FileHash -Algorithm SHA256 $zip).Hash.ToLower()
    if ($expected -ne $actual) { throw "Node.js archive checksum mismatch (expected $expected, got $actual); stopping, nothing was installed." }
    Say 'Checksum OK.' 'Green'
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $dest = Join-Path $Root 'runtime\node'
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
    Move-Item (Join-Path $tmp "node-v$NodeVersion-win-x64") $dest
    Remove-Item -Recurse -Force $tmp
  }
  $nodeExe = $local
}
$nodeDir = Split-Path -Parent $nodeExe
$npm = Join-Path $nodeDir 'npm.cmd'
if (-not (Test-Path $npm) -and -not $DryRun) { $npm = 'npm.cmd' }

# ---- 2. Packages
Step 'Packages (npm ci)'
Do-Or-Plan 'npm ci (exact versions from package-lock.json; package install scripts are not run)' {
  $env:Path = "$nodeDir;$env:Path"
  # --ignore-scripts: paket kurulum betikleri calismaz (tedarik zinciri). node-pty ve bufferutil hazir ikiliyle gelir (2026-11-06 temiz kopyada denendi).
  & $npm ci --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw "npm ci failed (exit $LASTEXITCODE). See the messages above." }
}

# ---- 3. Settings file and folders
Step 'Settings'
if (Test-Path (Join-Path $Root '.env')) { Say '.env already exists: kept as is.' }
else { Do-Or-Plan 'copy .env.example to .env (no keys inside; the welcome page asks for them)' { Copy-Item (Join-Path $Root '.env.example') (Join-Path $Root '.env') } }
Do-Or-Plan 'create logs folder' { New-Item -ItemType Directory -Path (Join-Path $Root 'logs') -Force | Out-Null }

# ---- 4. Optional Python (isolated .venv for sidecars + optional studio\.venv)
Step 'Python sidecars & voice/video (optional)'
$uv = Get-Command uv -ErrorAction SilentlyContinue
$py = $null
foreach ($c in @('py -3.12', 'py -3.11', 'python')) {
  try { $parts = $c.Split(' '); $out = & $parts[0] @($parts[1..9] | Where-Object { $_ }) -c 'import sys;print("%d.%d" % sys.version_info[:2])' 2>$null
    if ($out -and [version]$out -ge [version]'3.11') { $py = $c; break } } catch { }
}
$wantPy = $WithPython -or (($uv -or $py) -and (Ask 'Install isolated Python .venv for sidecars (Nixy notch, live meeting audio)?' $false))
if ($wantPy) {
  if (-not $uv -and -not $py) { Say 'Python 3.11+ (or uv) was not found. Install Python from python.org, then run this installer again with -WithPython.' 'Yellow' }
  else {
    $sidecarReq = Join-Path $Root 'requirements-sidecars.txt'
    $rootVenv = Join-Path $Root '.venv'
    if (Test-Path $sidecarReq) {
      Do-Or-Plan "create isolated .venv and install requirements-sidecars.txt" {
        if ($uv) {
          & uv venv $rootVenv
          & uv pip install --python (Join-Path $rootVenv 'Scripts\python.exe') -r $sidecarReq
        } else {
          $parts = $py.Split(' '); & $parts[0] @($parts[1..9] | Where-Object { $_ }) -m venv $rootVenv
          & (Join-Path $rootVenv 'Scripts\pip.exe') install -r $sidecarReq
        }
        if ($LASTEXITCODE -ne 0) { Say 'Sidecar Python packages failed; core Mergen OS still works without them.' 'Yellow' }
      }
    }
    if ($py -and (Test-Path (Join-Path $Root 'studio\requirements.txt'))) {
      Do-Or-Plan "create studio\.venv with $py and install studio\requirements.txt" {
        $parts = $py.Split(' '); & $parts[0] @($parts[1..9] | Where-Object { $_ }) -m venv (Join-Path $Root 'studio\.venv')
        & (Join-Path $Root 'studio\.venv\Scripts\pip.exe') install -r (Join-Path $Root 'studio\requirements.txt')
        if ($LASTEXITCODE -ne 0) { Say 'Studio Python packages failed; Mergen OS still works without voice/video. Details above.' 'Yellow' }
      }
    }
  }
} else { Say 'Skipped. Chat, approvals, files and connections work without it.' }

# ---- 5. Shortcuts (current user)
if (-not $NoShortcut) {
  Step 'Shortcuts'
  Do-Or-Plan 'create "Mergen OS" shortcut on the Desktop and in the Start menu (current user)' {
    $sh = New-Object -ComObject WScript.Shell
    $targets = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'))
    foreach ($dir in $targets) {
      $lnk = $sh.CreateShortcut((Join-Path $dir 'Mergen OS.lnk'))
      $lnk.TargetPath = Join-Path $Root 'start-mergen.cmd'; $lnk.WorkingDirectory = $Root; $lnk.WindowStyle = 7
      $ico = Join-Path $Root 'apps\hud\assets\favicon.ico'; if (Test-Path $ico) { $lnk.IconLocation = $ico }
      $lnk.Description = 'Mergen OS - local-first personal AI'; $lnk.Save()
    }
  }
}

# ---- 5b. Moving from another computer (optional)
if ($Import) {
  Step 'Moving your data from another computer'
  $pack = Resolve-Path $Import -ErrorAction SilentlyContinue
  if (-not $pack -or -not (Test-Path (Join-Path $pack 'manifest.json'))) { Say "No moving package found at $Import (manifest.json missing). Skipped." 'Yellow' }
  else {
    $imp = Join-Path $Root 'scripts\migrate-import.js'
    # migrate-import checks the whole package (sizes, SHA-256, database integrity, passphrase) before writing anything,
    # and backs up existing data to backups\pre-import first.
    if ($DryRun) { & $nodeExe $imp --pack "$pack" --dry-run --skip-keys }
    else { & $nodeExe $imp --pack "$pack"; if ($LASTEXITCODE -ne 0) { Say 'Restore did not complete; see the message above. Nothing was overwritten.' 'Yellow' } else { Say 'Your data was restored. Mergen OS uses it from the next start.' 'Green' } }
  }
}

# ---- 6. Start
if (-not $NoLaunch) {
  Step 'Starting Mergen OS'
  Do-Or-Plan 'start start-mergen.cmd and open http://localhost:3000/welcome' {
    Start-Process -FilePath (Join-Path $Root 'start-mergen.cmd') -WorkingDirectory $Root -WindowStyle Minimized
    $up = $false
    for ($i = 0; $i -lt 60 -and -not $up; $i++) { Start-Sleep -Seconds 2; try { $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 'http://127.0.0.1:3000/'; $up = $r.StatusCode -eq 200 } catch { } }
    if ($up) { Start-Process 'http://localhost:3000/welcome'; Say 'Mergen OS is running. The welcome page is open.' 'Green' }
    else { Say 'Mergen OS did not answer within 2 minutes. Check logs\mergen.log, then use the "Mergen OS" shortcut.' 'Yellow' }
  }
}
if ($DryRun) { Say ''; Say "Dry run: $($plan.Count) step(s) would run; nothing was changed." 'Green' }
else { Say ''; Say 'Done. Next time, start Mergen OS from the "Mergen OS" shortcut.' 'Green' }
