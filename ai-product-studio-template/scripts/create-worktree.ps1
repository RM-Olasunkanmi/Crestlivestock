[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Za-z0-9._/-]+$')]
    [string]$Branch,

    [Parameter(Mandatory = $true)]
    [string]$WorktreePath,

    [string]$BaseRef = 'HEAD',

    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$worktree = [System.IO.Path]::GetFullPath($WorktreePath)
$parent = Split-Path -Parent $worktree

if (-not (Test-Path -LiteralPath $repo -PathType Container)) {
    throw "Repository directory does not exist: $repo"
}
if (-not (Test-Path -LiteralPath $parent -PathType Container)) {
    throw "Worktree parent directory does not exist: $parent"
}
if (Test-Path -LiteralPath $worktree) {
    throw "Worktree path already exists: $worktree"
}

& git -C $repo rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Not a Git repository: $repo"
}

& git -C $repo show-ref --verify --quiet "refs/heads/$Branch"
if ($LASTEXITCODE -eq 0) {
    throw "Branch already exists. This script does not reuse or replace branches: $Branch"
}

& git -C $repo rev-parse --verify "$BaseRef^{commit}" *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Base reference is not a commit: $BaseRef"
}

if ($PSCmdlet.ShouldProcess($worktree, "Create branch $Branch from $BaseRef and add worktree")) {
    & git -C $repo worktree add -b $Branch $worktree $BaseRef
    if ($LASTEXITCODE -ne 0) {
        throw 'Git worktree creation failed. Inspect Git output; no cleanup was forced.'
    }
}

Write-Output "Worktree created: $worktree"
Write-Output 'Record the branch, worktree, and narrow allowed paths in .ai-team/FILE_OWNERSHIP.md before builder activation.'
