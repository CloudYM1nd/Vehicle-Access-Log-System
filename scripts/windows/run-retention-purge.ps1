<#
.SYNOPSIS
  Triggers the PDPA expired photo retention purge endpoint on the Vehicle Access Log System.
  Schedule this script daily (e.g., 02:00 AM) via Windows Task Scheduler.

.EXAMPLE
  powershell.exe -ExecutionPolicy Bypass -File "C:\VehicleAccessLog\scripts\windows\run-retention-purge.ps1" `
    -AppUrl "http://127.0.0.1:3000" -CronSecret "your-secret-here"
#>
param(
    [string]$AppUrl = "http://127.0.0.1:3000",
    [Parameter(Mandatory = $true)]
    [string]$CronSecret
)

$ErrorActionPreference = "Stop"
$endpoint = "$($AppUrl.TrimEnd('/'))/api/admin/retention/run"

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Calling PDPA retention cleanup: $endpoint"

$response = Invoke-RestMethod -Uri $endpoint -Method Post -Headers @{
    "X-Cron-Secret" = $CronSecret
}

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Retention purge completed:"
$response | ConvertTo-Json -Depth 4
