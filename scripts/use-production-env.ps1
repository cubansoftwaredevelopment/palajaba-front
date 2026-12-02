# Activa producción: copia .env.prod → .env
$FrontendRoot = Split-Path $PSScriptRoot -Parent
$productionFile = Join-Path $FrontendRoot ".env.prod"
$activeFile = Join-Path $FrontendRoot ".env"

if (-not (Test-Path $productionFile)) {
    Write-Error "No se encontró .env.prod. Copia .env.prod.example a .env.prod."
    exit 1
}

Copy-Item $productionFile $activeFile -Force
Write-Host "Frontend en modo PRODUCCIÓN (.env.prod → .env)."
