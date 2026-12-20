<#
.SYNOPSIS
  Runs the API for local development. Creates .env from .env.example the first time,
  loads it, and starts on http://localhost:5080. The API migrates the database itself.
#>
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$envFile = Join-Path $root '.env'

if (-not (Test-Path $envFile)) {
    Copy-Item (Join-Path $root '.env.example') $envFile
    Write-Host 'Created .env from .env.example. Change the passwords in it before sharing this machine.'
}

foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*([A-Z0-9_]+)=(.*)$') {
        Set-Item -Path "env:$($Matches[1])" -Value $Matches[2].Trim()
    }
}

$env:ASPNETCORE_URLS = 'http://localhost:5080'
dotnet run --project (Join-Path $root 'backend\src\Platform.Api') --no-launch-profile
