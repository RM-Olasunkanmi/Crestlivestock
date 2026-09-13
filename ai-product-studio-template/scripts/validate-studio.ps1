[CmdletBinding()]
param(
    [string]$StudioPath = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'
$root = [System.IO.Path]::GetFullPath($StudioPath)
$errors = [System.Collections.Generic.List[string]]::new()

$requiredFiles = @(
    'README.md', 'SETUP.md', 'WORKFLOW.md', 'AGENTS.md',
    '.ai-team\PROJECT_BRIEF.md', '.ai-team\PRODUCT_VISION.md', '.ai-team\PRODUCT_LANGUAGE.md',
    '.ai-team\ACTIVE_TASK.md', '.ai-team\TASK_QUEUE.md', '.ai-team\IDEA_INBOX.md',
    '.ai-team\OPPORTUNITIES.md', '.ai-team\COMPETITORS.md', '.ai-team\RESEARCH.md',
    '.ai-team\USER_JOURNEYS.md', '.ai-team\PRODUCT_SCORECARD.md', '.ai-team\ARCHITECTURE.md',
    '.ai-team\DECISIONS.md', '.ai-team\FILE_OWNERSHIP.md', '.ai-team\STATUS.md',
    '.ai-team\HANDOFF.md', '.ai-team\MODEL_ROUTING.md', '.ai-team\GEO_CONTEXT.md',
    '.ai-team\GEO_DATA_CATALOG.md', '.ai-team\GEO_EVIDENCE.md', '.ai-team\GEO_METHODS.md',
    '.ai-team\GEO_QUALITY.md', '.ai-team\prompts\specialist-role-template.md',
    'examples\ordinary-software-idea.md', 'examples\geospatial-product-idea.md',
    'examples\unlisted-specialist-idea.md'
)

$roleNames = @(
    'product-lead', 'researcher', 'competitor-analyst', 'product-strategist', 'ux-researcher',
    'information-architect', 'product-designer', 'architect', 'builder', 'reviewer', 'tester',
    'security-reviewer', 'growth-strategist', 'integrator', 'repository-auditor',
    'geo-product-lead', 'geospatial-researcher', 'earth-observation-specialist', 'gis-analyst',
    'spatial-data-engineer', 'surveying-specialist', 'geo-quality-reviewer',
    'geo-ux-cartographer', 'environmental-specialist', 'hydro-marine-specialist',
    'spatial-data-scientist'
)

foreach ($role in $roleNames) {
    $requiredFiles += ".ai-team\prompts\$role.md"
}

foreach ($relativePath in $requiredFiles) {
    if (-not (Test-Path -LiteralPath (Join-Path $root $relativePath) -PathType Leaf)) {
        $errors.Add("Missing required file: $relativePath")
    }
}

$allFiles = Get-ChildItem -LiteralPath $root -Recurse -File
foreach ($file in $allFiles) {
    $content = Get-Content -LiteralPath $file.FullName -Raw
    if ($content.Contains([char]0x2014)) {
        $errors.Add("Em dash found: $($file.FullName)")
    }
}

$requiredSections = @(
    '## ROLE', '## MISSION', '## WHEN TO ACTIVATE', '## WHEN NOT TO ACTIVATE',
    '## INPUTS', '## QUESTIONS TO ASK', '## ALLOWED ACTIONS', '## FORBIDDEN ACTIONS',
    '## REQUIRED OUTPUTS', '## QUALITY GATE', '## STOP CONDITIONS',
    '## HANDOFF FORMAT', '## ESCALATION RULES'
)

foreach ($role in $roleNames + 'specialist-role-template') {
    $rolePath = Join-Path $root ".ai-team\prompts\$role.md"
    if (-not (Test-Path -LiteralPath $rolePath -PathType Leaf)) {
        continue
    }
    $content = Get-Content -LiteralPath $rolePath -Raw
    foreach ($section in $requiredSections) {
        if (-not $content.Contains($section)) {
            $errors.Add("Role $role missing section: $section")
        }
    }
}

$dangerousGitPatterns = @(
    'git\s+reset\s+--hard',
    'git\s+clean\s+-[^\r\n]*f',
    'git\s+push\s+[^\r\n]*(--force|-f\b)',
    'git\s+branch\s+-D',
    'git\s+worktree\s+remove\s+[^\r\n]*--force'
)

foreach ($script in Get-ChildItem -LiteralPath (Join-Path $root 'scripts') -Filter '*.ps1' -File) {
    $tokens = $null
    $parseErrors = $null
    [System.Management.Automation.Language.Parser]::ParseFile($script.FullName, [ref]$tokens, [ref]$parseErrors) | Out-Null
    foreach ($parseError in $parseErrors) {
        $errors.Add("PowerShell syntax error in $($script.Name): $($parseError.Message)")
    }

    $content = Get-Content -LiteralPath $script.FullName -Raw
    foreach ($pattern in $dangerousGitPatterns) {
        if ($content -match $pattern) {
            $errors.Add("Destructive Git pattern in $($script.Name): $pattern")
        }
    }
}

$researchPrompt = Get-Content -LiteralPath (Join-Path $root '.ai-team\prompts\researcher.md') -Raw
foreach ($term in @('source', 'date checked', 'FACT', 'INFERENCE', 'ASSUMPTION', 'RECOMMENDATION', 'UNKNOWN')) {
    if ($researchPrompt -notmatch [regex]::Escape($term)) {
        $errors.Add("Research prompt missing evidence term: $term")
    }
}

$agents = Get-Content -LiteralPath (Join-Path $root 'AGENTS.md') -Raw
if ($agents -notmatch 'shared memory' -or $agents -notmatch 'temporary specialist') {
    $errors.Add('Agent contract does not clearly require shared memory and temporary specialists.')
}

$routing = Get-Content -LiteralPath (Join-Path $root '.ai-team\MODEL_ROUTING.md') -Raw
foreach ($capability in @('DEEP REASONING', 'WEB RESEARCH', 'CODING', 'DESIGN', 'ARCHITECTURE', 'LARGE REPOSITORY ANALYSIS', 'SCIENTIFIC REVIEW', 'TESTING', 'FAST CHEAP TASKS', 'MULTIMODAL')) {
    if ($routing -notmatch [regex]::Escape($capability)) {
        $errors.Add("Model routing missing capability: $capability")
    }
}

foreach ($simulation in @('ordinary-software-idea.md', 'geospatial-product-idea.md', 'unlisted-specialist-idea.md')) {
    $simulationText = Get-Content -LiteralPath (Join-Path $root "examples\$simulation") -Raw
    if ($simulationText -notmatch 'Simulation Result' -or $simulationText -notmatch 'PASS') {
        $errors.Add("Simulation lacks a passing workflow result: $simulation")
    }
}

if ($errors.Count -gt 0) {
    Write-Output "Studio validation failed with $($errors.Count) issue(s):"
    foreach ($errorMessage in $errors) {
        Write-Output "FAIL: $errorMessage"
    }
    exit 1
}

Write-Output "Studio validation passed for $($allFiles.Count) files and $($roleNames.Count) role prompts."
Write-Output 'Checks: required structure, role contracts, PowerShell syntax, destructive Git patterns, evidence terms, shared memory, dynamic specialists, model routing, simulations, and em dash policy.'
