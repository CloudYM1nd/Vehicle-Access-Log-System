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
  # Run in Administrator PowerShell on the offline Windows Server VM:
  powershell.exe -ExecutionPolicy Bypass -File .\deploy-offline.ps1 `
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
    Get-Content -Path $Path | ForEach-Object {
        $line = $_.Trim()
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
    throw "กรุณารัน PowerShell ด้วยสิทธิ์ 'Run as Administrator'"
}

$resolvedZip = (Resolve-Path -Path $ZipPath).Path
if (-not (Test-Path $resolvedZip)) {
    throw "ไม่พบไฟล์ ZIP ที่ระบุ: $ZipPath"
}

$nodeCmd = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    throw "ไม่พบ Node.js บนเครื่องนี้ กรุณาติดตั้ง Node.js (เช่น node-v26.15.1-x64.msi) แล้วเปิด PowerShell ใหม่"
}
$nodeExe = $nodeCmd.Source
$nodeVer = (& $nodeExe -v).Trim()
Write-Ok "พบ Node.js $nodeVer ($nodeExe)"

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
        Write-Warn "ไม่พบ nssm.exe ที่ $NssmPath (จะข้ามการติดตั้ง Windows Service — คุณสามารถวาง nssm.exe แล้วรันสคริปต์นี้อีกครั้งได้)"
    } else {
        Write-Ok "พบ NSSM ที่ $resolvedNssm"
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
    Write-Step "กำลังหยุด Windows Service '$ServiceName' ชั่วคราวเพื่ออัปเดต..."
    Stop-Service -Name $ServiceName -Force
    Start-Sleep -Seconds 2
    Write-Ok "หยุด Service เรียบร้อย"
}

if (Test-Path $appDir) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $rollbackPath = Join-Path $backupDir "app_$stamp"
    Write-Step "สำรองเวอร์ชันเดิมไว้ที่ $rollbackPath (เผื่อ Rollback)..."
    Move-Item -Path $appDir -Destination $rollbackPath -Force

    # Keep only the 3 most recent app rollback backups
    Get-ChildItem -Path $backupDir -Directory -Filter "app_*" |
        Sort-Object CreationTime -Descending |
        Select-Object -Skip 3 |
        Remove-Item -Recurse -Force
}

# 4. Extract offline ZIP bundle into C:\VehicleAccessLog\app
Write-Step "กำลังแตกไฟล์ Offline Bundle ไปที่ $appDir ..."
New-Item -ItemType Directory -Force -Path $appDir | Out-Null

$tarCmd = Get-Command tar.exe -ErrorAction SilentlyContinue
if ($tarCmd) {
    & $tarCmd.Source -xf $resolvedZip -C $appDir
} else {
    Expand-Archive -Path $resolvedZip -DestinationPath $appDir -Force
}

if (-not (Test-Path (Join-Path $appDir "server.js"))) {
    throw "โครงสร้างไฟล์ ZIP ไม่ถูกต้อง: ไม่พบ server.js ใน $appDir"
}
Write-Ok "แตกไฟล์เวอร์ชันใหม่สำเร็จ"
if (Test-Path (Join-Path $appDir "VERSION.txt")) {
    Get-Content (Join-Path $appDir "VERSION.txt") | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
}

# 5. First-time .env creation & PostgreSQL database setup
if ($isFirstInstall) {
    Write-Step "ตั้งค่าไฟล์ .env สำหรับการติดตั้งครั้งแรก"

    $pgHost = Read-Host "PostgreSQL Host [ค่าเริ่มต้น: 127.0.0.1]"
    if ([string]::IsNullOrWhiteSpace($pgHost)) { $pgHost = "127.0.0.1" }

    $pgPort = Read-Host "PostgreSQL Port [ค่าเริ่มต้น: 5432]"
    if ([string]::IsNullOrWhiteSpace($pgPort)) { $pgPort = "5432" }

    $pgUser = Read-Host "PostgreSQL Username [ค่าเริ่มต้น: postgres]"
    if ([string]::IsNullOrWhiteSpace($pgUser)) { $pgUser = "postgres" }

    $pgPassSecure = Read-Host "PostgreSQL Password (รหัสผ่านที่ตั้งไว้ตอนลง PostgreSQL)" -AsSecureString
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($pgPassSecure)
    try {
        $pgPassPlain = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }

    $pgDb = Read-Host "ชื่อฐานข้อมูล (Database Name) [ค่าเริ่มต้น: vehicle_access_log]"
    if ([string]::IsNullOrWhiteSpace($pgDb)) { $pgDb = "vehicle_access_log" }

    $companyName = Read-Host "ชื่อบริษัท / สำนักงาน [ค่าเริ่มต้น: บริษัท ตัวอย่าง จำกัด (สำนักงานใหญ่)]"
    if ([string]::IsNullOrWhiteSpace($companyName)) { $companyName = "บริษัท ตัวอย่าง จำกัด (สำนักงานใหญ่)" }

    # Try creating the database automatically via psql.exe if installed
    $psqlExe = Get-ChildItem -Path "C:\Program Files\PostgreSQL\*\bin\psql.exe" -ErrorAction SilentlyContinue |
        Sort-Object FullName -Descending |
        Select-Object -First 1 -ExpandProperty FullName

    if ($psqlExe) {
        Write-Step "ตรวจสอบ/สร้างฐานข้อมูล '$pgDb' ใน PostgreSQL อัตโนมัติ..."
        $env:PGPASSWORD = $pgPassPlain
        try {
            $exists = & $psqlExe -h $pgHost -p $pgPort -U $pgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$pgDb'" 2>$null
            if ($exists.Trim() -ne "1") {
                & $psqlExe -h $pgHost -p $pgPort -U $pgUser -d postgres -c "CREATE DATABASE `"$pgDb`";"
                Write-Ok "สร้างฐานข้อมูล '$pgDb' เรียบร้อย"
            } else {
                Write-Ok "พบฐานข้อมูล '$pgDb' อยู่แล้ว"
            }
        } catch {
            Write-Warn "ไม่สามารถสร้างฐานข้อมูลอัตโนมัติได้ ($_). กรุณาตรวจสอบว่าสร้างฐานข้อมูล '$pgDb' ใน pgAdmin ไว้แล้ว"
        } finally {
            Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
        }
    } else {
        Write-Warn "ไม่พบ psql.exe อัตโนมัติ กรุณาตรวจสอบว่าคุณสร้างฐานข้อมูลชื่อ '$pgDb' ใน pgAdmin ไว้แล้ว"
    }

    $encodedPass = [System.Uri]::EscapeDataString($pgPassPlain)
    $encodedUser = [System.Uri]::EscapeDataString($pgUser)
    $dbUrl = "postgresql://${encodedUser}:${encodedPass}@${pgHost}:${pgPort}/${pgDb}?schema=public"
    $authSecret = New-RandomHex 32
    $cronSecret = New-RandomHex 24
    $uploadDirForward = $uploadDir.Replace("\", "/")

    @(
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
    ) | Set-Content -Path $envFile -Encoding utf8

    Write-Ok "สร้างไฟล์ตั้งค่าปลอดภัยไว้ที่ $envFile แล้ว"
} else {
    Write-Ok "ใช้ไฟล์ .env เดิมที่ $envFile (ไม่เขียนทับค่าเดิมและไฟล์ภาพ PDPA)"
}

