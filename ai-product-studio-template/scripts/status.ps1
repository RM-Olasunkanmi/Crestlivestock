[CmdletBinding()]
param(
    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$statusFile = Join-Path $repo '.ai-team\STATUS.md'

if (-not (Test-Path -LiteralPath $statusFile -PathType Leaf)) {
    throw "Studio status file not found: $statusFile"
}

Get-Content -LiteralPath $statusFile

& git -C $repo rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -eq 0) {
    Write-Output ''
    Write-Output 'Git branch:'
    & git -C $repo branch --show-current
    Write-Output 'Git worktree state:'
    & git -C $repo status --short
    Write-Output 'Registered worktrees:'
    & git -C $repo worktree list
}
else {
    Write-Output ''
    Write-Output 'Git status: repository not initialized'
}
