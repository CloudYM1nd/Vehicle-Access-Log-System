<#
.SYNOPSIS
  Installs or updates the Vehicle Access Log System on an air-gapped (offline) Windows Server VM
  using the offline ZIP bundle produced by GitHub Actions (vehicle-access-log-win64-offline.zip).

.DESCRIPTION
  - First-time install: creates C:\VehicleAccessLog, generates a secure .env interactively,
    optionally creates the PostgreSQL database, pushes the Prisma schema offline, seeds initial
    accounts (admin / guard01), registers the Windows Service via NSSM, and opens the firewall port.
  - Subsequent updates: stops the service, backs up the previous app folder for rollback,
    extracts the new bundle (NEVER touching .env or data\uploads), updates DB schema offline,
    restarts the service, and checks /api/health.

.EXAMPLE
  powershell.exe -ExecutionPolicy Bypass -File "C:\Deploy\deploy-offline.ps1" `
    -ZipPath "C:\Deploy\vehicle-access-log-win64-offline.zip"
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$ZipPath,

    [string]$InstallDir = "C:\VehicleAccessLog",
    [string]$ServiceName = "VehicleAccessLog",
    [string]$NssmPath = "C:\Tools\nssm\nssm.exe",
    [int]$Port = 3000,
    [switch]$RunSeed,
    [switch]$SkipService,
    [switch]$SkipFirewall
)

$ErrorActionPreference = "Stop"

function Write-Step($msg) {
    Write-Host "`n==> $msg" -ForegroundColor Cyan
}

function Write-Ok($msg) {
    Write-Host "[OK] $msg" -ForegroundColor Green
}

function Write-Warn($msg) {
    Write-Host "[WARN] $msg" -ForegroundColor Yellow
}

function New-RandomHex([int]$ByteCount) {
    $bytes = New-Object byte[] $ByteCount
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    return ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
}

function Import-DotEnv([string]$Path) {
    Get-Content -Path $Path -Encoding UTF8 | ForEach-Object {
        $line = $_.Trim().TrimStart([char]0xFEFF)
        if (-not $line -or $line.StartsWith("#")) { return }
        $idx = $line.IndexOf("=")
        if ($idx -lt 1) { return }
        $key = $line.Substring(0, $idx).Trim()
        $val = $line.Substring($idx + 1).Trim()
        if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
            $val = $val.Substring(1, $val.Length - 2)
        }
        [System.Environment]::SetEnvironmentVariable($key, $val, "Process")
    }
}

# 1. Verify Administrator privileges & inputs
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    throw "Please run PowerShell as Administrator (Run as Administrator)."
}

if (-not (Test-Path -Path $ZipPath)) {
    throw "Offline ZIP file not found: $ZipPath"
}
$resolvedZip = (Resolve-Path -Path $ZipPath).Path

$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw "Node.js not found in PATH. Please install Node.js (e.g. node-v26.15.1-x64.msi) and open a new PowerShell window."
}
$nodeExe = $nodeCmd.Source
$nodeVer = (& $nodeExe -v).Trim()
Write-Ok "Found Node.js $nodeVer ($nodeExe)"

# Resolve NSSM location if not skipped
$resolvedNssm = $null
if (-not $SkipService) {
    $candidates = @(
        $NssmPath,
        (Join-Path $InstallDir "tools\nssm.exe"),
        (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) "nssm.exe")
    )
    $pathNssm = Get-Command nssm.exe -ErrorAction SilentlyContinue
    if ($pathNssm) { $candidates += $pathNssm.Source }

    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) {
            $resolvedNssm = (Resolve-Path $c).Path
            break
        }
    }
    if (-not $resolvedNssm) {
        Write-Warn "nssm.exe not found at $NssmPath (skipping Windows Service setup; place nssm.exe and re-run anytime)."
    } else {
        Write-Ok "Found NSSM at $resolvedNssm"
    }
}

# 2. Prepare persistent directories outside app/ so updates never lose data
$appDir = Join-Path $InstallDir "app"
$uploadDir = Join-Path $InstallDir "data\uploads"
$logDir = Join-Path $InstallDir "logs"
$backupDir = Join-Path $InstallDir "backups"
$envFile = Join-Path $InstallDir ".env"

New-Item -ItemType Directory -Force -Path $InstallDir, $uploadDir, $logDir, $backupDir | Out-Null

$isFirstInstall = -not (Test-Path $envFile)

# 3. Stop existing service & back up previous app folder (for easy rollback)
$existingSvc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
if ($existingSvc -and $existingSvc.Status -ne "Stopped") {
    Write-Step "Stopping Windows Service '$ServiceName' for update..."
    Stop-Service -Name $ServiceName -Force
    Start-Sleep -Seconds 2
    Write-Ok "Service stopped."
}