# 6. Load .env and push Prisma schema offline
Import-DotEnv -Path $envFile

Write-Step "อัปเดตโครงสร้างตารางฐานข้อมูล (Offline Prisma db push)..."
Push-Location $appDir
try {
    $prismaCli = Join-Path $appDir "prisma-cli\node_modules\prisma\build\index.js"
    & $nodeExe $prismaCli db push --skip-generate --schema=".\prisma\schema.prisma"
    if ($LASTEXITCODE -ne 0) {
        throw "prisma db push ล้มเหลว กรุณาตรวจสอบ DATABASE_URL ใน $envFile และสถานะ PostgreSQL Service"
    }
    Write-Ok "โครงสร้างฐานข้อมูลพร้อมใช้งาน"

    if ($isFirstInstall -or $RunSeed) {
        Write-Step "ติดตั้งบัญชีเริ่มต้นและข้อมูลตัวอย่าง (Offline seed)..."
        & $nodeExe ".\prisma\seed.cjs"
        if ($LASTEXITCODE -ne 0) {
            throw "seed.cjs ล้มเหลว"
        }
        Write-Ok "ติดตั้งข้อมูลเริ่มต้นเรียบร้อย (admin/admin1234 และ guard01/guard1234)"
    }
} finally {
    Pop-Location
}

# 7. Configure & Start Windows Service via NSSM
if (-not $SkipService -and $resolvedNssm) {
    Write-Step "ตั้งค่า Windows Service '$ServiceName' ผ่าน NSSM..."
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
    Write-Ok "สตาร์ต Service '$ServiceName' เรียบร้อย"
}

# 8. Open Windows Firewall inbound TCP port (for internal LAN/Wi-Fi guard tablets)
if (-not $SkipFirewall) {
    $ruleName = "Vehicle Access Log System (TCP $Port)"
    $existingRule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
    if (-not $existingRule) {
        Write-Step "เปิด Windows Firewall ขาเข้าพอร์ต TCP $Port สำหรับเครือข่ายภายใน..."
        New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow | Out-Null
        Write-Ok "เปิด Firewall พอร์ต $Port เรียบร้อย"
    }
}

# 9. Healthcheck verification
if (-not $SkipService -and $resolvedNssm) {
    Write-Step "ตรวจสอบความพร้อมของระบบ (http://127.0.0.1:$Port/api/health)..."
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
        Write-Host " ติดตั้ง / อัปเดตระบบ Vehicle Access Log System สำเร็จ!" -ForegroundColor Green
        Write-Host "============================================================" -ForegroundColor Green
        Write-Host " เข้าใช้งานบนเครื่อง VM : http://localhost:$Port"
        if ($lanIp) {
            Write-Host " เข้าใช้งานผ่าน LAN/Wi-Fi : http://${lanIp}:$Port"
        }
        Write-Host " โฟลเดอร์ตั้งค่า (.env) : $envFile"
        Write-Host " โฟลเดอร์ภาพ PDPA       : $uploadDir"
        Write-Host " ไฟล์ Log ของระบบ       : $logDir"
        if ($isFirstInstall) {
            Write-Host "`n บัญชีเริ่มต้น (กรุณาเปลี่ยนรหัสผ่านหลังเข้าใช้งาน):" -ForegroundColor Yellow
            Write-Host "   - Admin : admin / admin1234"
            Write-Host "   - รปภ.  : guard01 / guard1234"
        }
        Write-Host "============================================================`n" -ForegroundColor Green
    } else {
        Write-Warn "ยังไม่ได้รับการตอบกลับจาก /api/health ภายใน 15 วินาที กรุณาตรวจสอบไฟล์ Log ที่ $logDir\stderr.log"
    }
} else {
    Write-Host "`nแตกไฟล์และเตรียมฐานข้อมูลเรียบร้อย สามารถรันทดสอบด้วยคำสั่ง:" -ForegroundColor Yellow
    Write-Host "  cd $appDir"
    Write-Host "  node --env-file=`"$envFile`" server.js`n"
}
