# ============================================================================
# DIGIXNUSA Digital Catalog v1.2 - database bootstrap
#
# Usage (PowerShell):
#   .\scripts\setup.ps1 -PgPassword isur123
#   .\scripts\setup.ps1 -PgPassword isur123 -Reset
#
# The password is never stored; it can also come from $env:PGPASSWORD.
# ============================================================================
[CmdletBinding()]
param(
    [string]$PgBin      = '',
    [string]$PgHost     = 'localhost',
    [int]   $PgPort     = 5432,
    [string]$PgUser     = 'postgres',
    [string]$PgPassword = $env:PGPASSWORD,
    [string]$Database   = 'digixnusa',
    [switch]$Reset
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$dbDir    = Join-Path $repoRoot 'database'

function Resolve-Psql {
    param([string]$Hint)
    if ($Hint) {
        $p = Join-Path $Hint 'psql.exe'
        if (Test-Path $p) { return $p }
        throw "psql.exe not found in $Hint"
    }
    $candidates = @(
        'D:\PostgreSQL\19\bin\psql.exe',
        'C:\Program Files\PostgreSQL\19\bin\psql.exe',
        'C:\Program Files\PostgreSQL\18\bin\psql.exe',
        'C:\Program Files\PostgreSQL\17\bin\psql.exe'
    )
    foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    throw 'psql.exe was not found. Pass -PgBin "D:\PostgreSQL\19\bin".'
}

function Invoke-Psql {
    param(
        [string]$Psql,
        [string[]]$Arguments,
        [switch]$AllowFail
    )
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $output = & $Psql @Arguments 2>&1
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $prevEap
    }
    $output | ForEach-Object { Write-Host $_ }
    if ($code -ne 0 -and -not $AllowFail) {
        throw "psql failed with exit code $code (args: $($Arguments -join ' '))"
    }
    return $code
}

$psql = Resolve-Psql $PgBin
Write-Host "Using psql: $psql"

if (-not $PgPassword) {
    $secure = Read-Host "Password for PostgreSQL user '$PgUser'" -AsSecureString
    $PgPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

$env:PGPASSWORD = $PgPassword
$conn = @('-h', $PgHost, '-p', $PgPort, '-U', $PgUser, '-w')

if ($Reset) {
    Write-Host "Dropping database '$Database' (if it exists)..."
    Invoke-Psql $psql ($conn + @('-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
        '-c', "DROP DATABASE IF EXISTS `"$Database`" WITH (FORCE);"))
}

$exists = (& $psql @conn -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$Database'" 2>$null)
if (($exists | Out-String).Trim() -ne '1') {
    Write-Host "Creating database '$Database'..."
    Invoke-Psql $psql ($conn + @('-d', 'postgres', '-v', 'ON_ERROR_STOP=1',
        '-c', "CREATE DATABASE `"$Database`" ENCODING 'UTF8' TEMPLATE template0;"))
}
else {
    Write-Host "Database '$Database' already exists (use -Reset to recreate)."
}

$scripts = @(
    '00_extensions.sql',
    '01_tables.sql',
    '02_constraints_indexes.sql',
    '03_functions_triggers.sql',
    '04_seed.sql',
    '20_notifications.sql'
)

foreach ($script in $scripts) {
    $path = Join-Path $dbDir $script
    Write-Host "`n==> $script"
    Invoke-Psql $psql ($conn + @('-d', $Database, '-v', 'ON_ERROR_STOP=1', '-f', $path))
}

Write-Host "`n==> 99_verify.sql"
Invoke-Psql $psql ($conn + @('-d', $Database, '-v', 'ON_ERROR_STOP=1',
    '-f', (Join-Path $dbDir '99_verify.sql')))

Write-Host ''
Write-Host 'Database ready.' -ForegroundColor Green
Write-Host "Connection : postgresql://$PgUser@$PgHost`:$PgPort/$Database"
Write-Host 'Demo login : admin@digixnusa.id / Admin#12345'
Write-Host '             merchant@digixnusa.id / Merchant#12345'
Write-Host '             visitor@digixnusa.id / Visitor#12345'
Write-Host 'Change or remove the demo accounts before production.' -ForegroundColor Yellow