if (Test-Path $appDir) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $rollbackPath = Join-Path $backupDir "app_$stamp"
    Write-Step "Backing up previous version to $rollbackPath ..."
    Move-Item -Path $appDir -Destination $rollbackPath -Force

    # Keep only the 3 most recent app rollback backups
    Get-ChildItem -Path $backupDir -Directory -Filter "app_*" |
        Sort-Object CreationTime -Descending |
        Select-Object -Skip 3 |
        Remove-Item -Recurse -Force
}

# 4. Extract offline ZIP bundle into C:\VehicleAccessLog\app
Write-Step "Extracting offline bundle to $appDir ..."
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

$tarCmd = Get-Command tar.exe -ErrorAction SilentlyContinue
if ($tarCmd) {
    & $tarCmd.Source -xf $resolvedZip -C $appDir
} else {
    Expand-Archive -Path $resolvedZip -DestinationPath $appDir -Force
}

if (-not (Test-Path (Join-Path $appDir "server.js"))) {
    throw "Invalid ZIP structure: server.js not found in $appDir"
}
Write-Ok "Offline bundle extracted successfully."
if (Test-Path (Join-Path $appDir "VERSION.txt")) {
    Get-Content (Join-Path $appDir "VERSION.txt") | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
}

# 5. First-time .env creation & PostgreSQL database setup
if ($isFirstInstall) {
    Write-Step "First-time configuration (.env setup)"

    $pgHost = Read-Host "PostgreSQL Host [default: 127.0.0.1]"
    if ([string]::IsNullOrWhiteSpace($pgHost)) { $pgHost = "127.0.0.1" }

    $pgPort = Read-Host "PostgreSQL Port [default: 5432]"
    if ([string]::IsNullOrWhiteSpace($pgPort)) { $pgPort = "5432" }

    $pgUser = Read-Host "PostgreSQL Username [default: postgres]"
    if ([string]::IsNullOrWhiteSpace($pgUser)) { $pgUser = "postgres" }

    $pgPassSecure = Read-Host "PostgreSQL Password" -AsSecureString
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPassSecure)
    try {
        $pgPassPlain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }

    $pgDb = Read-Host "Database Name [default: vehicle_access_log]"
    if ([string]::IsNullOrWhiteSpace($pgDb)) { $pgDb = "vehicle_access_log" }

    $companyName = Read-Host "Company / Office Name [default: Company Head Office]"
    if ([string]::IsNullOrWhiteSpace($companyName)) { $companyName = "Company Head Office" }

    # Try creating the database automatically via psql.exe if installed
    $psqlExe = Get-ChildItem -Path "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1 -ExpandProperty FullName

    if ($psqlExe) {
        Write-Step "Checking/creating PostgreSQL database '$pgDb'..."
        $env:PGPASSWORD = $pgPassPlain
        try {
            $exists = & $psqlExe -h $pgHost -p $pgPort -U $pgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$pgDb'" 2>$null
            if (($exists | Out-String).Trim() -ne "1") {
                & $psqlExe -h $pgHost -p $pgPort -U $pgUser -d postgres -c "CREATE DATABASE `"$pgDb`";"
                Write-Ok "Created database '$pgDb'."
            } else {
                Write-Ok "Database '$pgDb' already exists."
            }
        } catch {
            Write-Warn "Could not auto-create database ($($_.Exception.Message)). Ensure '$pgDb' exists in pgAdmin."
        } finally {
            Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
        }
    } else {
        Write-Warn "psql.exe not auto-detected. Ensure database '$pgDb' has been created in pgAdmin."
    }

    $encodedPass = [System.Uri]::EscapeDataString($pgPassPlain)
    $encodedUser = [System.Uri]::EscapeDataString($pgUser)
    $dbUrl = "postgresql://${encodedUser}:${encodedPass}@${pgHost}:${pgPort}/${pgDb}?schema=public"
    $authSecret = New-RandomHex 32
    $cronSecret = New-RandomHex 24
    $uploadDirForward = $uploadDir.Replace("\", "/")

    $envLines = @(
        "# Generated by deploy-offline.ps1 on $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
        "DATABASE_URL=`"$dbUrl`""
        "AUTH_SECRET=`"$authSecret`""
        "UPLOAD_DIR=`"$uploadDirForward`""
        "APP_TIMEZONE=`"Asia/Bangkok`""
        "RETENTION_CRON_SECRET=`"$cronSecret`""
        "DEFAULT_COMPANY_NAME=`"$companyName`""
        "DEFAULT_OVERSTAY_HOURS=`"4`""
        "ID_PHOTO_RETENTION_DAYS=`"30`""
        "VEHICLE_PHOTO_RETENTION_DAYS=`"90`""
        "COOKIE_SECURE=`"false`""
    )
    # Write UTF-8 WITHOUT BOM so Node --env-file and Prisma parse line 1 cleanly
    $utf8NoBom = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllLines($envFile, $envLines, $utf8NoBom)

    Write-Ok "Created secure .env file at $envFile"
} else {
    Write-Ok "Reusing existing .env at $envFile (settings and PDPA uploads preserved)."
}

# 6. Load .env and push Prisma schema offline
Import-DotEnv -Path $envFile

Write-Step "Syncing database schema (Offline Prisma db push)..."
Push-Location $appDir
try {
    $prismaCli = Join-Path $appDir "prisma-cli\node_modules\prisma\build\index.js"
    & $nodeExe $prismaCli db push --skip-generate --schema=".\prisma\schema.prisma"
    if ($LASTEXITCODE -ne 0) {
        throw "prisma db push failed. Please check DATABASE_URL in $envFile and ensure PostgreSQL service is running."
    }
    Write-Ok "Database schema is up to date."

    if ($isFirstInstall -or $RunSeed) {
        Write-Step "Seeding default accounts and sample data (Offline seed)..."
        & $nodeExe ".\prisma\seed.cjs"
        if ($LASTEXITCODE -ne 0) {
            throw "seed.cjs failed."
        }
        Write-Ok "Initial seed complete (admin/admin1234 and guard01/guard1234)."
    }
} finally {
    Pop-Location
}

# 7. Configure & Start Windows Service via NSSM
if (-not $SkipService -and $resolvedNssm) {
    Write-Step "Configuring Windows Service '$ServiceName' via NSSM..."
    $svc = Get-Service -Name $ServiceName -ErrorAction SilentlyContinue
    if (-not $svc) {
        & $resolvedNssm install $ServiceName $nodeExe "--env-file=`"$envFile`" server.js"
    } else {
        & $resolvedNssm set $ServiceName Application $nodeExe
        & $resolvedNssm set $ServiceName AppParameters "--env-file=`"$envFile`" server.js"
    }

    & $resolvedNssm set $ServiceName AppDirectory $appDir
    & $resolvedNssm set $ServiceName DisplayName "Vehicle Access Log System"
    & $resolvedNssm set $ServiceName Description "Digital Vehicle Access Log System (Next.js Standalone)"
    & $resolvedNssm set $ServiceName Start SERVICE_AUTO_START
    & $resolvedNssm set $ServiceName AppEnvironmentExtra "NODE_ENV=production" "PORT=$Port" "HOSTNAME=0.0.0.0"
    & $resolvedNssm set $ServiceName AppStdout (Join-Path $logDir "stdout.log")
    & $resolvedNssm set $ServiceName AppStderr (Join-Path $logDir "stderr.log")
    & $resolvedNssm set $ServiceName AppRotateFiles 1
    & $resolvedNssm set $ServiceName AppRotateBytes 10485760

    Start-Service -Name $ServiceName
    Write-Ok "Service '$ServiceName' started."
}

# 8. Open Windows Firewall inbound TCP port (for internal LAN/Wi-Fi guard tablets)
if (-not $SkipFirewall) {
    $ruleName = "Vehicle Access Log System (TCP $Port)"
    $existingRule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if (-not $existingRule) {
        Write-Step "Opening Windows Firewall inbound TCP port $Port..."
        New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow | Out-Null
        Write-Ok "Firewall rule created for TCP port $Port."
    }
}

# 9. Healthcheck verification
if (-not $SkipService -and $resolvedNssm) {
    Write-Step "Checking system health (http://127.0.0.1:$Port/api/health)..."
    $healthy = $false
    for ($i = 1; $i -le 15; $i++) {
        Start-Sleep -Seconds 1
        try {
            $resp = Invoke-RestMethod -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 3
            if ($resp.status -eq "ok") {
                $healthy = $true
                break
            }
        } catch {
            # Wait for Next.js startup
        }
    }

    if ($healthy) {
        $lanIp = (Get-NetIPAddress -AddressFamily IPv4 |
            Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } |
            Select-Object -First 1 -ExpandProperty IPAddress)

        Write-Host "`n============================================================" -ForegroundColor Green
        Write-Host " Vehicle Access Log System deployed successfully!" -ForegroundColor Green
        Write-Host "============================================================" -ForegroundColor Green
        Write-Host " Local URL     : http://localhost:$Port"
        if ($lanIp) {
            Write-Host " LAN/Wi-Fi URL : http://${lanIp}:$Port"
        }
        Write-Host " Config (.env) : $envFile"
        Write-Host " PDPA Uploads  : $uploadDir"
        Write-Host " Service Logs  : $logDir"
        if ($isFirstInstall) {
            Write-Host "`n Default Login Accounts (change passwords after first login):" -ForegroundColor Yellow
            Write-Host "   - Admin : admin / admin1234"
            Write-Host "   - Guard : guard01 / guard1234"
        }
        Write-Host "============================================================`n" -ForegroundColor Green
    } else {
        Write-Warn "Did not receive healthy response within 15s. Check logs at $logDir\stderr.log"
    }
} else {
    Write-Host "`nExtraction and database setup complete. Start manually with:" -ForegroundColor Yellow
    Write-Host "  cd $appDir"
    Write-Host "  node --env-file=`"$envFile`" server.js`n"
}
