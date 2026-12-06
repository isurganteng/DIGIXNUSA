# Jalankan seluruh stack DIGIXNUSA dalam jendela terpisah.
#
#   .\scripts\dev-all.ps1
#   .\scripts\dev-all.ps1 -SkipAdmin
#
# Prasyarat: database sudah di-setup (.\scripts\setup.ps1) dan
# `npm install` sudah dijalankan di api/, admin/, dan web/.

[CmdletBinding()]
param(
    [switch]$SkipAdmin,
    [switch]$SkipWeb
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Test-NodeModules {
    param([string]$Dir, [string]$Name)
    if (-not (Test-Path (Join-Path $Dir 'node_modules'))) {
        throw "Dependencies $Name belum terpasang. Jalankan: cd $Dir; npm install"
    }
}

$services = @(
    @{ Name = 'API';   Dir = (Join-Path $root 'api');   Command = 'npm run dev' }
)

if (-not $SkipAdmin) {
    $services += @{ Name = 'Admin'; Dir = (Join-Path $root 'admin'); Command = 'npm run dev' }
}
if (-not $SkipWeb) {
    $services += @{ Name = 'Web';   Dir = (Join-Path $root 'web');   Command = 'npm run dev' }
}

foreach ($service in $services) {
    Test-NodeModules -Dir $service.Dir -Name $service.Name
    $title = "DIGIXNUSA $($service.Name)"
    $command = "`$host.UI.RawUI.WindowTitle = '$title'; Set-Location '$($service.Dir)'; $($service.Command)"
    Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $command
    Write-Host "Started $($service.Name) in $($service.Dir)" -ForegroundColor Green
}

Write-Host ''
Write-Host 'API   : http://localhost:3000  (docs /docs)'
if (-not $SkipAdmin) { Write-Host 'Admin : http://localhost:5173' }
if (-not $SkipWeb)   { Write-Host 'Web   : http://localhost:3001' }
Write-Host ''
Write-Host 'Tutup jendela PowerShell masing-masing untuk menghentikan service.'
