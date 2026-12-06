# Buat/perbarui role PostgreSQL khusus aplikasi (least privilege).
#
#   .\scripts\create-app-role.ps1 -PgPassword isur123 -AppPassword 'strong-app-password'
#
# Setelah ini, gunakan role ini pada DATABASE_URL API:
#   postgres://digixnusa_app:<password>@localhost:5432/digixnusa

[CmdletBinding()]
param(
    [string]$PgBin       = '',
    [string]$PgHost      = 'localhost',
    [int]   $PgPort      = 5432,
    [string]$PgUser      = 'postgres',
    [string]$PgPassword  = $env:PGPASSWORD,
    [string]$Database    = 'digixnusa',
    [Parameter(Mandatory = $true)]
    [string]$AppPassword
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$sqlFile  = Join-Path $repoRoot 'database\05_app_role.sql'

$candidates = @('D:\PostgreSQL\19\bin\psql.exe', 'C:\Program Files\PostgreSQL\19\bin\psql.exe')
if ($PgBin) { $candidates = @((Join-Path $PgBin 'psql.exe')) + $candidates }
$psql = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $psql) {
    $cmd = Get-Command psql -ErrorAction SilentlyContinue
    if ($cmd) { $psql = $cmd.Source }
    else { throw 'psql.exe tidak ditemukan. Gunakan -PgBin "D:\PostgreSQL\19\bin".' }
}

if (-not $PgPassword) {
    $secure = Read-Host "Password untuk PostgreSQL user '$PgUser'" -AsSecureString
    $PgPassword = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
        [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
}

$env:PGPASSWORD = $PgPassword
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
    & $psql -h $PgHost -p $PgPort -U $PgUser -w -d $Database `
        -v ON_ERROR_STOP=1 -v "app_password=$AppPassword" -f $sqlFile 2>&1 |
        ForEach-Object { Write-Host $_ }
    $code = $LASTEXITCODE
}
finally {
    $ErrorActionPreference = $previous
}

if ($code -ne 0) {
    throw "Gagal membuat role aplikasi (exit $code)."
}

Write-Host ''
Write-Host 'Role aplikasi siap. Gunakan connection string:' -ForegroundColor Green
Write-Host "postgres://digixnusa_app:<password>@$PgHost`:$PgPort/$Database"
