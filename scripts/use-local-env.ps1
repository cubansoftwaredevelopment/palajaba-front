# Activa desarrollo: copia env_dev → .env
$FrontendRoot = Split-Path $PSScriptRoot -Parent
$devFile = Join-Path $FrontendRoot "env_dev"
$activeFile = Join-Path $FrontendRoot ".env"

if (-not (Test-Path $devFile)) {
    Write-Error "No se encontró env_dev. Copia env_dev.example a env_dev."
    exit 1
}

Copy-Item $devFile $activeFile -Force
Write-Host "Frontend en modo DESARROLLO (env_dev → .env)."
Write-Host "VITE_API_URL según env_dev."
Write-Host "Para producción: .\scripts\use-production-env.ps1"
