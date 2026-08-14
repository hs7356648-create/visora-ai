# Shared helper: run a dev workflow script inside WSL.
# Backend + frontend live in WSL; cloudflared is launched from WSL via Windows
# interop. Running the bash orchestrator inside WSL keeps one source of truth.
param([Parameter(Mandatory = $true)][string]$Action)

$ErrorActionPreference = 'Stop'
$scriptsDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = Split-Path -Parent $scriptsDir

# Convert the Windows project root to a WSL /mnt path.
$wslRoot = "/mnt/c" + ($Root.Substring(2) -replace '\\', '/')

Write-Host "[dev] running dev-$Action inside WSL ($wslRoot)" -ForegroundColor Cyan
& wsl.exe -e bash -lc "cd '$wslRoot' && bash scripts/dev-$Action.sh"
exit $LASTEXITCODE
