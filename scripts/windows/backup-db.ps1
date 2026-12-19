<#
.SYNOPSIS
  Backs up the PostgreSQL database for Vehicle Access Log System (supports Docker or Native PostgreSQL)
  and automatically prunes backup files older than RetentionDays.

.EXAMPLE
  # Using Docker container (val-postgres):
  .\backup-db.ps1 -Mode Docker -BackupDir "D:\Backups\VehicleAccessLog"

  # Using Native PostgreSQL on Windows Server:
  .\backup-db.ps1 -Mode Native -PgBinDir "C:\Program Files\PostgreSQL\16\bin" -BackupDir "D:\Backups\VehicleAccessLog"
#>
param(
    [ValidateSet("Docker", "Native")]
    [string]$Mode = "Docker",
    [string]$ContainerName = "val-postgres",
    [string]$DbUser = "val_user",
    [string]$DbName = "vehicle_access_log",
    [string]$PgBinDir = "C:\Program Files\PostgreSQL\16\bin",
    [string]$BackupDir = ".\backups",
    [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$outFile = Join-Path $BackupDir "vehicle_access_log_$timestamp.sql"

Write-Host "Backing up database ($Mode mode) to $outFile ..."

if ($Mode -eq "Docker") {
    docker exec $ContainerName pg_dump -U $DbUser -d $DbName | Out-File -FilePath $outFile -Encoding utf8
} else {
    $pgDump = Join-Path $PgBinDir "pg_dump.exe"
    & $pgDump -U $DbUser -d $DbName -f $outFile
}

# Compress to .zip to save VM disk space
$zipFile = "$outFile.zip"
Compress-Archive -Path $outFile -DestinationPath $zipFile -Force
Remove-Item -Path $outFile -Force

# Prune backups older than RetentionDays
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "vehicle_access_log_*.zip" |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Remove-Item -Force

Write-Host "Backup complete: $zipFile"
