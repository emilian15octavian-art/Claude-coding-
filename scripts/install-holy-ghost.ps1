# Install the Holy Ghost agent + shield into $HOME\.claude and, with -Project DIR, into DIR\.claude.
#   powershell -File scripts\install-holy-ghost.ps1 [-DryRun] [-Project DIR]
# Idempotent: unchanged files are left alone, a differing file is backed up (.bak-<time>) before it is updated, and
# settings.json is merged (never overwritten) by scripts/tools/merge-claude-settings.mjs, which writes its own backup first.
# Needs node. Same steps and output words as scripts/install-holy-ghost.sh (not run here: no PowerShell on the build machine).
param([switch]$DryRun, [string]$Project = "")
$ErrorActionPreference = 'Stop'
$Src = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'node is required (it merges settings.json)' }
$Files = 'agents/holy-ghost.md', 'shield/scan-threat.mjs', 'shield/test-shield.mjs', 'shield/settings-snippet.json', 'shield/cyber-resources.json', 'shield/quarantine/.gitignore'
$Stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$script:Changes = 0

function Copy-One([string]$From, [string]$To) {
  if ((Test-Path $To) -and ((Get-FileHash $From).Hash -eq (Get-FileHash $To).Hash)) { Write-Output "unchanged $To"; return }
  $script:Changes++
  if ($DryRun) { Write-Output "would copy $To"; return }
  New-Item -ItemType Directory -Force -Path (Split-Path $To) | Out-Null
  if (Test-Path $To) { Copy-Item $To "$To.bak-$Stamp"; Write-Output "backup $To.bak-$Stamp" }
  Copy-Item $From $To; Write-Output "copied $To"
}

function Install-To([string]$Dir, [string]$Base) {
  Write-Output "== $Dir"
  foreach ($f in $Files) { Copy-One (Join-Path $Src ".claude/$f") (Join-Path $Dir $f) }
  $tmp = [System.IO.Path]::GetTempFileName()
  (Get-Content -Raw (Join-Path $Src '.claude/shield/settings-snippet.json')).Replace('__BASE__', $Base) | Set-Content -NoNewline -Encoding utf8 $tmp
  $mergeArgs = @((Join-Path $Src 'scripts/tools/merge-claude-settings.mjs'), (Join-Path $Dir 'settings.json'), $tmp)
  if ($DryRun) { $mergeArgs += '--dry-run' }
  $out = & node @mergeArgs
  if ($LASTEXITCODE -ne 0) { Remove-Item -Force $tmp; throw "settings merge failed for $Dir" }
  $out | ForEach-Object { Write-Output $_ }
  if ($out -match '^(would add|added) ') { $script:Changes++ }
  Remove-Item -Force $tmp
}

Install-To (Join-Path $HOME '.claude') '$HOME/.claude'
if ($Project) { Install-To (Join-Path (Resolve-Path $Project).Path '.claude') '$CLAUDE_PROJECT_DIR/.claude' }
if ($script:Changes -eq 0) { Write-Output 'nothing to change' }
elseif ($DryRun) { Write-Output "dry run: $($script:Changes) change(s) pending" }
else { Write-Output "done: $($script:Changes) change(s)" }
