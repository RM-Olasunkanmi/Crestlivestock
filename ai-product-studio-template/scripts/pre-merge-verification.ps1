[CmdletBinding()]
param(
    [string]$BaseRef = 'main',
    [string[]]$TestCommand = @(),
    [string[]]$BuildCommand = @(),
    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$failures = [System.Collections.Generic.List[string]]::new()

& git -C $repo rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Not a Git repository: $repo"
}

& git -C $repo rev-parse --verify "$BaseRef^{commit}" *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Base reference is not available: $BaseRef"
}

Write-Output 'Candidate status:'
& git -C $repo status --short

Write-Output 'Changed paths:'
& git -C $repo diff --name-status "$BaseRef...HEAD"

Write-Output 'Diff whitespace check:'
& git -C $repo diff --check "$BaseRef...HEAD"
if ($LASTEXITCODE -ne 0) {
    $failures.Add('Git diff whitespace check failed.')
}

function Invoke-VerificationCommand {
    param(
        [string[]]$CommandParts,
        [string]$Label
    )

    if ($CommandParts.Count -eq 0) {
        Write-Output "$Label command: NOT PROVIDED"
        $script:LastVerificationPassed = $false
        return
    }

    $program = $CommandParts[0]
    $arguments = @($CommandParts | Select-Object -Skip 1)
    Write-Output "$Label command: $($CommandParts -join ' ')"
    Push-Location -LiteralPath $repo
    try {
        & $program @arguments
        $script:LastVerificationPassed = ($LASTEXITCODE -eq 0)
    }
    finally {
        Pop-Location
    }
}

Invoke-VerificationCommand -CommandParts $TestCommand -Label 'Test'
if (-not $script:LastVerificationPassed) {
    $failures.Add('Tests did not pass or no test command was provided.')
}

Invoke-VerificationCommand -CommandParts $BuildCommand -Label 'Build'
if (-not $script:LastVerificationPassed) {
    $failures.Add('Build did not pass or no build command was provided.')
}

$requiredReports = @('builder', 'review', 'test')
$reportsPath = Join-Path $repo '.ai-team\reports'
foreach ($reportType in $requiredReports) {
    $match = Get-ChildItem -LiteralPath $reportsPath -File -Filter "*-$reportType-*.md" -ErrorAction SilentlyContinue
    if (-not $match) {
        $failures.Add("No task report matching type: $reportType")
    }
}

if ($failures.Count -gt 0) {
    Write-Output 'NOT READY TO MERGE'
    foreach ($failure in $failures) {
        Write-Output "FAIL: $failure"
    }
    exit 1
}

Write-Output 'Automated evidence checks passed. The Integrator must still inspect scope, ownership, reports, security and domain applicability, secrets, documentation, and the final diff.'
Write-Output 'READY FOR INTEGRATOR REVIEW'
