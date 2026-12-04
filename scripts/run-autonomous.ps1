# Unattended runner wrapper (Windows). Register once (daily 03:17) from PowerShell inside the repo folder:
#   schtasks /Create /SC DAILY /ST 03:17 /TN "BD316-Autonomous" /TR "powershell -NoProfile -ExecutionPolicy Bypass -File `"$PWD\scripts\run-autonomous.ps1`" --max-tasks 1"
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Rest)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
New-Item -ItemType Directory -Force -Path ".claude\logs" | Out-Null
git pull -q
node scripts/run-autonomous.mjs @Rest *>> ".claude\logs\scheduler.log"
exit $LASTEXITCODE
