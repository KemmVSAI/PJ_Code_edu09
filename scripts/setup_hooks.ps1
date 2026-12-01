# Install git pre-push hook for AI log submission (Windows PowerShell).
# Run once after cloning: powershell -ExecutionPolicy Bypass -File scripts\setup_hooks.ps1

$ErrorActionPreference = 'Stop'

$HookFile = git rev-parse --git-path hooks/pre-push
if ($LASTEXITCODE -ne 0 -or -not $HookFile) {
    throw 'Cannot locate the Git hooks directory.'
}

# Git on Windows runs hooks via Git Bash, so the hook body must be bash.
$HookBody = @'
#!/usr/bin/env bash
# Pre-push: recover Codex and Antigravity prompts, then submit AI logs.
bash scripts/_pyrun.sh scripts/log_codex.py || true
bash scripts/_pyrun.sh scripts/log_antigravity.py --auto || true
bash scripts/_pyrun.sh scripts/submit_log.py || true
exit 0
'@

# Git reads the shebang from the first byte. Windows PowerShell's UTF8 encoding
# writes a BOM, and CRLF can become part of the interpreter name on Unix.
$HookText = ($HookBody -replace "`r`n", "`n") + "`n"
[System.IO.File]::WriteAllText(
    [System.IO.Path]::GetFullPath($HookFile),
    $HookText,
    [System.Text.UTF8Encoding]::new($false)
)
Write-Host "[ai-log] Git pre-push hook installed."

if (-not (Test-Path .ai-log)) { New-Item -ItemType Directory -Path .ai-log | Out-Null }
if (-not (Test-Path .ai-log/.gitkeep)) { New-Item -ItemType File -Path .ai-log/.gitkeep | Out-Null }

Write-Host "[ai-log] Setup complete. Configure AI_LOG_SERVER in your .env file."
