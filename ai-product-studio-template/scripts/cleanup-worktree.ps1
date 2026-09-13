[CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'High')]
param(
    [Parameter(Mandatory = $true)]
    [string]$WorktreePath,

    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$worktree = [System.IO.Path]::GetFullPath($WorktreePath)

if (-not (Test-Path -LiteralPath $worktree -PathType Container)) {
    throw "Worktree directory does not exist: $worktree"
}

$registered = & git -C $repo worktree list --porcelain
if ($LASTEXITCODE -ne 0) {
    throw 'Could not inspect registered worktrees.'
}

$registeredPaths = @(
    $registered |
        Where-Object { $_ -like 'worktree *' } |
        ForEach-Object { [System.IO.Path]::GetFullPath($_.Substring(9).Trim()) }
)
if ($registeredPaths -notcontains $worktree) {
    throw "Path is not a registered worktree for this repository: $worktree"
}

$changes = & git -C $worktree status --porcelain
if ($LASTEXITCODE -ne 0) {
    throw 'Could not inspect worktree state.'
}
if ($changes) {
    throw 'Worktree has uncommitted or untracked work. Nothing was removed.'
}

$branch = & git -C $worktree branch --show-current
if (-not $branch) {
    throw 'Detached worktree requires manual review. Nothing was removed.'
}

if ($PSCmdlet.ShouldProcess($worktree, "Remove clean registered worktree on branch $branch")) {
    & git -C $repo worktree remove $worktree
    if ($LASTEXITCODE -ne 0) {
        throw 'Git did not remove the worktree. No forced cleanup was attempted.'
    }
}

Write-Output "Clean worktree removed: $worktree"
Write-Output "Branch preserved for manual review: $branch"
