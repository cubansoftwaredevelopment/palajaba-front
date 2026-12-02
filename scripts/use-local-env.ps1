# Activa desarrollo: copia .env.dev → .env
$FrontendRoot = Split-Path $PSScriptRoot -Parent
$devFile = Join-Path $FrontendRoot ".env.dev"
$activeFile = Join-Path $FrontendRoot ".env"

if (-not (Test-Path $devFile)) {
    Write-Error "No se encontró .env.dev. Copia .env.dev.example a .env.dev."
    exit 1
}

Copy-Item $devFile $activeFile -Force
Write-Host "Frontend en modo DESARROLLO (.env.dev → .env)."
Write-Host "VITE_API_URL según .env.dev."
Write-Host "Para producción: .\scripts\use-production-env.ps1"
