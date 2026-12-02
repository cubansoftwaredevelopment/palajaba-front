# Activa producción: copia env_prod → .env
$FrontendRoot = Split-Path $PSScriptRoot -Parent
$productionFile = Join-Path $FrontendRoot "env_prod"
$activeFile = Join-Path $FrontendRoot ".env"

if (-not (Test-Path $productionFile)) {
    Write-Error "No se encontró env_prod. Copia env_prod.example a env_prod."
    exit 1
}

Copy-Item $productionFile $activeFile -Force
Write-Host "Frontend en modo PRODUCCIÓN (env_prod → .env)."
