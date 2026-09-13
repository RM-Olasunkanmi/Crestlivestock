[CmdletBinding(SupportsShouldProcess = $true)]
param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^(TASK|FEATURE|PRODUCT)-[A-Za-z0-9-]+$')]
    [string]$Id,

    [Parameter(Mandatory = $true)]
    [string]$Title,

    [Parameter(Mandatory = $true)]
    [string]$Outcome,

    [ValidateSet('TRIVIAL', 'SMALL FIX', 'SUBSTANTIAL', 'HIGH RISK')]
    [string]$WorkClass = 'SUBSTANTIAL',

    [string]$RepositoryPath = (Get-Location).Path
)

$ErrorActionPreference = 'Stop'
$repo = [System.IO.Path]::GetFullPath($RepositoryPath)
$activeTask = Join-Path $repo '.ai-team\ACTIVE_TASK.md'
$queue = Join-Path $repo '.ai-team\TASK_QUEUE.md'

if (-not (Test-Path -LiteralPath $activeTask -PathType Leaf) -or -not (Test-Path -LiteralPath $queue -PathType Leaf)) {
    throw 'Studio task files are missing. Run setup first.'
}

$active = Get-Content -LiteralPath $activeTask -Raw
if ($active -notmatch '(?m)^Task ID: NONE$') {
    throw 'An active task already exists. Complete or explicitly clear it before creating another.'
}

$queueText = Get-Content -LiteralPath $queue -Raw
if ($queueText -match [regex]::Escape($Id)) {
    throw "Task ID already exists: $Id"
}

$taskText = @"
# Active Task

Task ID: $Id
Title: $Title
Work class: $WorkClass
Outcome: $Outcome
Owner: UNSET
Orchestrator: UNSET
Branch: UNASSIGNED
Worktree: UNASSIGNED

## Problem And User

UNKNOWN. The Product Lead must confirm this before substantial engineering.

## Evidence And Scope

Evidence links: NONE

In scope: UNSET

Out of scope: UNSET

Acceptance evidence: UNSET

## Team And Activation

Active roles: Product Lead

Required temporary specialists: NOT ASSESSED

Parallel work plan: NOT ASSESSED

## Gates

Product Decision Gate: NOT ASSESSED
Engineering Merge Gate: NOT ASSESSED
Launch Gate: NOT ASSESSED
Security review: NOT ASSESSED
Domain review: NOT ASSESSED
Geo review: NOT ASSESSED

## Ownership

Lease references: NONE

## Risks And Decisions

Assumptions: NONE
Blockers: Product Lead triage required
Owner decisions required: NONE
"@

if ($PSCmdlet.ShouldProcess($activeTask, "Create active task $Id")) {
    Set-Content -LiteralPath $activeTask -Value $taskText -Encoding UTF8
    Add-Content -LiteralPath $queue -Value "| $Id | $Outcome | $WorkClass | NONE | NONE | UNSET | DISCOVERY | Product Lead |" -Encoding UTF8
}

Write-Output "Task created in discovery state: $Id"
