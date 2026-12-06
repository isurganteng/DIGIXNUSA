# ============================================================================
# DIGIXNUSA Digital Catalog v1.2 - constraint regression tests
#
# Usage (PowerShell):
#   .\scripts\test-constraints.ps1 -PgPassword isur123
#
# The test file runs inside a transaction and rolls back.
# ============================================================================
[CmdletBinding()]
param(
    [string]$PgBin      = '',
    [string]$PgHost     = 'localhost',
    [int]   $PgPort     = 5432,
    [string]$PgUser     = 'postgres',
    [string]$PgPassword = $env:PGPASSWORD,
    [string]$Database   = 'digixnusa'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$testFile = Join-Path $repoRoot 'database\tests\constraint_tests.sql'

$candidates = @(
    'D:\PostgreSQL\19\bin\psql.exe',
    'C:\Program Files\PostgreSQL\19\bin\psql.exe'
)
if ($PgBin) { $candidates = @((Join-Path $PgBin 'psql.exe')) + $candidates }
$psql = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $psql) {
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { $psql = $cmd.Source }
    else { throw 'psql.exe was not found. Pass -PgBin "D:\PostgreSQL\19\bin".' }
}

if (-not $PgPassword) {
    $secure = Read-Host "Password for PostgreSQL user '$PgUser'" -AsSecureString
    $PgPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

$env:PGPASSWORD = $PgPassword
Write-Host "Running constraint tests against '$Database'..." -ForegroundColor Cyan

$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    $output = & $psql -h $PgHost -p $PgPort -U $PgUser -w -d $Database `
        -v ON_ERROR_STOP=1 -f $testFile 2>&1
    $code = $LASTEXITCODE
}
finally {
    $ErrorActionPreference = $prevEap
}
$output | ForEach-Object { Write-Host $_ }

if ($code -ne 0) {
    Write-Host 'Constraint tests FAILED.' -ForegroundColor Red
    exit $code
}

Write-Host 'Constraint tests PASSED.' -ForegroundColor Green
