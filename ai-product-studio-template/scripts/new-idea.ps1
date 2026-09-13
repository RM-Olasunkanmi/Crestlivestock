[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^IDEA-[A-Za-z0-9-]+$')]
    [string]$Id,

    [Parameter(Mandatory = $true)]
    [string]$Idea,

    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$inbox = Join-Path $repo '.ai-team\IDEA_INBOX.md'

if (-not (Test-Path -LiteralPath $inbox -PathType Leaf)) {
    throw "Idea inbox not found: $inbox"
}

$existing = Get-Content -LiteralPath $inbox -Raw
if ($existing -match "(?m)^## $([regex]::Escape($Id))$") {
    throw "Idea ID already exists: $Id"
}

$entry = @"

## $Id

IDEA: $Idea

WHY IT MAY MATTER: UNKNOWN

WHO BENEFITS: UNKNOWN

QUESTIONS: UNKNOWN

CURRENT SOLUTIONS: UNKNOWN

COMPETITOR APPROACHES: UNKNOWN

EVIDENCE: UNKNOWN

DATA NEEDS: UNKNOWN

TECHNICAL FEASIBILITY: UNKNOWN

UX IMPLICATIONS: UNKNOWN

BUSINESS IMPLICATIONS: UNKNOWN

RISKS: UNKNOWN

RECOMMENDATION: RESEARCH MORE
"@

if ($PSCmdlet.ShouldProcess($inbox, "Append $Id")) {
    Add-Content -LiteralPath $inbox -Value $entry -Encoding UTF8
}

Write-Output "Idea recorded for investigation: $Id"
